import { prisma } from '../../config/database.js';
import { extractFromDiaryFiles, DiaryExtraction, ExtractedContact, ExtractedInvestment, ExtractedServiceTask, ExtractedDeal } from '../../utils/claude.js';
import { findContactMatches, findProductMatches, MatchCandidate, ProductMatchCandidate } from './diary-scan.service.js';
import { createContact } from '../contacts/contacts.service.js';
import { createActivity } from '../activities/activities.service.js';
import { createInvestment } from '../investments/investments.service.js';
import { createServiceTask } from '../service-tasks/service-tasks.service.js';
import { createDeal } from '../deals/deals.service.js';
import { emitToScan } from '../../websocket/socket.js';
import type { ActivityType, ActivityChannel, ServiceTaskType, Priority, InvestmentStatus } from '@prisma/client';

// ============================================================================
// TYPES
// ============================================================================

type ResolutionAction = 'AUTO_CREATE' | 'AUTO_LINK' | 'NEEDS_DECISION' | 'BLOCKED';

interface ContactResolution {
  index: number;
  action: ResolutionAction;
  extracted: ExtractedContact;
  existingContactId?: string;
  existingContactName?: string;
  candidates: MatchCandidate[];
  reason?: string;
}

interface InvestmentResolution {
  index: number;
  action: ResolutionAction;
  extracted: ExtractedInvestment;
  productId?: string;
  productName?: string;
  candidates: ProductMatchCandidate[];
  contactIndex: number;
  reason?: string;
}

interface ServiceTaskResolution {
  index: number;
  action: ResolutionAction;
  extracted: ExtractedServiceTask;
  contactIndex: number;
  reason?: string;
}

interface DealResolution {
  index: number;
  action: ResolutionAction;
  extracted: ExtractedDeal;
  reason?: string;
}

interface EntityResolutions {
  contacts: ContactResolution[];
  investments: InvestmentResolution[];
  serviceTasks: ServiceTaskResolution[];
  deals: DealResolution[];
}

interface AutoCreatedSummary {
  activity: { id: string; subject: string } | null;
  contacts: Array<{ id: string; name: string; wasExisting: boolean }>;
  investments: Array<{ id: string; amount: number; product?: string }>;
  serviceTasks: Array<{ id: string; title: string }>;
  deals: Array<{ id: string; name: string }>;
}

// ============================================================================
// RESOLVE ENTITIES (threshold logic)
// ============================================================================

export function resolveEntities(
  extraction: DiaryExtraction,
  existingContacts: Array<{ id: string; firstName: string; lastName: string; email: string | null }>,
  existingProducts: Array<{ id: string; name: string; category: string }>,
): EntityResolutions {
  // --- Resolve contacts ---
  const contacts: ContactResolution[] = extraction.contacts.map((ec, index) => {
    const candidates = findContactMatches({ firstName: ec.firstName, lastName: ec.lastName }, existingContacts);
    const top = candidates[0];
    const second = candidates[1];

    if (top && top.score >= 0.95) {
      return { index, action: 'AUTO_LINK', extracted: ec, existingContactId: top.id, existingContactName: `${top.firstName} ${top.lastName}`, candidates };
    }

    if (top && top.score >= 0.7) {
      const gap = second ? top.score - second.score : 1;
      if (gap >= 0.15) {
        return { index, action: 'AUTO_LINK', extracted: ec, existingContactId: top.id, existingContactName: `${top.firstName} ${top.lastName}`, candidates };
      }
      return { index, action: 'NEEDS_DECISION', extracted: ec, candidates, reason: `Multiple possible matches for "${ec.firstName} ${ec.lastName}"` };
    }

    if (ec.confidence >= 0.7) {
      return { index, action: 'AUTO_CREATE', extracted: ec, candidates };
    }

    return { index, action: 'NEEDS_DECISION', extracted: ec, candidates, reason: `Low confidence name: "${ec.firstName} ${ec.lastName}" — create new contact?` };
  });

  // --- Resolve investments ---
  const investments: InvestmentResolution[] = extraction.investments.map((inv, index) => {
    const contactIndex = 0; // Default to first contact
    let productId: string | undefined;
    let productName: string | undefined;
    let productCandidates: ProductMatchCandidate[] = [];

    if (inv.productName) {
      productCandidates = findProductMatches(inv.productName, existingProducts);
      const topProduct = productCandidates[0];
      if (topProduct && topProduct.score >= 0.7) {
        productId = topProduct.id;
        productName = topProduct.name;
      }
    }

    // Check if contact is resolved
    const contactResolution = contacts[contactIndex];
    const contactBlocked = contactResolution && contactResolution.action === 'NEEDS_DECISION';

    if (contactBlocked) {
      return { index, action: 'BLOCKED', extracted: inv, candidates: productCandidates, contactIndex, reason: 'Waiting for contact decision' };
    }

    if (!productId && inv.productName) {
      return { index, action: 'NEEDS_DECISION', extracted: inv, candidates: productCandidates, contactIndex, reason: `No matching product for "${inv.productName}"` };
    }

    if (!productId && !inv.productName) {
      return { index, action: 'NEEDS_DECISION', extracted: inv, candidates: productCandidates, contactIndex, reason: 'No product mentioned — select a product' };
    }

    if (inv.confidence < 0.7) {
      return { index, action: 'NEEDS_DECISION', extracted: inv, productId, productName, candidates: productCandidates, contactIndex, reason: `Uncertain amount: "${inv.amountRaw}" → ₹${inv.amount.toLocaleString('en-IN')}` };
    }

    return { index, action: 'AUTO_CREATE', extracted: inv, productId, productName, candidates: productCandidates, contactIndex };
  });

  // --- Resolve service tasks ---
  const serviceTasks: ServiceTaskResolution[] = extraction.serviceTasks.map((task, index) => {
    const contactIndex = 0;
    const contactResolution = contacts[contactIndex];
    const contactBlocked = contactResolution && contactResolution.action === 'NEEDS_DECISION';

    if (contactBlocked) {
      return { index, action: 'BLOCKED', extracted: task, contactIndex, reason: 'Waiting for contact decision' };
    }

    if (task.confidence < 0.6) {
      return { index, action: 'NEEDS_DECISION', extracted: task, contactIndex, reason: `Low confidence task: "${task.title}"` };
    }

    return { index, action: 'AUTO_CREATE', extracted: task, contactIndex };
  });

  // --- Resolve deals ---
  const deals: DealResolution[] = extraction.deals.map((deal, index) => {
    if (deal.confidence < 0.6) {
      return { index, action: 'NEEDS_DECISION', extracted: deal, reason: `Low confidence deal: "${deal.name}"` };
    }
    return { index, action: 'AUTO_CREATE', extracted: deal };
  });

  return { contacts, investments, serviceTasks, deals };
}

// ============================================================================
// MAIN AGENT PIPELINE
// ============================================================================

export async function runAgentPipeline(scanId: string, workspaceId: string, userId: string): Promise<void> {
  try {
    // --- Stage 1: Extract ---
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'extracting', message: 'Reading your handwritten notes...', progress: 10 });

    const scan = await prisma.diaryScan.findUnique({ where: { id: scanId } });
    if (!scan) throw new Error('Scan not found');

    await prisma.diaryScan.update({ where: { id: scanId }, data: { status: 'EXTRACTING' } });

    let extraction: DiaryExtraction;
    try {
      extraction = await extractFromDiaryFiles(scan.fileUrls);
    } catch (error: any) {
      await prisma.diaryScan.update({ where: { id: scanId }, data: { status: 'FAILED' } });
      emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'error', message: `Extraction failed: ${error.message}`, progress: 0 });
      return;
    }

    // Store extraction
    await prisma.diaryScan.update({
      where: { id: scanId },
      data: { rawExtraction: extraction as any, status: 'PROCESSING' },
    });

    const entitySummary = `Found ${extraction.contacts.length} contact${extraction.contacts.length !== 1 ? 's' : ''}, ${extraction.investments.length} investment${extraction.investments.length !== 1 ? 's' : ''}, ${extraction.serviceTasks.length} task${extraction.serviceTasks.length !== 1 ? 's' : ''}, ${extraction.deals.length} deal${extraction.deals.length !== 1 ? 's' : ''}`;
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'extracting', message: entitySummary, progress: 30 });

    // --- Stage 2: Match ---
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'matching', message: 'Matching against your CRM database...', progress: 40 });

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

    const resolutions = resolveEntities(extraction, existingContacts, existingProducts);

    // --- Stage 3: Auto-Create ---
    const summary: AutoCreatedSummary = { activity: null, contacts: [], investments: [], serviceTasks: [], deals: [] };
    const contactIdMap: Map<number, string> = new Map(); // extraction index → contactId

    // 3a. Create/link contacts
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'creating_contacts', message: 'Processing contacts...', progress: 50 });

    for (const cr of resolutions.contacts) {
      if (cr.action === 'AUTO_LINK' && cr.existingContactId) {
        contactIdMap.set(cr.index, cr.existingContactId);
        const label = cr.existingContactName || `${cr.extracted.firstName} ${cr.extracted.lastName}`;
        summary.contacts.push({ id: cr.existingContactId, name: label, wasExisting: true });
        emitToScan(scanId, 'scan:entityCreated', {
          scanId,
          entityType: 'contact',
          entity: { id: cr.existingContactId, label, detail: `Matched existing contact (${Math.round(cr.candidates[0]!.score * 100)}%)` },
        });
      } else if (cr.action === 'AUTO_CREATE') {
        const created = await createContact(workspaceId, userId, {
          firstName: cr.extracted.firstName,
          lastName: cr.extracted.lastName,
          email: cr.extracted.email || undefined,
          phone: cr.extracted.phone || undefined,
          type: cr.extracted.type || 'CLIENT',
          notes: cr.extracted.notes || undefined,
        });
        contactIdMap.set(cr.index, created.id);
        const label = `${cr.extracted.firstName} ${cr.extracted.lastName}`;
        summary.contacts.push({ id: created.id, name: label, wasExisting: false });
        emitToScan(scanId, 'scan:entityCreated', {
          scanId,
          entityType: 'contact',
          entity: { id: created.id, label, detail: 'Created new contact' },
        });
      }
      // NEEDS_DECISION contacts are handled in Stage 4
    }

    // 3b. Create activity (always auto-create)
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'creating_activity', message: 'Logging activity...', progress: 60 });

    const firstContactId = contactIdMap.get(0);
    const activity = await createActivity(workspaceId, userId, {
      type: (extraction.activity.type as ActivityType) || 'MEETING',
      subject: extraction.activity.subject || 'Diary scan entry',
      description: extraction.activity.description || undefined,
      date: extraction.activity.date || undefined,
      channel: (extraction.activity.channel as ActivityChannel) || undefined,
      duration: extraction.activity.duration || undefined,
      outcome: extraction.activity.outcome || undefined,
      contactId: firstContactId,
    });
    summary.activity = { id: activity.id, subject: activity.subject };
    emitToScan(scanId, 'scan:entityCreated', {
      scanId,
      entityType: 'activity',
      entity: { id: activity.id, label: activity.subject, detail: `${extraction.activity.type} activity` },
    });

    // 3c. Create investments
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'creating_investments', message: 'Processing investments...', progress: 70 });

    for (const ir of resolutions.investments) {
      if (ir.action === 'AUTO_CREATE' && ir.productId) {
        const contactId = contactIdMap.get(ir.contactIndex) || firstContactId;
        if (!contactId) continue;

        const created = await createInvestment(workspaceId, userId, {
          contactId,
          productId: ir.productId,
          amount: ir.extracted.amount,
          purchaseDate: ir.extracted.date ?? new Date().toISOString().split('T')[0]!,
          status: 'PENDING' as InvestmentStatus,
          notes: ir.extracted.notes || undefined,
        });
        summary.investments.push({ id: created.id, amount: ir.extracted.amount, product: ir.productName });
        emitToScan(scanId, 'scan:entityCreated', {
          scanId,
          entityType: 'investment',
          entity: { id: created.id, label: `₹${ir.extracted.amount.toLocaleString('en-IN')}`, detail: ir.productName || 'Investment' },
        });
      }
    }

    // 3d. Create service tasks
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'creating_tasks', message: 'Creating tasks...', progress: 80 });

    for (const tr of resolutions.serviceTasks) {
      if (tr.action === 'AUTO_CREATE') {
        const contactId = contactIdMap.get(tr.contactIndex) || firstContactId;
        if (!contactId) continue;

        const created = await createServiceTask(workspaceId, userId, {
          contactId,
          title: tr.extracted.title,
          type: (tr.extracted.type as ServiceTaskType) || 'GENERAL',
          priority: (tr.extracted.priority as Priority) || 'MEDIUM',
          dueDate: tr.extracted.dueDate ?? new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]!,
          description: tr.extracted.description || undefined,
        });
        summary.serviceTasks.push({ id: created.id, title: tr.extracted.title });
        emitToScan(scanId, 'scan:entityCreated', {
          scanId,
          entityType: 'serviceTask',
          entity: { id: created.id, label: tr.extracted.title, detail: `${tr.extracted.priority} priority` },
        });
      }
    }

    // 3e. Create deals
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'creating_deals', message: 'Processing deals...', progress: 90 });

    for (const dr of resolutions.deals) {
      if (dr.action === 'AUTO_CREATE') {
        const created = await createDeal(workspaceId, userId, {
          name: dr.extracted.name,
          type: dr.extracted.type as any,
          value: dr.extracted.value || undefined,
          stage: (dr.extracted.stage as any) || 'SOURCING',
        });
        summary.deals.push({ id: created.id, name: dr.extracted.name });
        emitToScan(scanId, 'scan:entityCreated', {
          scanId,
          entityType: 'deal',
          entity: { id: created.id, label: dr.extracted.name, detail: dr.extracted.stage },
        });
      }
    }

    // --- Stage 4: Escalate (create decisions for items needing human input) ---
    const pendingDecisions: Array<{ id: string; entityType: string; reason: string; options: unknown; extractedData: unknown }> = [];

    // Contact decisions
    for (const cr of resolutions.contacts) {
      if (cr.action === 'NEEDS_DECISION') {
        const decision = await prisma.scanDecision.create({
          data: {
            scanId,
            entityType: 'contact',
            entityIndex: cr.index,
            reason: cr.reason || 'Contact needs review',
            options: cr.candidates as any,
            extractedData: cr.extracted as any,
          },
        });
        pendingDecisions.push({ id: decision.id, entityType: 'contact', reason: decision.reason, options: cr.candidates, extractedData: cr.extracted });
      }
    }

    // Investment decisions
    for (const ir of resolutions.investments) {
      if (ir.action === 'NEEDS_DECISION' || ir.action === 'BLOCKED') {
        const decision = await prisma.scanDecision.create({
          data: {
            scanId,
            entityType: 'investment',
            entityIndex: ir.index,
            reason: ir.reason || 'Investment needs review',
            options: { candidates: ir.candidates, contactIndex: ir.contactIndex, productId: ir.productId } as any,
            extractedData: ir.extracted as any,
          },
        });
        pendingDecisions.push({ id: decision.id, entityType: 'investment', reason: decision.reason, options: { candidates: ir.candidates, contactIndex: ir.contactIndex }, extractedData: ir.extracted });
      }
    }

    // Service task decisions
    for (const tr of resolutions.serviceTasks) {
      if (tr.action === 'NEEDS_DECISION' || tr.action === 'BLOCKED') {
        const decision = await prisma.scanDecision.create({
          data: {
            scanId,
            entityType: 'serviceTask',
            entityIndex: tr.index,
            reason: tr.reason || 'Task needs review',
            options: { contactIndex: tr.contactIndex } as any,
            extractedData: tr.extracted as any,
          },
        });
        pendingDecisions.push({ id: decision.id, entityType: 'serviceTask', reason: decision.reason, options: { contactIndex: tr.contactIndex }, extractedData: tr.extracted });
      }
    }

    // Deal decisions
    for (const dr of resolutions.deals) {
      if (dr.action === 'NEEDS_DECISION') {
        const decision = await prisma.scanDecision.create({
          data: {
            scanId,
            entityType: 'deal',
            entityIndex: dr.index,
            reason: dr.reason || 'Deal needs review',
            options: {} as any,
            extractedData: dr.extracted as any,
          },
        });
        pendingDecisions.push({ id: decision.id, entityType: 'deal', reason: decision.reason, options: {}, extractedData: dr.extracted });
      }
    }

    // Store auto-created summary
    await prisma.diaryScan.update({
      where: { id: scanId },
      data: { autoCreatedEntities: summary as any, activityId: activity.id },
    });

    // --- Final status ---
    if (pendingDecisions.length === 0) {
      // Everything auto-created! 🎉
      await prisma.diaryScan.update({ where: { id: scanId }, data: { status: 'CONFIRMED' } });

      const totalCreated = summary.contacts.length + 1 + summary.investments.length + summary.serviceTasks.length + summary.deals.length;
      emitToScan(scanId, 'scan:complete', {
        scanId,
        summary: {
          totalCreated,
          breakdown: {
            contacts: summary.contacts.length,
            activities: 1,
            investments: summary.investments.length,
            serviceTasks: summary.serviceTasks.length,
            deals: summary.deals.length,
          },
        },
      });
    } else {
      // Some items need decisions
      await prisma.diaryScan.update({ where: { id: scanId }, data: { status: 'PENDING' } });

      emitToScan(scanId, 'scan:decisionsNeeded', {
        scanId,
        decisions: pendingDecisions,
        autoCreatedSummary: {
          contacts: summary.contacts.length,
          activities: 1,
          investments: summary.investments.length,
          serviceTasks: summary.serviceTasks.length,
          deals: summary.deals.length,
        },
      });
    }
  } catch (error: any) {
    console.error('[Pipeline] Error in agent pipeline:', error);
    await prisma.diaryScan.update({ where: { id: scanId }, data: { status: 'FAILED' } }).catch(() => {});
    emitToScan(scanId, 'scan:agentStatus', { scanId, stage: 'error', message: `Pipeline error: ${error.message}`, progress: 0 });
  }
}
