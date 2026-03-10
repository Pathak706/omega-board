// ============================================================================
// PRISMA QUERY BUILDER FOR FILTERS AND SORTS
// ============================================================================

import { Prisma, ColumnType } from '@prisma/client';
import {
  FilterDefinition,
  FilterGroup,
  FilterCondition,
  SortDescriptor,
  BoardQueryParams,
} from './views.types';

// Build Prisma where clause from filter definition
export function buildFilterWhereClause(
  boardId: string,
  filters?: FilterDefinition,
  search?: string
): Prisma.ItemWhereInput {
  const baseWhere: Prisma.ItemWhereInput = {
    boardId,
    deletedAt: null,
    parentId: null, // Only top-level items, not subitems
  };

  // Add search condition if provided
  if (search?.trim()) {
    baseWhere.name = {
      contains: search.trim(),
      mode: 'insensitive',
    };
  }

  // No filters, return base
  if (!filters?.groups?.length) {
    return baseWhere;
  }

  // Build filter conditions
  const groupConditions = filters.groups
    .map(group => buildGroupCondition(group))
    .filter(Boolean) as Prisma.ItemWhereInput[];

  if (groupConditions.length === 0) {
    return baseWhere;
  }

  // Groups are combined with AND
  return {
    ...baseWhere,
    AND: groupConditions,
  };
}

// Build condition for a filter group (AND/OR)
function buildGroupCondition(group: FilterGroup): Prisma.ItemWhereInput | null {
  if (!group.conditions?.length) {
    return null;
  }

  const conditions = group.conditions
    .map(condition => buildConditionClause(condition))
    .filter(Boolean) as Prisma.ItemWhereInput[];

  if (conditions.length === 0) {
    return null;
  }

  if (group.logic === 'OR') {
    return { OR: conditions };
  }

  return { AND: conditions };
}

// Build Prisma clause for a single filter condition
function buildConditionClause(condition: FilterCondition): Prisma.ItemWhereInput | null {
  const { columnId, columnType, operator, value, value2 } = condition;

  // Special handling for item name column
  if (columnId === '__name__') {
    return buildNameCondition(operator, value);
  }

  // Build condition based on column type
  switch (columnType) {
    case 'TEXT':
    case 'LONG_TEXT':
    case 'URL':
    case 'EMAIL':
    case 'PHONE':
      return buildTextCondition(columnId, operator, value);

    case 'NUMBER':
    case 'RATING':
      return buildNumberCondition(columnId, operator, value, value2);

    case 'DATE':
      return buildDateCondition(columnId, operator, value, value2);

    case 'TIMELINE':
      return buildTimelineCondition(columnId, operator, value, value2);

    case 'STATUS':
    case 'DROPDOWN':
      return buildStatusCondition(columnId, operator, value);

    case 'PEOPLE':
    case 'TAGS':
      return buildArrayCondition(columnId, operator, value);

    case 'CHECKBOX':
      return buildCheckboxCondition(columnId, operator, value);

    default:
      return null;
  }
}

// Build timeline column condition (uses DateTime comparisons)
function buildTimelineCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null,
  value2?: string | number | null
): Prisma.ItemWhereInput | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const parseDate = (input: string | number | boolean | string[] | null | undefined): Date | null => {
    if (input === null || input === undefined || input === '') return null;
    const raw = String(input).trim();
    if (!raw) return null;
    const dmyMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmyMatch) {
      const day = Number(dmyMatch[1]);
      const month = Number(dmyMatch[2]);
      const year = Number(dmyMatch[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const ymdMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const isoPrefixMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
    if (isoPrefixMatch) {
      const year = Number(isoPrefixMatch[1]);
      const month = Number(isoPrefixMatch[2]);
      const day = Number(isoPrefixMatch[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  };

  const startOfUtcDay = (date: Date): Date =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

  const addUtcDays = (date: Date, days: number): Date =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));

  const valueFilter = (dateCondition: Prisma.DateTimeNullableFilter): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        dateValue: dateCondition,
      },
    },
  });

  switch (operator) {
    case 'equals':
      if (!value) return null;
      const eqParsed = parseDate(value);
      if (!eqParsed) return null;
      const eqStart = startOfUtcDay(eqParsed);
      const eqNextDay = addUtcDays(eqParsed, 1);
      return valueFilter({ gte: eqStart, lt: eqNextDay });

    case 'notEquals':
      if (!value) return null;
      const neqParsed = parseDate(value);
      if (!neqParsed) return null;
      const neqStart = startOfUtcDay(neqParsed);
      const neqNextDay = addUtcDays(neqParsed, 1);
      return {
        OR: [
          valueFilter({ lt: neqStart }),
          valueFilter({ gte: neqNextDay }),
        ],
      };

    case 'before':
      if (!value) return null;
      const beforeParsed = parseDate(value);
      if (!beforeParsed) return null;
      return valueFilter({ lt: startOfUtcDay(beforeParsed) });

    case 'after':
      if (!value) return null;
      const afterParsed = parseDate(value);
      if (!afterParsed) return null;
      return valueFilter({ gte: addUtcDays(afterParsed, 1) });

    case 'between':
      if (!value || !value2) return null;
      const betweenStartParsed = parseDate(value);
      const betweenEndParsed = parseDate(value2);
      if (!betweenStartParsed || !betweenEndParsed) return null;
      const [betweenMin, betweenMax] =
        betweenStartParsed.getTime() <= betweenEndParsed.getTime()
          ? [betweenStartParsed, betweenEndParsed]
          : [betweenEndParsed, betweenStartParsed];
      const betweenStart = startOfUtcDay(betweenMin);
      const betweenEndNextDay = addUtcDays(betweenMax, 1);
      return valueFilter({ gte: betweenStart, lt: betweenEndNextDay });

    case 'today':
      return valueFilter({ gte: today, lt: tomorrow });

    case 'yesterday':
      return valueFilter({ gte: yesterday, lt: today });

    case 'thisWeek':
      const weekStart = new Date(today);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      return valueFilter({ gte: weekStart, lt: weekEnd });

    case 'lastWeek':
      const lastWeekStart = new Date(today);
      lastWeekStart.setDate(lastWeekStart.getDate() - lastWeekStart.getDay() - 7);
      const lastWeekEnd = new Date(lastWeekStart);
      lastWeekEnd.setDate(lastWeekEnd.getDate() + 7);
      return valueFilter({ gte: lastWeekStart, lt: lastWeekEnd });

    case 'thisMonth':
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      return valueFilter({ gte: monthStart, lt: monthEnd });

    case 'lastMonth':
      const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 1);
      return valueFilter({ gte: lastMonthStart, lt: lastMonthEnd });

    case 'pastDue':
      return valueFilter({ lt: today });

    case 'isEmpty':
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, dateValue: null } } },
        ],
      };

    case 'isNotEmpty':
      return valueFilter({ not: null });

    default:
      return null;
  }
}

// Build condition for item name
function buildNameCondition(
  operator: string,
  value?: string | number | boolean | string[] | null
): Prisma.ItemWhereInput | null {
  const strValue = String(value || '');

  switch (operator) {
    case 'equals':
      return { name: { equals: strValue, mode: 'insensitive' } };
    case 'notEquals':
      return { NOT: { name: { equals: strValue, mode: 'insensitive' } } };
    case 'contains':
      return { name: { contains: strValue, mode: 'insensitive' } };
    case 'notContains':
      return { NOT: { name: { contains: strValue, mode: 'insensitive' } } };
    case 'startsWith':
      return { name: { startsWith: strValue, mode: 'insensitive' } };
    case 'endsWith':
      return { name: { endsWith: strValue, mode: 'insensitive' } };
    case 'isEmpty':
      return { name: { equals: '' } };
    case 'isNotEmpty':
      return { NOT: { name: { equals: '' } } };
    default:
      return null;
  }
}

// Build text column condition
function buildTextCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null
): Prisma.ItemWhereInput | null {
  const strValue = String(value || '');

  const valueFilter = (textCondition: Prisma.StringNullableFilter): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        textValue: textCondition,
      },
    },
  });

  switch (operator) {
    case 'equals':
      return valueFilter({ equals: strValue, mode: 'insensitive' });
    case 'notEquals':
      return valueFilter({ not: strValue, mode: 'insensitive' });
    case 'contains':
      return valueFilter({ contains: strValue, mode: 'insensitive' });
    case 'notContains':
      return {
        NOT: {
          values: {
            some: {
              columnId,
              textValue: { contains: strValue, mode: 'insensitive' },
            },
          },
        },
      };
    case 'startsWith':
      return valueFilter({ startsWith: strValue, mode: 'insensitive' });
    case 'endsWith':
      return valueFilter({ endsWith: strValue, mode: 'insensitive' });
    case 'isEmpty':
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, textValue: null } } },
          { values: { some: { columnId, textValue: '' } } },
        ],
      };
    case 'isNotEmpty':
      return {
        values: {
          some: {
            columnId,
            textValue: { not: null },
            NOT: { textValue: '' },
          },
        },
      };
    default:
      return null;
  }
}

// Build number column condition
function buildNumberCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null,
  value2?: string | number | null
): Prisma.ItemWhereInput | null {
  const toNumber = (input: unknown): number | null => {
    if (input === null || input === undefined || input === '') return null;
    const num = typeof input === 'number' ? input : Number(input);
    return Number.isFinite(num) ? num : null;
  };

  const numValue = toNumber(value);
  const numValue2 = toNumber(value2);

  const valueFilter = (numCondition: Prisma.FloatNullableFilter): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        numValue: numCondition,
      },
    },
  });

  switch (operator) {
    case 'equals':
      if (numValue === null) return null;
      return valueFilter({ equals: numValue });
    case 'notEquals':
      if (numValue === null) return null;
      return valueFilter({ not: numValue });
    case 'gt':
      if (numValue === null) return null;
      return valueFilter({ gt: numValue });
    case 'gte':
      if (numValue === null) return null;
      return valueFilter({ gte: numValue });
    case 'lt':
      if (numValue === null) return null;
      return valueFilter({ lt: numValue });
    case 'lte':
      if (numValue === null) return null;
      return valueFilter({ lte: numValue });
    case 'between':
      if (numValue === null || numValue2 === null) return null;
      return valueFilter({ gte: Math.min(numValue, numValue2), lte: Math.max(numValue, numValue2) });
    case 'isEmpty':
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, numValue: null } } },
        ],
      };
    case 'isNotEmpty':
      return valueFilter({ not: null });
    default:
      return null;
  }
}

// Build date column condition
function buildDateCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null,
  value2?: string | number | null
): Prisma.ItemWhereInput | null {
  const now = new Date();
  // Use UTC dates to match how dates are stored (at UTC noon)
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0));
  const todayEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59));
  const today = todayStart;
  const tomorrow = new Date(todayEnd);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date(todayStart);
  yesterday.setDate(yesterday.getDate() - 1);

  const valueFilter = (dateCondition: Prisma.DateTimeNullableFilter): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        dateValue: dateCondition,
      },
    },
  });

  const valueFilterText = (textCondition: Prisma.StringNullableFilter): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        textValue: textCondition,
      },
    },
  });

  const valueFilterTextNotNull = (textCondition: Prisma.StringNullableFilter): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        AND: [
          { textValue: { not: null } },
          { textValue: textCondition },
        ],
      },
    },
  });

  const parseDate = (input: string | number | boolean | string[] | null | undefined): Date | null => {
    if (input === null || input === undefined || input === '') return null;
    const raw = String(input).trim();
    if (!raw) return null;
    const dmyMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmyMatch) {
      const day = Number(dmyMatch[1]);
      const month = Number(dmyMatch[2]);
      const year = Number(dmyMatch[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const ymdMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const isoPrefixMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})[T\s].*$/);
    if (isoPrefixMatch) {
      const year = Number(isoPrefixMatch[1]);
      const month = Number(isoPrefixMatch[2]);
      const day = Number(isoPrefixMatch[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  };

  const startOfUtcDay = (date: Date): Date =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

  const addUtcDays = (date: Date, days: number): Date =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));

  const isIsoDateString = (input: unknown): input is string =>
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input);

  switch (operator) {
    case 'equals': {
      const parsed = parseDate(value);
      if (!parsed) return null;
      const dayStart = startOfUtcDay(parsed);
      const nextDay = addUtcDays(parsed, 1);
      return {
        OR: [
          valueFilter({ gte: dayStart, lt: nextDay }),
          valueFilterText({ equals: String(value) }),
        ],
      };
    }

    case 'notEquals': {
      const parsed = parseDate(value);
      if (!parsed) return null;
      const dayStart = startOfUtcDay(parsed);
      const nextDay = addUtcDays(parsed, 1);
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, dateValue: null } } },
          valueFilter({ lt: dayStart }),
          valueFilter({ gte: nextDay }),
          valueFilterTextNotNull({ not: String(value) }),
        ],
      };
    }

    case 'before': {
      const parsed = parseDate(value);
      if (!parsed) return null;
      const dayStart = startOfUtcDay(parsed);
      const filters: Prisma.ItemWhereInput[] = [valueFilter({ lt: dayStart })];
      if (isIsoDateString(value)) {
        filters.push(valueFilterText({ lt: String(value) }));
      }
      return { OR: filters };
    }

    case 'after': {
      const parsed = parseDate(value);
      if (!parsed) return null;
      const nextDay = addUtcDays(parsed, 1);
      const filters: Prisma.ItemWhereInput[] = [valueFilter({ gte: nextDay })];
      if (isIsoDateString(value)) {
        filters.push(valueFilterText({ gt: String(value) }));
      }
      return { OR: filters };
    }

    case 'between': {
      const parsedStart = parseDate(value);
      const parsedEnd = parseDate(value2);
      if (!parsedStart || !parsedEnd) return null;
      const [rangeMin, rangeMax] =
        parsedStart.getTime() <= parsedEnd.getTime() ? [parsedStart, parsedEnd] : [parsedEnd, parsedStart];
      const rangeStart = startOfUtcDay(rangeMin);
      const rangeEndNextDay = addUtcDays(rangeMax, 1);
      const filters: Prisma.ItemWhereInput[] = [valueFilter({ gte: rangeStart, lt: rangeEndNextDay })];
      if (isIsoDateString(value) && isIsoDateString(value2)) {
        const textStart = value <= value2 ? value : value2;
        const textEnd = value <= value2 ? value2 : value;
        filters.push(valueFilterText({ gte: String(textStart), lte: String(textEnd) }));
      }
      return { OR: filters };
    }

    case 'today':
      return valueFilter({ gte: today, lt: tomorrow });

    case 'yesterday':
      return valueFilter({ gte: yesterday, lt: today });

    case 'thisWeek':
      const weekStart = new Date(today);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      return valueFilter({ gte: weekStart, lt: weekEnd });

    case 'thisMonth':
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      return valueFilter({ gte: monthStart, lt: monthEnd });

    case 'pastDue':
      return valueFilter({ lt: today });

    case 'isEmpty':
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, dateValue: null } } },
        ],
      };

    case 'isNotEmpty':
      return valueFilter({ not: null });

    default:
      return null;
  }
}

// Build status/dropdown column condition
// Uses textValue which stores denormalized status label for filtering
function buildStatusCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null
): Prisma.ItemWhereInput | null {
  const strValue = String(value || '');
  const arrayValue = Array.isArray(value) ? value : [strValue];

  switch (operator) {
    case 'is':
    case 'equals':
      // Handle array values as 'in' query
      if (Array.isArray(value) && value.length > 1) {
        return {
          values: {
            some: {
              columnId,
              textValue: { in: value.map(v => String(v)), mode: 'insensitive' },
            },
          },
        };
      }
      return {
        values: {
          some: {
            columnId,
            textValue: { equals: strValue, mode: 'insensitive' },
          },
        },
      };

    case 'isNot':
    case 'notEquals':
      return {
        NOT: {
          values: {
            some: {
              columnId,
              textValue: { equals: strValue, mode: 'insensitive' },
            },
          },
        },
      };

    case 'in':
      return {
        values: {
          some: {
            columnId,
            textValue: { in: arrayValue, mode: 'insensitive' },
          },
        },
      };

    case 'notIn':
      return {
        NOT: {
          values: {
            some: {
              columnId,
              textValue: { in: arrayValue, mode: 'insensitive' },
            },
          },
        },
      };

    case 'isEmpty':
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, textValue: null } } },
          { values: { some: { columnId, textValue: '' } } },
        ],
      };

    case 'isNotEmpty':
      return {
        values: {
          some: {
            columnId,
            textValue: { not: null },
            NOT: { textValue: '' },
          },
        },
      };

    default:
      return null;
  }
}

// Build array (people/tags) column condition
// Uses textValue which stores comma-separated values for simple filtering
function buildArrayCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null
): Prisma.ItemWhereInput | null {
  const rawValues = Array.isArray(value)
    ? value
    : value !== null && value !== undefined
      ? [value]
      : [];
  const terms = rawValues
    .map((val) => String(val).trim())
    .filter(Boolean);
  if (terms.length === 0 && operator !== 'isEmpty' && operator !== 'isNotEmpty') {
    return null;
  }
  const buildContains = (term: string): Prisma.ItemWhereInput => ({
    values: {
      some: {
        columnId,
        textValue: { contains: term, mode: 'insensitive' },
      },
    },
  });

  switch (operator) {
    case 'equals':
    case 'includes':
      // Check if textValue contains the search value
      return terms.length === 1
        ? buildContains(terms[0]!)
        : { OR: terms.map(buildContains) };

    case 'notEquals':
    case 'notIncludes':
      return terms.length === 1
        ? { NOT: buildContains(terms[0]!) }
        : { AND: terms.map((term) => ({ NOT: buildContains(term) })) };

    case 'includesMe':
      // This requires passing userId - handled at service level
      return null;

    case 'isEmpty':
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, textValue: null } } },
          { values: { some: { columnId, textValue: '' } } },
        ],
      };

    case 'isNotEmpty':
      return {
        values: {
          some: {
            columnId,
            textValue: { not: null },
            NOT: { textValue: '' },
          },
        },
      };

    default:
      return null;
  }
}

// Build checkbox column condition
// Uses numValue where 1 = checked, 0/null = unchecked
function buildCheckboxCondition(
  columnId: string,
  operator: string,
  value?: string | number | boolean | string[] | null
): Prisma.ItemWhereInput | null {
  const boolValue = value === true || value === 'true' || value === 1;

  if (operator === 'equals') {
    if (boolValue) {
      return {
        values: {
          some: {
            columnId,
            numValue: 1,
          },
        },
      };
    } else {
      return {
        OR: [
          { values: { none: { columnId } } },
          { values: { some: { columnId, numValue: 0 } } },
          { values: { some: { columnId, numValue: null } } },
        ],
      };
    }
  }

  return null;
}

// Build Prisma orderBy clause from sort descriptors
export function buildSortOrderBy(
  sorts?: SortDescriptor[]
): Prisma.ItemOrderByWithRelationInput[] {
  if (!sorts?.length) {
    // Default sort by position
    return [{ position: 'asc' }];
  }

  const orderBy: Prisma.ItemOrderByWithRelationInput[] = [];

  for (const sort of sorts) {
    if (sort.columnId === '__name__') {
      orderBy.push({ name: sort.direction });
    } else if (sort.columnId === '__createdAt__') {
      orderBy.push({ createdAt: sort.direction });
    } else if (sort.columnId === '__updatedAt__') {
      orderBy.push({ updatedAt: sort.direction });
    } else {
      // For column values, we need to use a subquery approach
      // Prisma doesn't support ordering by related fields directly in complex ways
      // We'll handle this with raw queries or post-processing for complex sorts
      // For now, add position as fallback
      orderBy.push({ position: sort.direction });
    }
  }

  // Always add position as final tiebreaker
  if (!orderBy.some(o => 'position' in o)) {
    orderBy.push({ position: 'asc' });
  }

  return orderBy;
}

// Calculate pagination
export function calculatePagination(page: number = 1, pageSize: number = 50) {
  const safePage = Math.max(1, page);
  const safePageSize = Math.min(Math.max(1, pageSize), 5000); // Max 5000 items per page

  return {
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
    page: safePage,
    pageSize: safePageSize,
  };
}
