import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';

// Board and column IDs for Projects Roster Board
const PROJECTS_BOARD_ID = 'cmjc1i3ezbumjdh5b0sulmfvv';

const COLUMN_MAP = {
  omegaProjectId: 'cmjc1i3jkbuoxdh5b5csqwwg9',    // OMEGA Project ID (NUMBER)
  projectHealth: 'cmjc1i3fabumndh5bh45p4ma3',     // Project Health (STATUS)
  company: 'cmjc1i3fhbumrdh5biuuq8r9e',           // Company (STATUS)
  technology: 'cmjc1i3iebuo9dh5bj8xl6yil',        // Technology (STATUS)
  projectStatus: 'cmjc1i3iabuo7dh5b9sq803gr',     // Project status (STATUS)
  isRemote: 'cmjc1i3iibuobdh5bbsnjiszp',          // Is Remote (STATUS)
  endClient: 'cmjc1i3g5bun5dh5b9h9vn8q0',         // End Client (TEXT)
  positionTitle: 'cmjc1i3gvbunfdh5bvtkhp6np',     // Position Title (TEXT)
  mainSme: 'cmjc1i3glbun9dh5bnyk4wml3',           // MAIN SME (PEOPLE)
  clusterLead: 'cmjc1i3jabuordh5bdi5bzofr',       // Cluster Lead (PEOPLE)
  actualStartDate: 'cmkqrj04v0001jaulvnzzw9b0',   // Actual Start Date (DATE)
  expectedEndDate: 'cmjc1i3gsbunddh5b038u182y',   // Expected End Date (DATE)
};

const GROUP_MAP: Record<string, string> = {
  'Active': 'cmjc1i3pfburrdh5boehq5zkv',
  'ON_HOLD': 'cmjc1i3piburtdh5btumor41u',
  'On Hold': 'cmjc1i3piburtdh5btumor41u',
  'ARCHIVED': 'cmjc1i3poburxdh5bj1t7imu0',
  'Archived': 'cmjc1i3poburxdh5bj1t7imu0',
  'ABANDONED': 'cmjc1i3pvbus1dh5b0ub78fur',
  'Abandoned': 'cmjc1i3pvbus1dh5b0ub78fur',
  'CANCELLED': 'cmjc1i3pybus3dh5bzg75cbjl',
  'Cancelled': 'cmjc1i3pybus3dh5bzg75cbjl',
  'COMPLETED': 'cmjc1i3q4bus7dh5b77mxsh4k',
  'Completed': 'cmjc1i3q4bus7dh5b77mxsh4k',
  'Closed': 'cmjc1i3q4bus7dh5b77mxsh4k',
};

const DEFAULT_GROUP_ID = 'cmjc1i3pfburrdh5boehq5zkv'; // Active Projects

export interface OmegaProjectInput {
  omegaProjectId: number;
  name: string;
  projectHealth?: string;
  company?: string;
  technology?: string;
  status?: string;
  isRemote?: string;
  endClient?: string;
  positionTitle?: string;
  mainSmeEmail?: string;
  clusterLeadEmail?: string;
  actualStartDate?: string;
  expectedEndDate?: string;
}

export interface SyncResult {
  omegaProjectId: number;
  pmItemId: string;
  action: 'created' | 'updated';
}

function extractTextValue(value: Record<string, unknown>): string | null {
  if (typeof value.text === 'string') return value.text;
  if (typeof value.label === 'string') return value.label;
  return null;
}

function extractNumValue(value: Record<string, unknown>): number | null {
  if (typeof value.number === 'number') return value.number;
  return null;
}

function extractDateValue(value: Record<string, unknown>): Date | null {
  if (value.date && typeof value.date === 'string') {
    const parsed = new Date(value.date);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

async function findUserByEmail(email: string): Promise<string | null> {
  if (!email) return null;
  const user = await prisma.user.findFirst({
    where: { 
      OR: [
        { email: { equals: email, mode: 'insensitive' } },
        { email: { equals: email.toLowerCase() } }
      ]
    },
    select: { id: true }
  });
  return user?.id || null;
}

interface ExistingItemResult {
  itemId: string;
  hasOmegaId: boolean;
  matchedBy: 'omegaId' | 'name';
}

async function findExistingItem(omegaProjectId: number, itemName: string): Promise<ExistingItemResult | null> {
  // First, try to find by OMEGA Project ID (most reliable)
  const itemByOmegaId = await prisma.itemValue.findFirst({
    where: {
      columnId: COLUMN_MAP.omegaProjectId,
      numValue: omegaProjectId,
      item: {
        deletedAt: null,
        boardId: PROJECTS_BOARD_ID
      }
    },
    include: { item: true }
  });
  
  if (itemByOmegaId?.item?.id) {
    return {
      itemId: itemByOmegaId.item.id,
      hasOmegaId: true,
      matchedBy: 'omegaId'
    };
  }

  // If not found by OMEGA ID, try to find by exact name match
  // Only match items that DON'T already have an OMEGA Project ID set
  const itemByName = await prisma.item.findFirst({
    where: {
      boardId: PROJECTS_BOARD_ID,
      deletedAt: null,
      name: { equals: itemName, mode: 'insensitive' },
      // Exclude items that already have OMEGA Project ID set
      NOT: {
        values: {
          some: {
            columnId: COLUMN_MAP.omegaProjectId,
            numValue: { not: null }
          }
        }
      }
    },
    select: { id: true }
  });

  if (itemByName?.id) {
    return {
      itemId: itemByName.id,
      hasOmegaId: false,
      matchedBy: 'name'
    };
  }

  return null;
}

// Legacy function for backward compatibility
async function findExistingItemByOmegaId(omegaProjectId: number): Promise<string | null> {
  const itemValue = await prisma.itemValue.findFirst({
    where: {
      columnId: COLUMN_MAP.omegaProjectId,
      numValue: omegaProjectId,
      item: {
        deletedAt: null,
        boardId: PROJECTS_BOARD_ID
      }
    },
    include: { item: true }
  });
  
  return itemValue?.item?.id || null;
}

function getGroupIdForStatus(status?: string): string {
  if (!status) return DEFAULT_GROUP_ID;
  return GROUP_MAP[status] || DEFAULT_GROUP_ID;
}

export async function syncProject(project: OmegaProjectInput): Promise<SyncResult> {
  // Find existing item by OMEGA ID OR by name
  const existingItem = await findExistingItem(project.omegaProjectId, project.name);
  const existingItemId = existingItem?.itemId || null;
  
  console.log(`[SYNC] Project ${project.omegaProjectId} (${project.name}): ${existingItem ? `found by ${existingItem.matchedBy}` : 'not found, will create'}`);
  
  // Resolve user IDs from emails
  const mainSmeUserId = project.mainSmeEmail 
    ? await findUserByEmail(project.mainSmeEmail) 
    : null;
  const clusterLeadUserId = project.clusterLeadEmail 
    ? await findUserByEmail(project.clusterLeadEmail) 
    : null;

  // Build column values
  const columnValues: Array<{ columnId: string; value: Prisma.InputJsonValue; textValue?: string; numValue?: number; dateValue?: Date }> = [];

  // OMEGA Project ID (NUMBER)
  columnValues.push({
    columnId: COLUMN_MAP.omegaProjectId,
    value: { number: project.omegaProjectId },
    numValue: project.omegaProjectId
  });

  // Project Health (STATUS)
  if (project.projectHealth) {
    columnValues.push({
      columnId: COLUMN_MAP.projectHealth,
      value: { label: project.projectHealth },
      textValue: project.projectHealth
    });
  }

  // Company (STATUS)
  if (project.company) {
    columnValues.push({
      columnId: COLUMN_MAP.company,
      value: { label: project.company },
      textValue: project.company
    });
  }

  // Technology (STATUS)
  if (project.technology) {
    columnValues.push({
      columnId: COLUMN_MAP.technology,
      value: { label: project.technology },
      textValue: project.technology
    });
  }

  // Project Status (STATUS)
  if (project.status) {
    columnValues.push({
      columnId: COLUMN_MAP.projectStatus,
      value: { label: project.status },
      textValue: project.status
    });
  }

  // Is Remote (STATUS)
  if (project.isRemote) {
    columnValues.push({
      columnId: COLUMN_MAP.isRemote,
      value: { label: project.isRemote },
      textValue: project.isRemote
    });
  }

  // End Client (TEXT)
  if (project.endClient) {
    columnValues.push({
      columnId: COLUMN_MAP.endClient,
      value: { text: project.endClient },
      textValue: project.endClient
    });
  }

  // Position Title (TEXT)
  if (project.positionTitle) {
    columnValues.push({
      columnId: COLUMN_MAP.positionTitle,
      value: { text: project.positionTitle },
      textValue: project.positionTitle
    });
  }

  // MAIN SME (PEOPLE)
  if (mainSmeUserId) {
    columnValues.push({
      columnId: COLUMN_MAP.mainSme,
      value: { userIds: [mainSmeUserId] },
      textValue: project.mainSmeEmail
    });
  }

  // Cluster Lead (PEOPLE)
  if (clusterLeadUserId) {
    columnValues.push({
      columnId: COLUMN_MAP.clusterLead,
      value: { userIds: [clusterLeadUserId] },
      textValue: project.clusterLeadEmail
    });
  }

  // Actual Start Date (DATE)
  if (project.actualStartDate) {
    const dateValue = new Date(project.actualStartDate);
    if (!isNaN(dateValue.getTime())) {
      columnValues.push({
        columnId: COLUMN_MAP.actualStartDate,
        value: { date: project.actualStartDate },
        dateValue
      });
    }
  }

  // Expected End Date (DATE)
  if (project.expectedEndDate) {
    const dateValue = new Date(project.expectedEndDate);
    if (!isNaN(dateValue.getTime())) {
      columnValues.push({
        columnId: COLUMN_MAP.expectedEndDate,
        value: { date: project.expectedEndDate },
        dateValue
      });
    }
  }

  const groupId = getGroupIdForStatus(project.status);

  if (existingItemId) {
    // Update existing item
    await prisma.$transaction(async (tx) => {
      // Update group if status changed
      await tx.item.update({
        where: { id: existingItemId },
        data: { 
          name: project.name,
          groupId,
          updatedAt: new Date()
        }
      });

      // Upsert each column value
      for (const cv of columnValues) {
        await tx.itemValue.upsert({
          where: {
            itemId_columnId: {
              itemId: existingItemId,
              columnId: cv.columnId
            }
          },
          create: {
            itemId: existingItemId,
            columnId: cv.columnId,
            value: cv.value,
            textValue: cv.textValue || null,
            numValue: cv.numValue ?? null,
            dateValue: cv.dateValue || null
          },
          update: {
            value: cv.value,
            textValue: cv.textValue || null,
            numValue: cv.numValue ?? null,
            dateValue: cv.dateValue || null
          }
        });
      }
    });

    return {
      omegaProjectId: project.omegaProjectId,
      pmItemId: existingItemId,
      action: 'updated'
    };
  } else {
    // Create new item
    // Get max position in group
    const maxPos = await prisma.item.aggregate({
      where: { groupId, parentId: null },
      _max: { position: true }
    });
    const position = (maxPos._max.position ?? -1) + 1;

    // Get a system user for creatorId (first user in the system)
    const systemUser = await prisma.user.findFirst({
      select: { id: true },
      orderBy: { createdAt: 'asc' }
    });
    
    if (!systemUser) {
      throw new AppError('No system user found for sync operations', 500);
    }

    const newItem = await prisma.item.create({
      data: {
        boardId: PROJECTS_BOARD_ID,
        groupId,
        name: project.name,
        position,
        creatorId: systemUser.id,
        values: {
          create: columnValues.map(cv => ({
            columnId: cv.columnId,
            value: cv.value,
            textValue: cv.textValue || null,
            numValue: cv.numValue ?? null,
            dateValue: cv.dateValue || null
          }))
        }
      }
    });

    return {
      omegaProjectId: project.omegaProjectId,
      pmItemId: newItem.id,
      action: 'created'
    };
  }
}

export async function getProjectByOmegaId(omegaProjectId: number) {
  const itemId = await findExistingItemByOmegaId(omegaProjectId);
  
  if (!itemId) {
    return null;
  }

  const item = await prisma.item.findFirst({
    where: { id: itemId, deletedAt: null },
    include: {
      values: true,
      group: true
    }
  });

  return item;
}

export async function batchSyncProjects(projects: OmegaProjectInput[]): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  
  // Process in smaller batches to avoid overwhelming the database
  const batchSize = 10;
  for (let i = 0; i < projects.length; i += batchSize) {
    const batch = projects.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(p => syncProject(p)));
    results.push(...batchResults);
  }

  return results;
}

export function getBoardId(): string {
  return PROJECTS_BOARD_ID;
}
