import { prisma } from '../../config/database';
import { evaluateFormula } from './formula.engine';

/**
 * Compute formula column values for a set of items.
 * Called after fetching items to enrich them with computed values.
 */
export async function computeFormulaValues(
  boardId: string,
  items: Array<{
    id: string;
    values: Array<{ columnId: string; value: unknown }>;
    [key: string]: unknown;
  }>
) {
  // Get formula columns for this board
  const formulaColumns = await prisma.column.findMany({
    where: { boardId, type: 'FORMULA', deletedAt: null },
    select: { id: true, title: true, settings: true },
  });

  if (formulaColumns.length === 0) return items;

  // Get all columns for reference resolution
  const allColumns = await prisma.column.findMany({
    where: { boardId, deletedAt: null },
    select: { id: true, title: true, type: true },
  });

  // For each item, compute each formula column
  return items.map((item) => {
    const enrichedValues = [...item.values];

    for (const formulaCol of formulaColumns) {
      const settings = formulaCol.settings as Record<string, unknown>;
      const expression = (settings.formula || settings.expression || '') as string;

      if (!expression) continue;

      const { result, error } = evaluateFormula(expression, allColumns, item.values);

      // Add or update the formula value
      const existingIdx = enrichedValues.findIndex((v) => v.columnId === formulaCol.id);
      const formulaValue = {
        columnId: formulaCol.id,
        value: {
          result,
          formula: expression,
          error: error || null,
        },
      };

      if (existingIdx >= 0) {
        enrichedValues[existingIdx] = formulaValue;
      } else {
        enrichedValues.push(formulaValue);
      }
    }

    return { ...item, values: enrichedValues };
  });
}
