import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { parsePaginationParams, createPaginationMeta } from '../../utils/response.js';
import { extractFromDiaryFiles, DiaryExtraction } from '../../utils/claude.js';
import { createContact } from '../contacts/contacts.service.js';
import { createActivity } from '../activities/activities.service.js';
import { createInvestment } from '../investments/investments.service.js';
import { createServiceTask } from '../service-tasks/service-tasks.service.js';
import { createDeal } from '../deals/deals.service.js';
import type { ActivityType, ActivityChannel, ServiceTaskType, Priority, InvestmentStatus } from '@prisma/client';

// ============================================================================
// TYPES
// ============================================================================

interface ConfirmedContact {
  existingContactId?: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  type?: string;
  notes?: string;
}

interface ConfirmedInvestment {
  contactIndex: number; // index into contacts array (resolved after creation)
  productId?: string;
  amount: number;
  purchaseDate: string;
  notes?: string;
}

interface ConfirmedServiceTask {
  contactIndex: number;
  title: string;
  type?: string;
  priority?: string;
  dueDate: string;
  description?: string;
}

interface ConfirmedDeal {
  name: string;
  type: string;
  value?: number;
  stage?: string;
}

export interface ConfirmedScanData {
  activity: {
    type: string;
    subject: string;
    description?: string;
    date?: string;
    channel?: string;
    duration?: number;
    outcome?: string;
  };
  contacts: ConfirmedContact[];
  investments: ConfirmedInvestment[];
  serviceTasks: ConfirmedServiceTask[];
  deals: ConfirmedDeal[];
}

export interface MatchCandidate {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  score: number;
}

export interface ProductMatchCandidate {
  id: string;
  name: string;
  category: string;
  score: number;
}

// ============================================================================
// CREATE SCAN
// ============================================================================

export async function createScan(workspaceId: string, userId: string, fileUrls: string[]) {
  const scan = await prisma.diaryScan.create({
    data: {
      workspaceId,
      createdById: userId,
      fileUrls,
      status: 'UPLOADED',
    },
  });
  return scan;
}

// ============================================================================
// EXTRACT FROM SCAN (calls Claude API)
// ============================================================================

export async function extractFromScan(scanId: string, workspaceId: string) {
  const scan = await prisma.diaryScan.findUnique({ where: { id: scanId } });
  if (!scan) throw new AppError('Scan not found', 404);
  if (scan.workspaceId !== workspaceId) throw new AppError('Not authorized', 403);

  // Update status to extracting
  await prisma.diaryScan.update({
    where: { id: scanId },
    data: { status: 'EXTRACTING' },
  });

  let extraction: DiaryExtraction;
  try {
    extraction = await extractFromDiaryFiles(scan.fileUrls);
  } catch (error: any) {
    await prisma.diaryScan.update({
      where: { id: scanId },
      data: { status: 'FAILED' },
    });
    throw new AppError(`AI extraction failed: ${error.message}`, 500);
  }

  // Store extraction result
  await prisma.diaryScan.update({
    where: { id: scanId },
    data: {
      status: 'EXTRACTED',
      rawExtraction: extraction as any,
    },
  });

  // Perform entity matching
  const [existingContacts, existingProducts] = await Promise.all([
    prisma.contact.findMany({
      where: { workspaceId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, email: true },
    }),
    prisma.product.findMany({
      where: { workspaceId, deletedAt: null, isActive: true },
      select: { id: true, name: true, category: true },
    }),
  ]);

  // Match extracted contacts to existing ones
  const matchedContacts = extraction.contacts.map((ec) => ({
    extracted: ec,
    candidates: findContactMatches(
      { firstName: ec.firstName, lastName: ec.lastName },
      existingContacts,
    ),
  }));

  // Match extracted product names to existing products
  const matchedProducts = extraction.investments
    .filter((inv) => inv.productName)
    .map((inv) => ({
      extracted: inv.productName!,
      candidates: findProductMatches(inv.productName!, existingProducts),
    }));

  return { extraction, matchedContacts, matchedProducts, scanId };
}

// ============================================================================
// CONFIRM SCAN (creates entities)
// ============================================================================

export async function confirmScan(
  scanId: string,
  workspaceId: string,
  userId: string,
  data: ConfirmedScanData,
) {
  const scan = await prisma.diaryScan.findUnique({ where: { id: scanId } });
  if (!scan) throw new AppError('Scan not found', 404);
  if (scan.workspaceId !== workspaceId) throw new AppError('Not authorized', 403);
  if (scan.status !== 'EXTRACTED') throw new AppError('Scan must be in EXTRACTED status to confirm', 400);

  const createdContactIds: string[] = [];
  const createdInvestmentIds: string[] = [];
  const createdServiceTaskIds: string[] = [];
  const createdDealIds: string[] = [];

  // 1. Create or resolve contacts
  const contactIdMap: string[] = []; // index → contactId
  for (const contact of data.contacts) {
    if (contact.existingContactId) {
      contactIdMap.push(contact.existingContactId);
      createdContactIds.push(contact.existingContactId);
    } else {
      const created = await createContact(workspaceId, userId, {
        firstName: contact.firstName,
        lastName: contact.lastName,
        email: contact.email,
        phone: contact.phone,
        type: contact.type || 'CLIENT',
        notes: contact.notes,
      });
      contactIdMap.push(created.id);
      createdContactIds.push(created.id);
    }
  }

  // 2. Create activity (linked to first contact if available)
  const activity = await createActivity(workspaceId, userId, {
    type: data.activity.type as ActivityType,
    subject: data.activity.subject,
    description: data.activity.description,
    date: data.activity.date,
    channel: (data.activity.channel as ActivityChannel) || undefined,
    duration: data.activity.duration,
    outcome: data.activity.outcome,
    contactId: contactIdMap[0] || undefined,
  });

  // 3. Create investments
  for (const inv of data.investments) {
    const contactId = contactIdMap[inv.contactIndex] || contactIdMap[0];
    if (!contactId || !inv.productId) continue; // skip if no contact or product

    const created = await createInvestment(workspaceId, userId, {
      contactId,
      productId: inv.productId!,
      amount: inv.amount,
      purchaseDate: inv.purchaseDate ?? new Date().toISOString().split('T')[0]!,
      status: 'PENDING' as InvestmentStatus,
      notes: inv.notes,
    });
    createdInvestmentIds.push(created.id);
  }

  // 4. Create service tasks
  for (const task of data.serviceTasks) {
    const contactId = contactIdMap[task.contactIndex] || contactIdMap[0];
    if (!contactId) continue;

    const created = await createServiceTask(workspaceId, userId, {
      contactId,
      title: task.title,
      type: (task.type as ServiceTaskType) || 'GENERAL',
      priority: (task.priority as Priority) || 'MEDIUM',
      dueDate: task.dueDate ?? new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]!,
      description: task.description,
    });
    createdServiceTaskIds.push(created.id);
  }

  // 5. Create deals
  for (const deal of data.deals) {
    const created = await createDeal(workspaceId, userId, {
      name: deal.name,
      type: deal.type as any,
      value: deal.value,
      stage: (deal.stage as any) || 'SOURCING',
    });
    createdDealIds.push(created.id);
  }

  // 6. Update scan status
  await prisma.diaryScan.update({
    where: { id: scanId },
    data: {
      status: 'CONFIRMED',
      activityId: activity.id,
    },
  });

  return {
    activityId: activity.id,
    contactIds: createdContactIds,
    investmentIds: createdInvestmentIds,
    serviceTaskIds: createdServiceTaskIds,
    dealIds: createdDealIds,
  };
}

// ============================================================================
// LIST SCANS
// ============================================================================

export async function listScans(workspaceId: string, filters: { page?: string; limit?: string }) {
  const { page, limit, skip } = parsePaginationParams(filters as Record<string, unknown>);

  const where = { workspaceId };

  const [scans, total] = await Promise.all([
    prisma.diaryScan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.diaryScan.count({ where }),
  ]);

  const pagination = createPaginationMeta(total, page, limit);
  return { scans, pagination };
}

// ============================================================================
// GET SCAN
// ============================================================================

export async function getScan(scanId: string) {
  const scan = await prisma.diaryScan.findUnique({
    where: { id: scanId },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
  });
  if (!scan) throw new AppError('Scan not found', 404);
  return scan;
}

// ============================================================================
// GET SCAN WITH DECISIONS
// ============================================================================

export async function getScanWithDecisions(scanId: string) {
  const scan = await prisma.diaryScan.findUnique({
    where: { id: scanId },
    include: {
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      decisions: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!scan) throw new AppError('Scan not found', 404);
  return scan;
}

// ============================================================================
// GET PENDING DECISIONS
// ============================================================================

export async function getPendingDecisions(scanId: string) {
  const scan = await prisma.diaryScan.findUnique({ where: { id: scanId } });
  if (!scan) throw new AppError('Scan not found', 404);

  return prisma.scanDecision.findMany({
    where: { scanId, status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
  });
}

// ============================================================================
// RESOLVE DECISION
// ============================================================================

export async function resolveDecision(
  scanId: string,
  decisionId: string,
  workspaceId: string,
  userId: string,
  resolution: any,
) {
  // Atomic claim: only proceed if status is still PENDING
  const claimed = await prisma.scanDecision.updateMany({
    where: { id: decisionId, scanId, status: 'PENDING' },
    data: { status: 'RESOLVING' },
  });
  if (claimed.count === 0) {
    // Either not found or already handled
    const decision = await prisma.scanDecision.findUnique({ where: { id: decisionId } });
    if (!decision) throw new AppError('Decision not found', 404);
    if (decision.scanId !== scanId) throw new AppError('Decision does not belong to this scan', 400);
    throw new AppError('Decision already resolved', 400);
  }

  const decision = await prisma.scanDecision.findUnique({ where: { id: decisionId } });
  if (!decision) throw new AppError('Decision not found', 404);

  let createdEntity: { entityType: string; id: string; label: string; detail?: string } | null = null;
  const extracted = decision.extractedData as any;

  if (decision.entityType === 'contact') {
    if (resolution.existingContactId) {
      createdEntity = { entityType: 'contact', id: resolution.existingContactId, label: `${extracted.firstName} ${extracted.lastName}`, detail: 'Linked to existing contact' };
    } else {
      const created = await createContact(workspaceId, userId, {
        firstName: resolution.firstName || extracted.firstName,
        lastName: resolution.lastName || extracted.lastName,
        email: resolution.email || extracted.email || undefined,
        phone: resolution.phone || extracted.phone || undefined,
        type: resolution.type || extracted.type || 'CLIENT',
        notes: extracted.notes || undefined,
      });
      createdEntity = { entityType: 'contact', id: created.id, label: `${created.firstName} ${created.lastName}`, detail: 'Created new contact' };
    }
  } else if (decision.entityType === 'investment') {
    const contactId = resolution.contactId;
    const productId = resolution.productId;
    if (contactId && productId) {
      const created = await createInvestment(workspaceId, userId, {
        contactId,
        productId,
        amount: resolution.amount || extracted.amount,
        purchaseDate: resolution.purchaseDate || extracted.date || new Date().toISOString().split('T')[0]!,
        status: 'PENDING' as InvestmentStatus,
        notes: extracted.notes || undefined,
      });
      createdEntity = { entityType: 'investment', id: created.id, label: `₹${(resolution.amount || extracted.amount).toLocaleString('en-IN')}`, detail: 'Investment created' };
    }
  } else if (decision.entityType === 'serviceTask') {
    const contactId = resolution.contactId;
    if (contactId) {
      const created = await createServiceTask(workspaceId, userId, {
        contactId,
        title: resolution.title || extracted.title,
        type: (resolution.type || extracted.type || 'GENERAL') as ServiceTaskType,
        priority: (resolution.priority || extracted.priority || 'MEDIUM') as Priority,
        dueDate: resolution.dueDate || extracted.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]!,
        description: extracted.description || undefined,
      });
      createdEntity = { entityType: 'serviceTask', id: created.id, label: created.title, detail: 'Task created' };
    }
  } else if (decision.entityType === 'deal') {
    const created = await createDeal(workspaceId, userId, {
      name: resolution.name || extracted.name,
      type: (resolution.type || extracted.type) as any,
      value: resolution.value ?? extracted.value ?? undefined,
      stage: (resolution.stage || extracted.stage || 'SOURCING') as any,
    });
    createdEntity = { entityType: 'deal', id: created.id, label: created.name, detail: 'Deal created' };
  }

  // Mark decision as resolved
  await prisma.scanDecision.update({
    where: { id: decisionId },
    data: { status: 'RESOLVED', resolution: resolution as any, resolvedAt: new Date() },
  });

  // Check if all decisions are now resolved
  await checkAndFinalizeScan(scanId);

  return createdEntity;
}

// ============================================================================
// SKIP DECISION
// ============================================================================

export async function skipDecision(scanId: string, decisionId: string) {
  // Atomic claim: only proceed if status is still PENDING
  const claimed = await prisma.scanDecision.updateMany({
    where: { id: decisionId, scanId, status: 'PENDING' },
    data: { status: 'SKIPPED', resolvedAt: new Date() },
  });
  if (claimed.count === 0) {
    const decision = await prisma.scanDecision.findUnique({ where: { id: decisionId } });
    if (!decision) throw new AppError('Decision not found', 404);
    if (decision.scanId !== scanId) throw new AppError('Decision does not belong to this scan', 400);
    throw new AppError('Decision already resolved', 400);
  }

  await checkAndFinalizeScan(scanId);
}

// ============================================================================
// CHECK AND FINALIZE SCAN
// ============================================================================

async function checkAndFinalizeScan(scanId: string) {
  const remaining = await prisma.scanDecision.count({ where: { scanId, status: { in: ['PENDING', 'RESOLVING'] } } });

  if (remaining === 0) {
    await prisma.diaryScan.update({ where: { id: scanId }, data: { status: 'CONFIRMED' } });

    const scan = await prisma.diaryScan.findUnique({ where: { id: scanId } });
    const autoCreated = (scan?.autoCreatedEntities as any) || {};
    const resolvedDecisions = await prisma.scanDecision.count({ where: { scanId, status: 'RESOLVED' } });

    const { emitToScan } = await import('../../websocket/socket.js');
    emitToScan(scanId, 'scan:complete', {
      scanId,
      summary: {
        totalCreated: (autoCreated.contacts?.length || 0) + 1 + (autoCreated.investments?.length || 0) + (autoCreated.serviceTasks?.length || 0) + (autoCreated.deals?.length || 0) + resolvedDecisions,
        breakdown: {
          contacts: autoCreated.contacts?.length || 0,
          activities: 1,
          investments: autoCreated.investments?.length || 0,
          serviceTasks: autoCreated.serviceTasks?.length || 0,
          deals: autoCreated.deals?.length || 0,
        },
      },
    });
  }
}

// ============================================================================
// ENTITY MATCHING HELPERS
// ============================================================================

export function findContactMatches(
  extracted: { firstName: string; lastName: string },
  existing: Array<{ id: string; firstName: string; lastName: string; email: string | null }>,
): MatchCandidate[] {
  const eFirst = extracted.firstName.toLowerCase().trim();
  const eLast = extracted.lastName.toLowerCase().trim();
  const eFull = `${eFirst} ${eLast}`.trim();

  return existing
    .map((c) => {
      const cFirst = c.firstName.toLowerCase().trim();
      const cLast = c.lastName.toLowerCase().trim();
      const cFull = `${cFirst} ${cLast}`.trim();

      let score = 0;

      // Exact full name match
      if (eFull === cFull) score = 1.0;
      // First + last name match individually
      else if (cFirst === eFirst && cLast === eLast) score = 0.95;
      // First name exact match (handles "Rajesh" → "Rajesh Kumar")
      else if (cFirst === eFirst && eFirst.length > 2) score = 0.7;
      // Last name exact match
      else if (cLast === eLast && eLast.length > 2) score = 0.5;
      // Substring containment
      else if (cFull.includes(eFirst) && eFirst.length > 2) score = 0.4;

      return { id: c.id, firstName: c.firstName, lastName: c.lastName, email: c.email, score };
    })
    .filter((c) => c.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export function findProductMatches(
  extractedName: string,
  existing: Array<{ id: string; name: string; category: string }>,
): ProductMatchCandidate[] {
  const eName = extractedName.toLowerCase().trim();

  return existing
    .map((p) => {
      const pName = p.name.toLowerCase().trim();
      let score = 0;

      if (pName === eName) score = 1.0;
      else if (pName.includes(eName) || eName.includes(pName)) score = 0.7;
      else {
        // Check if any word matches
        const eWords = eName.split(/\s+/);
        const pWords = pName.split(/\s+/);
        const matchCount = eWords.filter((w) => pWords.some((pw) => pw.includes(w) || w.includes(pw))).length;
        if (matchCount > 0) score = 0.3 + (matchCount / Math.max(eWords.length, pWords.length)) * 0.4;
      }

      return { id: p.id, name: p.name, category: p.category, score };
    })
    .filter((p) => p.score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
