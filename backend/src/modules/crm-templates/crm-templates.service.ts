/**
 * CRM Board Templates — Monday.com-style CRM using the board engine.
 *
 * Creates 4 CRM boards per workspace with predefined columns & groups:
 *   Leads, Contacts, Accounts (Companies), Deals
 *
 * Boards are identified by boardType field: CRM_LEADS, CRM_CONTACTS, CRM_ACCOUNTS, CRM_DEALS
 */

import { prisma } from '../../config/database.js';

// ============================================================================
// TYPES
// ============================================================================

export const CRM_BOARD_TYPES = {
  LEADS: 'CRM_LEADS',
  CONTACTS: 'CRM_CONTACTS',
  ACCOUNTS: 'CRM_ACCOUNTS',
  DEALS: 'CRM_DEALS',
} as const;

type CrmBoardType = (typeof CRM_BOARD_TYPES)[keyof typeof CRM_BOARD_TYPES];

interface ColumnDef {
  title: string;
  type: string;
  position: number;
  settings?: Record<string, unknown>;
}

interface GroupDef {
  name: string;
  color: string;
  position: number;
}

interface CrmBoardDef {
  name: string;
  boardType: CrmBoardType;
  color: string;
  icon: string;
  groups: GroupDef[];
  columns: ColumnDef[];
}

// ============================================================================
// BOARD DEFINITIONS — Monday.com CRM style
// ============================================================================

const STATUS_LABELS = {
  leads: [
    { id: 'new', label: 'New Lead', color: '#579bfc' },
    { id: 'attempted', label: 'Attempted', color: '#fdab3d' },
    { id: 'contacted', label: 'Contacted', color: '#e2445c' },
    { id: 'qualified', label: 'Qualified', color: '#00c875' },
    { id: 'unqualified', label: 'Unqualified', color: '#c4c4c4' },
  ],
  contactType: [
    { id: 'client', label: 'Client', color: '#00c875' },
    { id: 'prospect', label: 'Prospect', color: '#579bfc' },
    { id: 'partner', label: 'Partner', color: '#a25ddc' },
    { id: 'vendor', label: 'Vendor', color: '#fdab3d' },
    { id: 'other', label: 'Other', color: '#c4c4c4' },
  ],
  priority: [
    { id: 'high', label: 'High', color: '#e2445c' },
    { id: 'medium', label: 'Medium', color: '#fdab3d' },
    { id: 'low', label: 'Low', color: '#579bfc' },
  ],
  dealStage: [
    { id: 'sourcing', label: 'Sourcing', color: '#579bfc' },
    { id: 'screening', label: 'Screening', color: '#a25ddc' },
    { id: 'due_diligence', label: 'Due Diligence', color: '#fdab3d' },
    { id: 'negotiation', label: 'Negotiation', color: '#e2445c' },
    { id: 'closed_won', label: 'Closed Won', color: '#00c875' },
    { id: 'closed_lost', label: 'Closed Lost', color: '#c4c4c4' },
  ],
  accountType: [
    { id: 'active', label: 'Active', color: '#00c875' },
    { id: 'prospect', label: 'Prospect', color: '#579bfc' },
    { id: 'churned', label: 'Churned', color: '#e2445c' },
    { id: 'inactive', label: 'Inactive', color: '#c4c4c4' },
  ],
};

const CRM_BOARDS: CrmBoardDef[] = [
  // ── Leads Board ──
  {
    name: 'Leads',
    boardType: CRM_BOARD_TYPES.LEADS,
    color: '#579bfc',
    icon: '🎯',
    groups: [
      { name: 'New Leads', color: '#579bfc', position: 0 },
      { name: 'In Progress', color: '#fdab3d', position: 1 },
      { name: 'Qualified', color: '#00c875', position: 2 },
    ],
    columns: [
      { title: 'Status', type: 'STATUS', position: 0, settings: { labels: STATUS_LABELS.leads } },
      { title: 'Company', type: 'TEXT', position: 1 },
      { title: 'Email', type: 'EMAIL', position: 2 },
      { title: 'Phone', type: 'PHONE', position: 3 },
      { title: 'Source', type: 'DROPDOWN', position: 4, settings: { options: [
        { id: 'referral', label: 'Referral' }, { id: 'website', label: 'Website' },
        { id: 'cold_call', label: 'Cold Call' }, { id: 'social', label: 'Social Media' },
        { id: 'event', label: 'Event' }, { id: 'walk_in', label: 'Walk-In' },
      ] } },
      { title: 'Owner', type: 'PEOPLE', position: 5, settings: { allowMultiple: false } },
      { title: 'Lead Score', type: 'NUMBER', position: 6 },
      { title: 'Last Contact', type: 'DATE', position: 7 },
      { title: 'Notes', type: 'LONG_TEXT', position: 8 },
    ],
  },

  // ── Contacts Board ──
  {
    name: 'Contacts',
    boardType: CRM_BOARD_TYPES.CONTACTS,
    color: '#00c875',
    icon: '👤',
    groups: [
      { name: 'Active', color: '#00c875', position: 0 },
      { name: 'Inactive', color: '#c4c4c4', position: 1 },
    ],
    columns: [
      { title: 'Type', type: 'STATUS', position: 0, settings: { labels: STATUS_LABELS.contactType } },
      { title: 'Email', type: 'EMAIL', position: 1 },
      { title: 'Phone', type: 'PHONE', position: 2 },
      { title: 'Title', type: 'TEXT', position: 3 },
      { title: 'Company', type: 'TEXT', position: 4 },
      { title: 'Owner', type: 'PEOPLE', position: 5, settings: { allowMultiple: false } },
      { title: 'Priority', type: 'STATUS', position: 6, settings: { labels: STATUS_LABELS.priority } },
      { title: 'Last Interaction', type: 'DATE', position: 7 },
      { title: 'Notes', type: 'LONG_TEXT', position: 8 },
    ],
  },

  // ── Accounts Board (Companies) ──
  {
    name: 'Accounts',
    boardType: CRM_BOARD_TYPES.ACCOUNTS,
    color: '#a25ddc',
    icon: '🏢',
    groups: [
      { name: 'Active Accounts', color: '#00c875', position: 0 },
      { name: 'Prospects', color: '#579bfc', position: 1 },
      { name: 'Inactive', color: '#c4c4c4', position: 2 },
    ],
    columns: [
      { title: 'Status', type: 'STATUS', position: 0, settings: { labels: STATUS_LABELS.accountType } },
      { title: 'Industry', type: 'TEXT', position: 1 },
      { title: 'Website', type: 'URL', position: 2 },
      { title: 'Domain', type: 'TEXT', position: 3 },
      { title: 'Size', type: 'DROPDOWN', position: 4, settings: { options: [
        { id: '1-10', label: '1-10' }, { id: '11-50', label: '11-50' },
        { id: '51-200', label: '51-200' }, { id: '201-500', label: '201-500' },
        { id: '500+', label: '500+' },
      ] } },
      { title: 'Revenue', type: 'NUMBER', position: 5 },
      { title: 'Owner', type: 'PEOPLE', position: 6, settings: { allowMultiple: false } },
      { title: 'HQ Location', type: 'TEXT', position: 7 },
      { title: 'Notes', type: 'LONG_TEXT', position: 8 },
    ],
  },

  // ── Deals Board ──
  {
    name: 'Deals',
    boardType: CRM_BOARD_TYPES.DEALS,
    color: '#e2445c',
    icon: '💰',
    groups: [
      { name: 'Sourcing', color: '#579bfc', position: 0 },
      { name: 'Screening', color: '#a25ddc', position: 1 },
      { name: 'Due Diligence', color: '#fdab3d', position: 2 },
      { name: 'Negotiation', color: '#e2445c', position: 3 },
      { name: 'Closed Won', color: '#00c875', position: 4 },
      { name: 'Closed Lost', color: '#c4c4c4', position: 5 },
    ],
    columns: [
      { title: 'Stage', type: 'STATUS', position: 0, settings: { labels: STATUS_LABELS.dealStage } },
      { title: 'Deal Value', type: 'NUMBER', position: 1 },
      { title: 'Probability', type: 'NUMBER', position: 2 },
      { title: 'Expected Close', type: 'DATE', position: 3 },
      { title: 'Owner', type: 'PEOPLE', position: 4, settings: { allowMultiple: false } },
      { title: 'Contact', type: 'TEXT', position: 5 },
      { title: 'Company', type: 'TEXT', position: 6 },
      { title: 'Priority', type: 'STATUS', position: 7, settings: { labels: STATUS_LABELS.priority } },
      { title: 'Notes', type: 'LONG_TEXT', position: 8 },
    ],
  },
];

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Get CRM boards for a workspace. Creates them if they don't exist (lazy init).
 */
export async function getCrmBoards(workspaceId: string, userId: string) {
  // Check if CRM boards already exist
  const existing = await prisma.board.findMany({
    where: {
      workspaceId,
      boardType: { not: null },
      deletedAt: null,
    },
    orderBy: { position: 'asc' },
    include: {
      _count: { select: { items: { where: { deletedAt: null, parentId: null } } } },
    },
  });

  if (existing.length >= 4) {
    return existing;
  }

  // Create missing CRM boards
  const existingTypes = new Set(existing.map((b) => b.boardType));
  const toCreate = CRM_BOARDS.filter((def) => !existingTypes.has(def.boardType));

  for (const def of toCreate) {
    await createCrmBoard(workspaceId, userId, def);
  }

  // Re-fetch all
  return prisma.board.findMany({
    where: {
      workspaceId,
      boardType: { not: null },
      deletedAt: null,
    },
    orderBy: { position: 'asc' },
    include: {
      _count: { select: { items: { where: { deletedAt: null, parentId: null } } } },
    },
  });
}

// ============================================================================
// INTERNALS
// ============================================================================

async function createCrmBoard(workspaceId: string, userId: string, def: CrmBoardDef) {
  const board = await prisma.board.create({
    data: {
      name: def.name,
      color: def.color,
      icon: def.icon,
      boardType: def.boardType,
      workspaceId,
      creatorId: userId,
      position: CRM_BOARDS.indexOf(def),
    },
  });

  // Create groups
  for (const g of def.groups) {
    await prisma.itemGroup.create({
      data: {
        boardId: board.id,
        name: g.name,
        color: g.color,
        position: g.position,
      },
    });
  }

  // Create columns
  for (const col of def.columns) {
    await prisma.column.create({
      data: {
        boardId: board.id,
        title: col.title,
        type: col.type as any,
        position: col.position,
        settings: (col.settings ?? {}) as any,
      },
    });
  }

  return board;
}
