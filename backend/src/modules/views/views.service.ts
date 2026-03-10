// ============================================================================
// BOARD VIEWS SERVICE
// ============================================================================

import { prisma } from '../../config/database';
import {
  FilterDefinition,
  SortDescriptor,
  CreateViewInput,
  UpdateViewInput,
  BoardViewResponse,
  PaginatedResponse,
  BoardQueryParams,
} from './views.types';
import {
  buildFilterWhereClause,
  buildSortOrderBy,
  calculatePagination,
} from './query-builder';

// ============================================================================
// SAVED VIEWS CRUD
// ============================================================================

export async function getViewsForBoard(
  boardId: string,
  userId: string
): Promise<BoardViewResponse[]> {
  const views = await prisma.boardView.findMany({
    where: {
      boardId,
      OR: [
        { ownerId: userId },
        { isShared: true },
      ],
    },
    include: {
      owner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: [
      { isDefault: 'desc' },
      { name: 'asc' },
    ],
  });

  return views.map(view => ({
    ...view,
    filters: view.filters as unknown as FilterDefinition,
    sorts: view.sorts as unknown as SortDescriptor[],
  }));
}

export async function getViewById(
  viewId: string,
  userId: string
): Promise<BoardViewResponse | null> {
  const view = await prisma.boardView.findFirst({
    where: {
      id: viewId,
      OR: [
        { ownerId: userId },
        { isShared: true },
      ],
    },
    include: {
      owner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  if (!view) return null;

  return {
    ...view,
    filters: view.filters as unknown as FilterDefinition,
    sorts: view.sorts as unknown as SortDescriptor[],
  };
}

export async function createView(
  boardId: string,
  userId: string,
  input: CreateViewInput
): Promise<BoardViewResponse> {
  // If setting as default, unset other defaults for this user/board
  if (input.isDefault) {
    await prisma.boardView.updateMany({
      where: {
        boardId,
        ownerId: userId,
        isDefault: true,
      },
      data: { isDefault: false },
    });
  }

  const view = await prisma.boardView.create({
    data: {
      boardId,
      ownerId: userId,
      name: input.name,
      description: input.description,
      filters: (input.filters || { groups: [] }) as object,
      sorts: (input.sorts || []) as object[],
      hiddenColumnIds: input.hiddenColumnIds || [],
      isDefault: input.isDefault || false,
      isShared: input.isShared || false,
    },
    include: {
      owner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  return {
    ...view,
    filters: view.filters as unknown as FilterDefinition,
    sorts: view.sorts as unknown as SortDescriptor[],
  };
}

export async function updateView(
  viewId: string,
  userId: string,
  input: UpdateViewInput
): Promise<BoardViewResponse | null> {
  // Check ownership
  const existing = await prisma.boardView.findFirst({
    where: {
      id: viewId,
      ownerId: userId,
    },
  });

  if (!existing) return null;

  // If setting as default, unset other defaults
  if (input.isDefault) {
    await prisma.boardView.updateMany({
      where: {
        boardId: existing.boardId,
        ownerId: userId,
        isDefault: true,
        NOT: { id: viewId },
      },
      data: { isDefault: false },
    });
  }

  const view = await prisma.boardView.update({
    where: { id: viewId },
    data: {
      name: input.name,
      description: input.description,
      filters: input.filters !== undefined ? (input.filters as object) : undefined,
      sorts: input.sorts !== undefined ? (input.sorts as object[]) : undefined,
      hiddenColumnIds: input.hiddenColumnIds,
      isDefault: input.isDefault,
      isShared: input.isShared,
    },
    include: {
      owner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  return {
    ...view,
    filters: view.filters as unknown as FilterDefinition,
    sorts: view.sorts as unknown as SortDescriptor[],
  };
}

export async function deleteView(
  viewId: string,
  userId: string
): Promise<boolean> {
  const result = await prisma.boardView.deleteMany({
    where: {
      id: viewId,
      ownerId: userId,
    },
  });

  return result.count > 0;
}

export async function setDefaultView(
  viewId: string,
  userId: string,
  boardId: string
): Promise<boolean> {
  // Unset all other defaults
  await prisma.boardView.updateMany({
    where: {
      boardId,
      ownerId: userId,
      isDefault: true,
    },
    data: { isDefault: false },
  });

  // Set new default
  const result = await prisma.boardView.updateMany({
    where: {
      id: viewId,
      ownerId: userId,
    },
    data: { isDefault: true },
  });

  return result.count > 0;
}

// ============================================================================
// FILTERED ITEMS QUERY
// ============================================================================

export async function getFilteredItems(
  boardId: string,
  params: BoardQueryParams,
  userId?: string
): Promise<PaginatedResponse<any>> {
  const { filters: rawFilters, sorts, page = 1, pageSize = 50, search } = params;
  const pagination = calculatePagination(page, pageSize);

  const resolveIncludesMeFilters = async (
    input: BoardQueryParams['filters']
  ): Promise<BoardQueryParams['filters']> => {
    if (!input || !userId) return input;
    const hasIncludesMe = input.groups.some((g) =>
      g.conditions.some(
        (c) => c.columnType === 'PEOPLE' && c.operator === 'includesMe'
      )
    );
    if (!hasIncludesMe) return input;

    const user = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { firstName: true, lastName: true, email: true },
    });
    if (!user) return input;

    const terms = new Set<string>();
    const firstName = user.firstName?.trim();
    const lastName = user.lastName?.trim();
    const fullName = `${firstName || ''} ${lastName || ''}`.trim();
    if (fullName) terms.add(fullName);
    if (firstName) terms.add(firstName);
    if (lastName) terms.add(lastName);
    if (user.email) terms.add(user.email.trim());

    if (terms.size === 0) return input;
    const value = Array.from(terms);

    return {
      ...input,
      groups: input.groups.map((group) => ({
        ...group,
        conditions: group.conditions.map((condition) => {
          if (
            condition.columnType === 'PEOPLE' &&
            condition.operator === 'includesMe'
          ) {
            return {
              ...condition,
              operator: 'includes',
              value,
            };
          }
          return condition;
        }),
      })),
    };
  };

  const filters = await resolveIncludesMeFilters(rawFilters);

  const peopleColumnIds = (filters?.groups || [])
    .flatMap((g) => g.conditions || [])
    .filter((c) => c?.columnType === 'PEOPLE')
    .map((c) => c.columnId)
    .filter(Boolean);

  const dateColumnIds = (filters?.groups || [])
    .flatMap((g) => g.conditions || [])
    .filter((c) => c?.columnType === 'DATE' || c?.columnType === 'TIMELINE')
    .map((c) => c.columnId)
    .filter(Boolean);

  console.log('[views.getFilteredItems] incoming filters:', JSON.stringify(filters ?? null));
  console.log('[views.getFilteredItems] peopleColumnIds:', peopleColumnIds);

  // Debug: Log column titles for PEOPLE columns being filtered
  if (peopleColumnIds.length > 0) {
    const columnInfo = await prisma.column.findMany({
      where: { id: { in: peopleColumnIds } },
      select: { id: true, title: true, type: true },
    });
    console.log('[views.getFilteredItems] PEOPLE columns being filtered:', columnInfo);
  }

  // Backfill PEOPLE textValue for existing data so filtering works reliably.
  // (Temporary mitigation; can be removed once a one-time migration is done.)
  if (peopleColumnIds.length > 0) {
    // First, collect all userIds that need to be resolved to names
    const collectUserIds = (value: unknown): string[] => {
      if (!value || typeof value !== 'object') return [];
      const obj = value as Record<string, unknown>;
      if (Array.isArray(obj.userIds)) {
        return (obj.userIds as unknown[])
          .map((n) => (n === null || n === undefined ? '' : String(n)).trim())
          .filter(Boolean);
      }
      return [];
    };

    // Fetch items with PEOPLE values to check for userIds
    const peopleValues = await prisma.itemValue.findMany({
      where: {
        columnId: { in: peopleColumnIds },
        item: { boardId, deletedAt: null, parentId: null },
      },
      select: { id: true, value: true, textValue: true },
      take: 5000,
    });

    // Collect all unique userIds
    const allUserIds = new Set<string>();
    for (const pv of peopleValues) {
      const ids = collectUserIds(pv.value as unknown);
      ids.forEach((id) => allUserIds.add(id));
    }

    // Lookup users by ID to get their names
    let userNameMap = new Map<string, string>();
    
    // Also build a reverse map: name -> name (for name-based lookups)
    let usersByName = new Map<string, string>();
    
    // Get ALL users to build a comprehensive lookup (for Monday.com imports that use numeric IDs)
    const allUsers = await prisma.user.findMany({
      where: { deletedAt: null },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    
    for (const u of allUsers) {
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.trim();
      const name = fullName || u.email;
      userNameMap.set(u.id, name);
      
      // Also map by lowercase name for fuzzy matching
      if (fullName) {
        usersByName.set(fullName.toLowerCase(), fullName);
      }
    }

    // Helper to normalize name - replace hyphens with spaces for consistent matching
    const normalizeName = (name: string): string => {
      return name.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    };

    const toTextValue = (value: unknown): string | null => {
      if (!value) return null;
      
      // Handle string values (might be a name or JSON string)
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return null;
        // Try to parse as JSON
        try {
          const parsed = JSON.parse(trimmed);
          if (typeof parsed === 'object') {
            return toTextValue(parsed);
          }
          return normalizeName(trimmed);
        } catch {
          // Not JSON, treat as plain text name
          return normalizeName(trimmed);
        }
      }
      
      if (typeof value !== 'object') return null;
      const obj = value as Record<string, unknown>;
      
      // Handle direct text field
      if (obj.text && typeof obj.text === 'string') return normalizeName(obj.text);
      
      // Handle names array
      if (Array.isArray(obj.names)) {
        const names = (obj.names as unknown[])
          .map((n) => (n === null || n === undefined ? '' : normalizeName(String(n))))
          .filter(Boolean);
        if (names.length > 0) return names.join(', ');
      }
      
      // Handle people array
      if (Array.isArray(obj.people)) {
        const people = (obj.people as unknown[])
          .map((p) => {
            if (!p || typeof p !== 'object') return '';
            const pObj = p as Record<string, unknown>;
            const name = normalizeName(
              (pObj.name ?? `${pObj.firstName ?? ''} ${pObj.lastName ?? ''}`)
                .toString()
            );
            const email = pObj.email ? String(pObj.email).trim() : '';
            if (name && email) return `${name} <${email}>`;
            return name || email;
          })
          .map((s) => s.trim())
          .filter(Boolean);
        if (people.length > 0) return people.join(', ');
      }
      
      // Handle single person object (not in array)
      if (obj.name || obj.firstName || obj.lastName) {
        const name = normalizeName(
          (obj.name ?? `${obj.firstName ?? ''} ${obj.lastName ?? ''}`)
            .toString()
        );
        if (name) return name;
      }
      
      // Resolve userIds array to actual names using the lookup map
      if (Array.isArray(obj.userIds)) {
        const names = (obj.userIds as unknown[])
          .map((id) => {
            const idStr = (id === null || id === undefined ? '' : String(id)).trim();
            const name = userNameMap.get(idStr) || idStr;
            return normalizeName(name);
          })
          .filter(Boolean);
        if (names.length > 0) return names.join(', ');
      }
      
      // Handle single userId (not in array)
      if (obj.userId && typeof obj.userId === 'string') {
        const name = userNameMap.get(obj.userId.trim());
        if (name) return normalizeName(name);
      }
      
      // Handle personsAndTeams array (Monday.com format)
      if (Array.isArray(obj.personsAndTeams)) {
        const names = (obj.personsAndTeams as unknown[])
          .map((p) => {
            if (!p || typeof p !== 'object') return '';
            const pObj = p as Record<string, unknown>;
            // Try direct name first
            if (pObj.name) return normalizeName(String(pObj.name));
            // Try to look up by ID (could be UUID or numeric)
            if (pObj.id) {
              const idStr = String(pObj.id).trim();
              const name = userNameMap.get(idStr) || '';
              return name ? normalizeName(name) : '';
            }
            return '';
          })
          .filter(Boolean);
        if (names.length > 0) return names.join(', ');
      }
      
      // Handle changed_at format (Monday.com import)
      if (obj.changed_at && (obj.personsAndTeams || obj.persons_and_teams)) {
        const personsData = obj.personsAndTeams || obj.persons_and_teams;
        if (Array.isArray(personsData)) {
          const names = (personsData as unknown[])
            .map((p) => {
              if (!p || typeof p !== 'object') return '';
              const pObj = p as Record<string, unknown>;
              // Try direct name first
              if (pObj.name) return normalizeName(String(pObj.name));
              // Try to look up by ID
              if (pObj.id) {
                const idStr = String(pObj.id);
                const name = userNameMap.get(idStr) || '';
                return name ? normalizeName(name) : '';
              }
              return '';
            })
            .filter(Boolean);
          if (names.length > 0) return names.join(', ');
        }
      }
      
      // Last resort: check for any displayValue or label field
      if (obj.displayValue && typeof obj.displayValue === 'string') {
        return normalizeName(obj.displayValue);
      }
      if (obj.label && typeof obj.label === 'string') {
        return normalizeName(obj.label);
      }
      
      return null;
    };

    // Force backfill ALL PEOPLE values to ensure textValue matches current value data
    // This is more aggressive but ensures filtering works correctly
    const needsBackfill = peopleValues.filter((v) => {
      // Compute what the textValue SHOULD be from the current value
      const expectedTextValue = toTextValue(v.value as unknown);
      // Backfill if textValue is different from expected (or null/empty)
      if (!v.textValue || v.textValue === '') return true;
      if (!expectedTextValue) {
        // Also backfill if textValue contains hyphens (needs normalization)
        if (!v.textValue.includes('@') && v.textValue.includes('-')) return true;
        return false;
      }
      // If the expected value doesn't match current textValue, backfill it
      return v.textValue.toLowerCase() !== expectedTextValue.toLowerCase();
    });

    if (needsBackfill.length > 0) {
      console.log('[views.getFilteredItems] backfill people textValue count:', needsBackfill.length);
      await prisma.$transaction(
        needsBackfill
          .map((v) => {
            const nextFromValue = toTextValue(v.value as unknown);
            const nextFromTextValue =
              v.textValue && !v.textValue.includes('@')
                ? normalizeName(v.textValue)
                : null;
            const next = nextFromValue ?? nextFromTextValue;
            if (!next) return null;
            return prisma.itemValue.update({
              where: { id: v.id },
              data: { textValue: next },
            });
          })
          .filter(Boolean) as any
      );
    }

    // Debug: Log all textValues for PEOPLE columns to help diagnose filtering issues
    const debugPeopleValues = await prisma.itemValue.findMany({
      where: {
        columnId: { in: peopleColumnIds },
        item: { boardId, deletedAt: null, parentId: null },
      },
      select: { 
        id: true, 
        textValue: true, 
        value: true,
        item: { select: { id: true, name: true } },
        column: { select: { title: true } }
      },
      take: 200,
    });
    
    // Extract the filter value for this PEOPLE column
    const filterValue = (filters?.groups || [])
      .flatMap((g) => g.conditions || [])
      .filter((c) => c?.columnType === 'PEOPLE')
      .map((c) => c.value)
      .flat()
      .filter(Boolean)
      .map((v) => String(v).toLowerCase());
    
    console.log('[views.getFilteredItems] PEOPLE filter value(s):', filterValue);
    console.log('[views.getFilteredItems] Total PEOPLE column values found:', debugPeopleValues.length);
    
    // Check how many match the filter value
    const matches = debugPeopleValues.filter(v => {
      const tv = v.textValue?.toLowerCase() || '';
      return filterValue.some(fv => tv.includes(fv));
    });
    
    console.log('[views.getFilteredItems] Items matching filter in textValue:', matches.length);
    
    // Log items that DON'T match but might be expected to
    const nonMatches = debugPeopleValues.filter(v => {
      const tv = v.textValue?.toLowerCase() || '';
      return !filterValue.some(fv => tv.includes(fv));
    });
    
    console.log('[views.getFilteredItems] Sample of NON-matching items (first 5):', 
      nonMatches.slice(0, 5).map(v => ({
        itemName: v.item.name,
        column: v.column.title,
        textValue: v.textValue,
        rawValue: JSON.stringify(v.value).substring(0, 200)
      }))
    );
    
    console.log('[views.getFilteredItems] Matching items:', 
      matches.map(v => ({ itemName: v.item.name, textValue: v.textValue }))
    );
    
    // Debug: Check if any items that SHOULD match are in non-matches
    const shouldMatchButDont = nonMatches.filter(v => {
      const tv = v.textValue?.toLowerCase() || '';
      // Check if textValue contains any part of the filter values
      return filterValue.some(fv => {
        const firstWord = fv.split(' ')[0] || '';
        return firstWord && tv.includes(firstWord);
      });
    });
    if (shouldMatchButDont.length > 0) {
      console.log('[views.getFilteredItems] POTENTIAL BUG - items with partial match but not matching:',
        shouldMatchButDont.map(v => ({
          itemName: v.item.name,
          textValue: v.textValue,
          textValueLength: v.textValue?.length,
          containsBharat: v.textValue?.toLowerCase().includes('bharat'),
          containsKumar: v.textValue?.toLowerCase().includes('kumar'),
          containsBharatKumar: v.textValue?.toLowerCase().includes('bharat kumar'),
        }))
      );
    }
    
    // Also log the exact columnId being filtered vs what's in the data
    const columnIdsInData = new Set(debugPeopleValues.map(v => v.column.title));
    console.log('[views.getFilteredItems] PEOPLE columns in data:', Array.from(columnIdsInData));
  }

  // Backfill DATE/TIMELINE dateValue for existing data so date filters work reliably.
  if (dateColumnIds.length > 0) {
    const toDateValue = (value: unknown): Date | null => {
      if (!value) return null;
      const parseDateInput = (input: string): Date | null => {
        const trimmed = input.trim();
        if (!trimmed) return null;
        const dmyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (dmyMatch) {
          const day = Number(dmyMatch[1]);
          const month = Number(dmyMatch[2]);
          const year = Number(dmyMatch[3]);
          const date = new Date(Date.UTC(year, month - 1, day));
          return Number.isNaN(date.getTime()) ? null : date;
        }
        const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (ymdMatch) {
          const year = Number(ymdMatch[1]);
          const month = Number(ymdMatch[2]);
          const day = Number(ymdMatch[3]);
          const date = new Date(Date.UTC(year, month - 1, day));
          return Number.isNaN(date.getTime()) ? null : date;
        }
        const isoPrefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
        if (isoPrefixMatch) {
          const year = Number(isoPrefixMatch[1]);
          const month = Number(isoPrefixMatch[2]);
          const day = Number(isoPrefixMatch[3]);
          const date = new Date(Date.UTC(year, month - 1, day));
          return Number.isNaN(date.getTime()) ? null : date;
        }
        const parsed = new Date(trimmed);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
      };

      let raw: Record<string, unknown> | null = null;
      if (typeof value === 'string') {
        try {
          raw = JSON.parse(value) as Record<string, unknown>;
        } catch {
          return parseDateInput(value);
        }
      } else if (typeof value === 'object') {
        raw = value as Record<string, unknown>;
      }

      if (!raw) return null;
      const dateStr =
        (typeof raw.date === 'string' && raw.date) ||
        (typeof raw.startDate === 'string' && raw.startDate) ||
        (typeof raw.endDate === 'string' && raw.endDate) ||
        (typeof raw.dueDate === 'string' && raw.dueDate);
      if (!dateStr) return null;
      return parseDateInput(dateStr);
    };

    const missing = await prisma.itemValue.findMany({
      where: {
        columnId: { in: dateColumnIds },
        dateValue: null,
        item: { boardId, deletedAt: null },
      },
      select: { id: true, value: true },
      take: 2000,
    });

    if (missing.length > 0) {
      await prisma.$transaction(
        missing
          .map((v) => {
            const next = toDateValue(v.value as unknown);
            if (!next) return null;
            return prisma.itemValue.update({
              where: { id: v.id },
              data: { dateValue: next },
            });
          })
          .filter(Boolean) as any
      );
    }
  }

  // Build where clause
  const where = buildFilterWhereClause(boardId, filters, search);
  console.log('[views.getFilteredItems] where:', JSON.stringify(where));

  // Build orderBy
  const orderBy = buildSortOrderBy(sorts);

  // Execute count and data queries in parallel
  const [totalItems, items] = await Promise.all([
    prisma.item.count({ where }),
    prisma.item.findMany({
      where,
      orderBy,
      skip: pagination.skip,
      take: pagination.take,
      include: {
        values: {
          include: {
            column: {
              select: {
                id: true,
                title: true,
                type: true,
              },
            },
          },
        },
        group: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
        creator: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
          },
        },
        assignees: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                avatarUrl: true,
              },
            },
          },
        },
        subitems: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' },
          include: {
            values: {
              include: {
                column: {
                  select: {
                    id: true,
                    title: true,
                    type: true,
                  },
                },
              },
            },
          },
        },
        _count: {
          select: {
            comments: true,
          },
        },
      },
    }),
  ]);

  const totalPages = Math.ceil(totalItems / pagination.pageSize);

  console.log(`[getFilteredItems] Board: ${boardId}, Total: ${totalItems}, Returned: ${items.length}, Page: ${pagination.page}, PageSize: ${pagination.pageSize}`);

  // Hydrate PEOPLE column values with user data
  const hydratedItems = await hydratePeopleValues(items);

  return {
    data: hydratedItems,
    pagination: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      totalItems,
      totalPages,
      hasNext: pagination.page < totalPages,
      hasPrev: pagination.page > 1,
    },
  };
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

export async function getDefaultView(
  boardId: string,
  userId: string
): Promise<BoardViewResponse | null> {
  const view = await prisma.boardView.findFirst({
    where: {
      boardId,
      ownerId: userId,
      isDefault: true,
    },
    include: {
      owner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  if (!view) return null;

  return {
    ...view,
    filters: view.filters as unknown as FilterDefinition,
    sorts: view.sorts as unknown as SortDescriptor[],
  };
}

export async function duplicateView(
  viewId: string,
  userId: string,
  newName: string
): Promise<BoardViewResponse | null> {
  const original = await prisma.boardView.findFirst({
    where: {
      id: viewId,
      OR: [
        { ownerId: userId },
        { isShared: true },
      ],
    },
  });

  if (!original) return null;

  const view = await prisma.boardView.create({
    data: {
      boardId: original.boardId,
      ownerId: userId,
      name: newName,
      description: original.description,
      filters: original.filters as object,
      sorts: original.sorts as object[],
      hiddenColumnIds: original.hiddenColumnIds,
      isDefault: false,
      isShared: false,
    },
    include: {
      owner: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  return {
    ...view,
    filters: view.filters as unknown as FilterDefinition,
    sorts: view.sorts as unknown as SortDescriptor[],
  };
}

/**
 * Hydrate PEOPLE column values with actual user data
 * Looks up users by name/email and enriches the value with user details
 * Also hydrates subitem PEOPLE values
 */
async function hydratePeopleValues<T extends { 
  values?: Array<{ column: { type: string }; value: unknown }>;
  subitems?: Array<{ values?: Array<{ column?: { type: string }; value: unknown }> }>;
}>(
  items: T[]
): Promise<T[]> {
  // Collect all unique names from PEOPLE columns (items + subitems)
  const allNames = new Set<string>();
  
  const collectNames = (val: { column?: { type: string }; value: unknown }) => {
    if (val.column?.type === 'PEOPLE' && val.value) {
      const peopleValue = val.value as { names?: string[]; userIds?: string[]; text?: string };
      if (peopleValue.names) {
        peopleValue.names.forEach(name => allNames.add(name.toLowerCase()));
      }
      if (peopleValue.text) {
        allNames.add(peopleValue.text.toLowerCase());
      }
    }
  };
  
  for (const item of items) {
    // Collect from item values (guard against undefined)
    if (item.values) {
      for (const val of item.values) {
        collectNames(val);
      }
    }
    // Collect from subitem values
    if (item.subitems) {
      for (const subitem of item.subitems) {
        if (subitem.values) {
          for (const val of subitem.values) {
            collectNames(val);
          }
        }
      }
    }
  }

  if (allNames.size === 0) return items;

  // Lookup users by name (firstName + lastName) or email
  const users = await prisma.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        ...Array.from(allNames).map(name => ({
          email: { contains: name, mode: 'insensitive' as const },
        })),
        ...Array.from(allNames).map(name => ({
          firstName: { contains: name.split(' ')[0] || name, mode: 'insensitive' as const },
        })),
      ],
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      avatarUrl: true,
    },
  });

  // Build lookup map by name variations
  const userMap = new Map<string, typeof users[0]>();
  for (const user of users) {
    const fullName = `${user.firstName} ${user.lastName}`.toLowerCase().trim();
    const email = user.email.toLowerCase();
    const firstName = user.firstName.toLowerCase();
    
    userMap.set(fullName, user);
    userMap.set(email, user);
    userMap.set(firstName, user);
    if (user.lastName) {
      userMap.set(user.lastName.toLowerCase(), user);
    }
  }

  // Helper to hydrate a single PEOPLE value
  const hydrateValue = (val: { column?: { type: string }; value: unknown }) => {
    if (val.column?.type !== 'PEOPLE' || !val.value) return val;

    const peopleValue = val.value as { names?: string[]; userIds?: string[]; text?: string };
    const names = peopleValue.names || (peopleValue.text ? [peopleValue.text] : []);
    if (names.length === 0) return val;

    const hydratedPeople = names.map(name => {
      const user = userMap.get(name.toLowerCase());
      if (user) {
        return {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          avatarUrl: user.avatarUrl,
        };
      }
      // Return placeholder for unmatched names
      const nameParts = name.replace(/-/g, ' ').split(' ');
      return {
        id: name,
        firstName: nameParts[0] || name,
        lastName: nameParts.slice(1).join(' ') || '',
        avatarUrl: null,
      };
    });

    return {
      ...val,
      value: { ...peopleValue, people: hydratedPeople },
    };
  };

  // Hydrate items and subitems with user data
  return items.map(item => ({
    ...item,
    values: item.values?.map(hydrateValue) || [],
    subitems: item.subitems?.map(subitem => ({
      ...subitem,
      values: subitem.values?.map(hydrateValue),
    })),
  }));
}
