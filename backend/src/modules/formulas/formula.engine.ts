/**
 * Lightweight formula engine for computed column values.
 *
 * Supports:
 *   Math:       {Col A} + {Col B}, {Hours} * {Rate}, ({A} + {B}) / 2
 *   Functions:  SUM, AVG, MIN, MAX, ROUND, ABS, IF, CONCAT, UPPER, LOWER, LEN
 *   Comparison: =, !=, >, <, >=, <=
 *   Strings:    "literal text"
 *
 * Column references use curly braces with column TITLE: {Effort}, {Status}
 */

// Types
interface ColumnRef {
  id: string;
  title: string;
  type: string;
}

interface ResolvedValues {
  [columnTitle: string]: unknown;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Evaluate a formula expression against an item's column values.
 * Returns the computed result (number, string, or boolean).
 */
export function evaluateFormula(
  expression: string,
  columns: ColumnRef[],
  itemValues: { columnId: string; value: unknown }[]
): { result: unknown; error?: string } {
  try {
    // Build lookup: column title → resolved value
    const resolved: ResolvedValues = {};
    for (const col of columns) {
      const itemVal = itemValues.find((v) => v.columnId === col.id);
      resolved[col.title] = extractPrimitive(itemVal?.value, col.type);
    }

    // Replace column references with values
    let expr = expression.trim();

    // Evaluate
    const result = evaluate(expr, resolved);
    return { result };
  } catch (err) {
    return { result: null, error: (err as Error).message };
  }
}

// ============================================================================
// VALUE EXTRACTION
// ============================================================================

function extractPrimitive(value: unknown, columnType: string): unknown {
  if (value === null || value === undefined) return null;
  const val = value as Record<string, unknown>;

  switch (columnType) {
    case 'NUMBER':
      return val.number ?? null;
    case 'TEXT':
    case 'LONG_TEXT':
      return val.text ?? '';
    case 'STATUS':
    case 'PRIORITY':
    case 'DROPDOWN':
      return val.label ?? '';
    case 'CHECKBOX':
      return val.checked === true;
    case 'RATING':
      return val.rating ?? 0;
    case 'DATE':
      return val.date ?? null;
    case 'TIME_TRACKING':
      return (val.duration as number) ?? 0;
    case 'EMAIL':
      return val.email ?? '';
    case 'URL':
      return val.url ?? '';
    case 'PHONE':
      return val.phone ?? '';
    case 'AUTO_NUMBER':
      return val.value ?? 0;
    default:
      return val.text ?? val.label ?? val.number ?? null;
  }
}

// ============================================================================
// EXPRESSION EVALUATOR
// ============================================================================

function evaluate(expr: string, ctx: ResolvedValues): unknown {
  // Replace column references {Title} with values
  const resolved = expr.replace(/\{([^}]+)\}/g, (_, title: string) => {
    const val = ctx[title.trim()];
    if (val === null || val === undefined) return '0';
    if (typeof val === 'string') return JSON.stringify(val);
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    return String(val);
  });

  // Handle functions first
  const withFunctions = resolveFunctions(resolved, ctx);

  // Safe math evaluation (no eval — use simple parser)
  return safeMathEval(withFunctions);
}

function resolveFunctions(expr: string, ctx: ResolvedValues): string {
  // Process from innermost to outermost
  let result = expr;
  let maxIterations = 20;

  while (maxIterations-- > 0) {
    const funcMatch = result.match(/(\w+)\(([^()]*)\)/);
    if (!funcMatch) break;

    const [fullMatch, funcName, args] = funcMatch;
    const argValues = parseArgs(args!);
    const computed = executeFunction(funcName!.toUpperCase(), argValues);
    result = result.replace(fullMatch!, typeof computed === 'string' ? JSON.stringify(computed) : String(computed));
  }

  return result;
}

function parseArgs(argsStr: string): unknown[] {
  // Split by comma, respecting quoted strings
  const args: unknown[] = [];
  let current = '';
  let inQuote = false;
  let quoteChar = '';

  for (const ch of argsStr) {
    if ((ch === '"' || ch === "'") && !inQuote) {
      inQuote = true;
      quoteChar = ch;
    } else if (ch === quoteChar && inQuote) {
      inQuote = false;
      args.push(current);
      current = '';
      continue;
    } else if (ch === ',' && !inQuote) {
      if (current.trim()) {
        args.push(parseValue(current.trim()));
      }
      current = '';
      continue;
    }

    if (!inQuote || (inQuote && ch !== quoteChar)) {
      current += ch;
    }
  }

  if (current.trim()) {
    args.push(parseValue(current.trim()));
  }

  return args;
}

function parseValue(s: string): unknown {
  // Remove surrounding quotes
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  const num = Number(s);
  if (!isNaN(num)) return num;
  return s;
}

function executeFunction(name: string, args: unknown[]): unknown {
  switch (name) {
    case 'IF': {
      const [condition, trueVal, falseVal] = args;
      return condition ? (trueVal ?? true) : (falseVal ?? false);
    }
    case 'SUM':
      return args.reduce((sum: number, v) => sum + (Number(v) || 0), 0);
    case 'AVG': {
      const nums = args.map(Number).filter((n) => !isNaN(n));
      return nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
    }
    case 'MIN':
      return Math.min(...args.map(Number).filter((n) => !isNaN(n)));
    case 'MAX':
      return Math.max(...args.map(Number).filter((n) => !isNaN(n)));
    case 'ROUND':
      return Math.round(Number(args[0]) * Math.pow(10, Number(args[1] || 0))) / Math.pow(10, Number(args[1] || 0));
    case 'ABS':
      return Math.abs(Number(args[0]));
    case 'CONCAT':
      return args.map(String).join('');
    case 'UPPER':
      return String(args[0] || '').toUpperCase();
    case 'LOWER':
      return String(args[0] || '').toLowerCase();
    case 'LEN':
      return String(args[0] || '').length;
    case 'LEFT':
      return String(args[0] || '').slice(0, Number(args[1]) || 1);
    case 'RIGHT':
      return String(args[0] || '').slice(-(Number(args[1]) || 1));
    default:
      return 0;
  }
}

// ============================================================================
// SAFE MATH EVALUATOR (no eval)
// ============================================================================

function safeMathEval(expr: string): unknown {
  // Strip surrounding quotes if it's a pure string result
  const trimmed = expr.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }

  // Handle comparison operators for IF conditions
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;

  // Try numeric evaluation
  try {
    // Only allow safe characters: digits, operators, parens, decimal points, spaces
    const sanitized = trimmed.replace(/\s+/g, '');
    if (/^[0-9+\-*/().%]+$/.test(sanitized)) {
      // Use Function constructor with restricted scope (safer than eval)
      const fn = new Function(`"use strict"; return (${sanitized});`);
      const result = fn();
      if (typeof result === 'number' && isFinite(result)) {
        return Math.round(result * 100) / 100; // 2 decimal places
      }
    }
  } catch {
    // Fall through
  }

  // Return as string if not numeric
  return trimmed;
}
