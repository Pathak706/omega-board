/**
 * Monday.com Data Transformers
 * Functions to transform Monday.com data into our schema format
 */

import {
  MondayBoard,
  MondayColumn,
  MondayGroup,
  MondayItem,
  MondayColumnValue,
  MondayUpdate,
  MondayAsset,
  ImportContext,
  ColumnType,
  MONDAY_COLUMN_TYPE_MAP,
  MONDAY_GROUP_COLORS,
} from './types';

// ============================================================================
// COLUMN TYPE MAPPING
// ============================================================================

export function mapColumnType(mondayType: string): ColumnType {
  const mapped = MONDAY_COLUMN_TYPE_MAP[mondayType.toLowerCase()];
  if (mapped) return mapped;
  
  // Fallback to TEXT for unknown types
  return 'TEXT';
}

// ============================================================================
// COLOR MAPPING
// ============================================================================

export function normalizeColor(color: string | undefined): string {
  if (!color) return '#6366f1'; // Default indigo
  
  // Already hex format
  if (color.startsWith('#')) {
    return color.length === 7 ? color : '#6366f1';
  }
  
  // Monday.com color name
  const hex = MONDAY_GROUP_COLORS[color.toLowerCase()];
  return hex || '#6366f1';
}

// ============================================================================
// BOARD TRANSFORMATION
// ============================================================================

export interface TransformedBoard {
  name: string;
  description: string | null;
  color: string;
  mondayId: string;
  workspaceId: string;
  creatorId: string;
}

export function transformBoard(
  mondayBoard: MondayBoard,
  workspaceId: string,
  creatorId: string
): TransformedBoard {
  return {
    name: mondayBoard.name,
    description: mondayBoard.description || null,
    color: normalizeColor(mondayBoard.board_color),
    mondayId: mondayBoard.id,
    workspaceId,
    creatorId,
  };
}

// ============================================================================
// GROUP TRANSFORMATION
// ============================================================================

export interface TransformedGroup {
  name: string;
  color: string;
  position: number;
  mondayId: string;
  boardId: string;
}

export function transformGroup(
  mondayGroup: MondayGroup,
  boardId: string,
  position: number
): TransformedGroup {
  return {
    name: mondayGroup.title,
    color: normalizeColor(mondayGroup.color),
    position,
    mondayId: mondayGroup.id,
    boardId,
  };
}

// ============================================================================
// COLUMN TRANSFORMATION
// ============================================================================

export interface TransformedColumn {
  title: string;
  type: ColumnType;
  position: number;
  width: number;
  settings: Record<string, unknown>;
  mondayId: string;
  boardId: string;
}

export function transformColumn(
  mondayColumn: MondayColumn,
  boardId: string,
  position: number
): TransformedColumn {
  const settings = parseColumnSettings(mondayColumn);
  
  return {
    title: mondayColumn.title,
    type: mapColumnType(mondayColumn.type),
    position,
    width: mondayColumn.width || 150,
    settings,
    mondayId: mondayColumn.id,
    boardId,
  };
}

function parseColumnSettings(column: MondayColumn): Record<string, unknown> {
  const settings: Record<string, unknown> = {
    originalMondayType: column.type,
  };
  
  if (!column.settings_str) return settings;
  
  try {
    const parsed = JSON.parse(column.settings_str);
    
    // Extract labels for status/dropdown columns
    if (parsed.labels) {
      if (Array.isArray(parsed.labels)) {
        // Dropdown format: [{id: 1, name: "Option 1"}, ...]
        settings.labels = parsed.labels.reduce((acc: Record<string, { label: string; color?: string }>, item: { id: number | string; name: string; color?: string }) => {
          acc[String(item.id)] = { label: item.name, color: item.color };
          return acc;
        }, {});
      } else {
        // Status format: {0: "Label 1", 1: "Label 2", ...} or {0: {label: "...", color: "..."}}
        settings.labels = Object.entries(parsed.labels).reduce((acc: Record<string, { label: string; color?: string }>, [key, value]) => {
          if (typeof value === 'string') {
            acc[key] = { label: value };
          } else if (typeof value === 'object' && value !== null) {
            acc[key] = value as { label: string; color?: string };
          }
          return acc;
        }, {});
      }
    }
    
    // Extract colors for status columns
    if (parsed.labels_colors) {
      const labelsWithColors = settings.labels as Record<string, { label: string; color?: string }> || {};
      Object.entries(parsed.labels_colors).forEach(([key, colorInfo]) => {
        if (labelsWithColors[key] && typeof colorInfo === 'object' && colorInfo !== null) {
          labelsWithColors[key].color = (colorInfo as { color: string }).color;
        }
      });
      settings.labels = labelsWithColors;
    }
    
    // Store original settings for reference
    settings.originalSettings = parsed;
    
  } catch {
    // Invalid JSON, ignore
  }
  
  return settings;
}

// ============================================================================
// ITEM TRANSFORMATION
// ============================================================================

export interface TransformedItem {
  name: string;
  position: number;
  mondayId: string;
  boardId: string;
  groupId: string;
  creatorId: string;
  parentId: string | null;
}

export function transformItem(
  mondayItem: MondayItem,
  ctx: ImportContext,
  position: number,
  parentId: string | null = null
): TransformedItem | null {
  // Resolve group ID
  const groupMondayId = mondayItem.group?.id;
  const groupId = groupMondayId ? ctx.groupMap.get(groupMondayId) : undefined;
  
  if (!groupId) {
    ctx.warnings.push({
      type: 'missing_group',
      message: `Item "${mondayItem.name}" references unknown group "${groupMondayId}"`,
      mondayId: mondayItem.id,
      suggestion: 'Item will be placed in first available group',
    });
    // Use first group as fallback
    const firstGroupId = ctx.groupMap.values().next().value;
    if (!firstGroupId) return null;
  }
  
  return {
    name: mondayItem.name,
    position,
    mondayId: mondayItem.id,
    boardId: ctx.boardId!,
    groupId: groupId || ctx.groupMap.values().next().value!,
    creatorId: ctx.config.creatorId,
    parentId,
  };
}

// ============================================================================
// ITEM VALUE TRANSFORMATION
// ============================================================================

export interface TransformedValue {
  columnId: string;
  value: Record<string, unknown>;
  textValue: string | null;
  numValue: number | null;
  dateValue: Date | null;
}

export function transformColumnValue(
  mondayValue: MondayColumnValue,
  ctx: ImportContext
): TransformedValue | null {
  const columnId = ctx.columnMap.get(mondayValue.id);
  if (!columnId) {
    ctx.warnings.push({
      type: 'missing_column',
      message: `Value references unknown column "${mondayValue.id}"`,
      suggestion: 'Value will be skipped',
    });
    return null;
  }
  
  const columnType = ctx.columnTypes.get(mondayValue.id) || 'TEXT';
  const columnSettings = ctx.columnSettings.get(mondayValue.id) || {};
  
  return parseValue(mondayValue, columnType, columnSettings, ctx);
}

function parseValue(
  mondayValue: MondayColumnValue,
  columnType: string,
  columnSettings: Record<string, unknown>,
  ctx: ImportContext
): TransformedValue & { columnId: string } {
  const columnId = ctx.columnMap.get(mondayValue.id)!;
  let parsedValue: unknown = null;
  
  // Try to parse the value JSON
  if (mondayValue.value) {
    try {
      parsedValue = JSON.parse(mondayValue.value);
    } catch {
      parsedValue = mondayValue.value;
    }
  }
  
  const result: TransformedValue & { columnId: string } = {
    columnId,
    value: {},
    textValue: mondayValue.text || null,
    numValue: null,
    dateValue: null,
  };
  
  switch (columnType) {
    case 'TEXT':
    case 'LONG_TEXT':
      result.value = { text: mondayValue.text || '' };
      result.textValue = mondayValue.text || null;
      break;
      
    case 'NUMBER':
      const num = parseNumber(mondayValue.text || mondayValue.value);
      result.value = { number: num };
      result.textValue = num !== null ? String(num) : null;
      result.numValue = num;
      break;
      
    case 'STATUS':
      result.value = parseStatusValue(parsedValue, mondayValue.text, columnSettings);
      result.textValue = mondayValue.text || null;
      break;
      
    case 'DATE':
      const date = parseDateValue(parsedValue, mondayValue.text);
      result.value = date ? { date: formatDate(date) } : {};
      result.textValue = date ? formatDate(date) : null;
      result.dateValue = date;
      break;
      
    case 'TIMELINE':
      const timeline = parseTimelineValue(parsedValue, mondayValue.text);
      result.value = timeline;
      result.textValue = timeline.startDate && timeline.endDate 
        ? `${timeline.startDate} - ${timeline.endDate}` 
        : null;
      result.dateValue = timeline.startDate ? new Date(timeline.startDate) : null;
      break;
      
    case 'PEOPLE':
      const people = parsePeopleValue(parsedValue, mondayValue.text, ctx);
      result.value = people;
      result.textValue = people.names?.join(', ') || null;
      break;
      
    case 'CHECKBOX':
      const checked = parseCheckboxValue(parsedValue, mondayValue.text);
      result.value = { checked };
      result.textValue = checked ? 'Yes' : 'No';
      result.numValue = checked ? 1 : 0;
      break;
      
    case 'URL':
      result.value = parseUrlValue(parsedValue, mondayValue.text);
      result.textValue = (result.value as { url?: string }).url || null;
      break;
      
    case 'EMAIL':
      result.value = parseEmailValue(parsedValue, mondayValue.text);
      result.textValue = (result.value as { email?: string }).email || null;
      break;
      
    case 'PHONE':
      result.value = parsePhoneValue(parsedValue, mondayValue.text);
      result.textValue = (result.value as { phone?: string }).phone || null;
      break;
      
    case 'RATING':
      const rating = parseNumber(mondayValue.text || String((parsedValue as { rating?: number })?.rating));
      result.value = { rating: rating || 0 };
      result.textValue = rating !== null ? String(rating) : null;
      result.numValue = rating;
      break;
      
    case 'DROPDOWN':
    case 'TAGS':
      result.value = parseDropdownValue(parsedValue, mondayValue.text, columnSettings);
      result.textValue = mondayValue.text || null;
      break;
      
    default:
      // Fallback: store as text
      result.value = { text: mondayValue.text || '' };
      result.textValue = mondayValue.text || null;
  }
  
  return result;
}

// ============================================================================
// VALUE PARSERS
// ============================================================================

function parseNumber(value: string | undefined | null): number | null {
  if (!value) return null;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function parseStatusValue(
  parsed: unknown,
  text: string | undefined,
  settings: Record<string, unknown>
): Record<string, unknown> {
  const labels = settings.labels as Record<string, { label: string; color?: string }> | undefined;
  
  // Try to get index from parsed value
  const index = (parsed as { index?: number })?.index;
  
  if (index !== undefined && labels) {
    const labelInfo = labels[String(index)];
    if (labelInfo) {
      return {
        statusId: String(index),
        label: labelInfo.label,
        color: labelInfo.color || '#c4c4c4',
      };
    }
  }
  
  // Fallback: match by label text
  if (text && labels) {
    for (const [id, info] of Object.entries(labels)) {
      if (info.label.toLowerCase() === text.toLowerCase()) {
        return {
          statusId: id,
          label: info.label,
          color: info.color || '#c4c4c4',
        };
      }
    }
  }
  
  // Last resort: store text as-is
  return { label: text || '', statusId: null };
}

function parseDateValue(parsed: unknown, text: string | undefined): Date | null {
  // Try parsed JSON first
  const dateStr = (parsed as { date?: string })?.date;
  if (dateStr) {
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) return date;
  }
  
  // Try text
  if (text) {
    const date = new Date(text);
    if (!isNaN(date.getTime())) return date;
  }
  
  return null;
}

function parseTimelineValue(parsed: unknown, text: string | undefined): { startDate?: string; endDate?: string } {
  const timeline = parsed as { from?: string; to?: string } | null;
  
  if (timeline?.from && timeline?.to) {
    return {
      startDate: formatDate(new Date(timeline.from)),
      endDate: formatDate(new Date(timeline.to)),
    };
  }
  
  // Try parsing from text (format: "2024-01-01 - 2024-01-15")
  if (text) {
    const match = text.match(/(.+?)\s*[-–—]\s*(.+)/);
    if (match && match[1] && match[2]) {
      const start = new Date(match[1].trim());
      const end = new Date(match[2].trim());
      if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
        return {
          startDate: formatDate(start),
          endDate: formatDate(end),
        };
      }
    }
  }
  
  return {};
}

function parsePeopleValue(
  parsed: unknown,
  text: string | undefined,
  ctx: ImportContext
): { userIds?: string[]; names?: string[] } {
  const people = parsed as { personsAndTeams?: Array<{ id: number; kind: string }> } | null;
  
  const userIds: string[] = [];
  const names: string[] = [];
  
  if (people?.personsAndTeams) {
    for (const person of people.personsAndTeams) {
      if (person.kind === 'person') {
        // Try to map Monday user ID to actual user info
        const mondayUserInfo = ctx.mondayUserIdMap.get(person.id);
        if (mondayUserInfo) {
          // Use actual name from Monday.com
          names.push(mondayUserInfo.name);
          // Also try to resolve to app user by email
          const appUserId = ctx.userMap.get(mondayUserInfo.email.toLowerCase());
          if (appUserId) {
            userIds.push(appUserId);
          }
        }
        // Skip unknown users entirely - don't add "User <number>" placeholder
      }
    }
  }
  
  // Parse from text (comma-separated names/emails) - only if no personsAndTeams data
  if (text && names.length === 0) {
    const parts = text.split(',').map(p => p.trim()).filter(Boolean);
    for (const part of parts) {
      // Skip placeholder names like "User 12345"
      if (/^User \d+$/.test(part)) {
        continue;
      }
      // Check if it's an email we can resolve
      const userId = ctx.userMap.get(part.toLowerCase());
      if (userId) {
        userIds.push(userId);
      }
      names.push(part);
    }
  }
  
  return { userIds: userIds.length > 0 ? userIds : undefined, names: names.length > 0 ? names : undefined };
}

function parseCheckboxValue(parsed: unknown, text: string | undefined): boolean {
  const checkbox = parsed as { checked?: string | boolean } | null;
  
  if (checkbox?.checked !== undefined) {
    return checkbox.checked === true || checkbox.checked === 'true';
  }
  
  if (text) {
    return ['true', 'yes', '1', 'v', '✓', '✔'].includes(text.toLowerCase());
  }
  
  return false;
}

function parseUrlValue(parsed: unknown, text: string | undefined): { url?: string; text?: string } {
  const link = parsed as { url?: string; text?: string } | null;
  
  if (link?.url) {
    return { url: link.url, text: link.text || link.url };
  }
  
  if (text && (text.startsWith('http://') || text.startsWith('https://'))) {
    return { url: text, text };
  }
  
  return {};
}

function parseEmailValue(parsed: unknown, text: string | undefined): { email?: string; text?: string } {
  const email = parsed as { email?: string; text?: string } | null;
  
  if (email?.email) {
    return { email: email.email, text: email.text };
  }
  
  if (text && text.includes('@')) {
    return { email: text, text };
  }
  
  return {};
}

function parsePhoneValue(parsed: unknown, text: string | undefined): { phone?: string; country?: string } {
  const phone = parsed as { phone?: string; countryShortName?: string } | null;
  
  if (phone?.phone) {
    return { phone: phone.phone, country: phone.countryShortName };
  }
  
  if (text) {
    return { phone: text };
  }
  
  return {};
}

function parseDropdownValue(
  parsed: unknown,
  text: string | undefined,
  settings: Record<string, unknown>
): { selectedIds?: string[]; labels?: string[] } {
  const dropdown = parsed as { ids?: number[] } | null;
  const labels = settings.labels as Record<string, { label: string }> | undefined;
  
  if (dropdown?.ids && labels) {
    const selectedIds = dropdown.ids.map(id => String(id));
    const labelTexts = selectedIds.map(id => labels[id]?.label).filter((l): l is string => Boolean(l));
    return { selectedIds, labels: labelTexts };
  }
  
  // Parse from text
  if (text) {
    const parts = text.split(',').map(p => p.trim()).filter(Boolean);
    return { labels: parts };
  }
  
  return {};
}

function formatDate(date: Date): string {
  const isoString = date.toISOString();
  return isoString.split('T')[0] || isoString;
}

// ============================================================================
// COMMENT TRANSFORMATION
// ============================================================================

export interface TransformedComment {
  content: string;
  mondayId: string;
  itemId: string;
  authorId: string;
  createdAt: Date;
  mentions: string[];
  originalAuthorName: string | null;
  originalAuthorEmail: string | null;
}

export function transformComment(
  mondayUpdate: MondayUpdate,
  itemId: string,
  ctx: ImportContext
): TransformedComment {
  // Try to resolve author - first by email, then by Monday user ID
  let authorId = ctx.config.creatorId;
  let originalAuthorName: string | null = null;
  let originalAuthorEmail: string | null = null;
  
  if (mondayUpdate.creator) {
    originalAuthorName = mondayUpdate.creator.name || null;
    originalAuthorEmail = mondayUpdate.creator.email || null;
    
    // Try to resolve by email first
    if (mondayUpdate.creator.email) {
      const resolved = ctx.userMap.get(mondayUpdate.creator.email.toLowerCase());
      if (resolved) authorId = resolved;
    }
    
    // If not resolved by email, try by Monday user ID
    if (authorId === ctx.config.creatorId && mondayUpdate.creator.id) {
      const mondayUserInfo = ctx.mondayUserIdMap.get(mondayUpdate.creator.id);
      if (mondayUserInfo) {
        // Try to resolve the email from Monday user info
        const resolved = ctx.userMap.get(mondayUserInfo.email.toLowerCase());
        if (resolved) {
          authorId = resolved;
        }
        // Update original author info if not already set
        if (!originalAuthorName) originalAuthorName = mondayUserInfo.name;
        if (!originalAuthorEmail) originalAuthorEmail = mondayUserInfo.email;
      }
    }
  }
  
  // Extract mentions from body (format: @[User Name](user_id))
  const mentions: string[] = [];
  const mentionRegex = /@\[([^\]]+)\]\((\d+)\)/g;
  let match;
  while ((match = mentionRegex.exec(mondayUpdate.body)) !== null) {
    // match[1] is the user name, match[2] is the user ID
    const userName = match[1];
    if (userName) {
      mentions.push(userName);
    }
  }
  
  return {
    content: cleanHtmlContent(mondayUpdate.body),
    mondayId: mondayUpdate.id,
    itemId,
    authorId,
    createdAt: new Date(mondayUpdate.created_at),
    mentions,
    originalAuthorName,
    originalAuthorEmail,
  };
}

function cleanHtmlContent(html: string): string {
  // Basic HTML tag removal - in production, use a proper HTML parser
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

// ============================================================================
// ATTACHMENT TRANSFORMATION
// ============================================================================

export interface TransformedAttachment {
  fileName: string;
  url: string;
  fileSize: number;
  mimeType: string;
  mondayId: string;
  itemId: string;
  uploaderId: string;
}

export function transformAttachment(
  mondayAsset: MondayAsset,
  itemId: string,
  ctx: ImportContext
): TransformedAttachment {
  // Try to resolve uploader - first by email, then by Monday user ID
  let uploaderId = ctx.config.creatorId;
  if (mondayAsset.uploaded_by) {
    // Try to resolve by email first
    if (mondayAsset.uploaded_by.email) {
      const resolved = ctx.userMap.get(mondayAsset.uploaded_by.email.toLowerCase());
      if (resolved) uploaderId = resolved;
    }
    
    // If not resolved by email, try by Monday user ID
    if (uploaderId === ctx.config.creatorId && mondayAsset.uploaded_by.id) {
      const mondayUserInfo = ctx.mondayUserIdMap.get(mondayAsset.uploaded_by.id);
      if (mondayUserInfo) {
        const resolved = ctx.userMap.get(mondayUserInfo.email.toLowerCase());
        if (resolved) uploaderId = resolved;
      }
    }
  }
  
  // Derive MIME type from extension
  const mimeType = getMimeType(mondayAsset.file_extension || mondayAsset.name);
  
  return {
    fileName: mondayAsset.name,
    url: mondayAsset.url,
    fileSize: mondayAsset.file_size || 0,
    mimeType,
    mondayId: mondayAsset.id,
    itemId,
    uploaderId,
  };
}

function getMimeType(fileNameOrExt: string): string {
  const ext = fileNameOrExt.includes('.') 
    ? (fileNameOrExt.split('.').pop()?.toLowerCase() || '')
    : fileNameOrExt.toLowerCase();
  
  const mimeTypes: Record<string, string> = {
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'svg': 'image/svg+xml',
    'mp4': 'video/mp4',
    'mp3': 'audio/mpeg',
    'zip': 'application/zip',
    'txt': 'text/plain',
    'csv': 'text/csv',
    'json': 'application/json',
  };
  
  return mimeTypes[ext] || 'application/octet-stream';
}
