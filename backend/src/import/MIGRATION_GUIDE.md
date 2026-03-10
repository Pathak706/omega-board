# Monday.com Data Migration Guide

## Overview

This document describes how to import Monday.com board data into our PostgreSQL + Prisma backend.

---

## 1. Monday.com Export Structures

### 1.1 CSV/Excel Export Structure

When exporting a board from Monday.com as CSV/Excel, the structure is:

```
Name,Group,Status,Person,Date,Text Column,Number Column,Timeline,Subitems,...
"Task 1","To Do","Working on it","john@example.com","2024-01-15","Description here",42,"2024-01-01 - 2024-01-15","3 subitems"
"Task 2","Done","Done","jane@example.com, bob@example.com","2024-01-20","Another task",100,"",""
```

**Key characteristics:**
- First row = column headers (column titles from Monday.com)
- `Name` column = item name (always first)
- `Group` column = group/section name
- `Subitems` column = count or nested data (limited in CSV)
- People columns = comma-separated emails or names
- Status columns = label text (e.g., "Working on it", "Done")
- Date columns = various formats (YYYY-MM-DD, MM/DD/YYYY, etc.)
- Timeline columns = "start_date - end_date" format
- Multi-select/Tags = comma-separated values

### 1.2 Monday.com API JSON Structure

```json
{
  "data": {
    "boards": [{
      "id": "1234567890",
      "name": "Project Board",
      "description": "Board description",
      "columns": [
        { "id": "name", "title": "Name", "type": "name" },
        { "id": "status", "title": "Status", "type": "status", "settings_str": "{\"labels\":{\"0\":\"Working on it\",\"1\":\"Done\",\"2\":\"Stuck\"}}" },
        { "id": "person", "title": "Owner", "type": "people" },
        { "id": "date4", "title": "Due Date", "type": "date" },
        { "id": "text", "title": "Notes", "type": "text" },
        { "id": "numbers", "title": "Budget", "type": "numbers" },
        { "id": "timeline", "title": "Timeline", "type": "timeline" },
        { "id": "dropdown", "title": "Priority", "type": "dropdown", "settings_str": "{\"labels\":[{\"id\":1,\"name\":\"High\"},{\"id\":2,\"name\":\"Medium\"}]}" }
      ],
      "groups": [
        { "id": "topics", "title": "To Do", "color": "#579bfc" },
        { "id": "group_title", "title": "In Progress", "color": "#a25ddc" },
        { "id": "new_group", "title": "Done", "color": "#00c875" }
      ],
      "items_page": {
        "items": [
          {
            "id": "item_123",
            "name": "Task 1",
            "group": { "id": "topics", "title": "To Do" },
            "column_values": [
              { "id": "status", "text": "Working on it", "value": "{\"index\":0}" },
              { "id": "person", "text": "John Doe", "value": "{\"personsAndTeams\":[{\"id\":12345,\"kind\":\"person\"}]}" },
              { "id": "date4", "text": "2024-01-15", "value": "{\"date\":\"2024-01-15\"}" },
              { "id": "numbers", "text": "5000", "value": "5000" }
            ],
            "subitems": [
              { "id": "subitem_1", "name": "Subtask 1", "column_values": [...] }
            ],
            "updates": [
              { "id": "update_1", "body": "Comment text", "creator": { "id": 123, "email": "john@example.com" }, "created_at": "2024-01-10T10:00:00Z" }
            ]
          }
        ]
      }
    }]
  }
}
```

---

## 2. Concept Mapping: Monday.com → Our Models

| Monday.com Concept | Our Model | Notes |
|--------------------|-----------|-------|
| Board | `Board` | Direct mapping |
| Board Groups/Sections | `ItemGroup` | Separate entity with color, position |
| Columns | `Column` | Store type + settings as JSON |
| Items (rows) | `Item` | Linked to board and group |
| Column Values | `ItemValue` | EAV pattern with JSON value |
| Subitems | `Item` (with `parentId`) | Self-referential relation |
| Updates/Comments | `Comment` | Linked to item |
| Files/Assets | `Attachment` | Linked to item |
| People/Users | `User` | Match by email or create placeholder |
| Workspace | `Workspace` | Container for boards |

---

## 3. Detailed Field Mapping Table

### 3.1 Board Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `board.id` | `Board` | `mondayId` (new) | Store as external ID for dedup |
| `board.name` | `Board` | `name` | Direct copy |
| `board.description` | `Board` | `description` | Direct copy, nullable |
| `board.board_color` | `Board` | `color` | Convert to hex `#RRGGBB` |
| (workspace context) | `Board` | `workspaceId` | From import config |
| (import user) | `Board` | `creatorId` | Current user or system user |

### 3.2 Group Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `group.id` | `ItemGroup` | `mondayId` (new) | Store for reference |
| `group.title` | `ItemGroup` | `name` | Direct copy |
| `group.color` | `ItemGroup` | `color` | Monday uses color names → convert to hex |
| `group.position` | `ItemGroup` | `position` | Derive from array index |
| (board context) | `ItemGroup` | `boardId` | From parent board |

**Monday.com Group Colors → Hex Mapping:**
```typescript
const MONDAY_COLORS: Record<string, string> = {
  '#579bfc': '#579bfc', // bright-blue
  '#a25ddc': '#a25ddc', // purple
  '#00c875': '#00c875', // green
  '#e2445c': '#e2445c', // red
  '#fdab3d': '#fdab3d', // orange
  '#ffcb00': '#ffcb00', // yellow
  '#cab641': '#cab641', // dark-yellow
  '#9cd326': '#9cd326', // lime-green
  '#037f4c': '#037f4c', // dark-green
  '#0086c0': '#0086c0', // blue
  '#66ccff': '#66ccff', // light-blue
  '#bb3354': '#bb3354', // dark-red
  '#ff158a': '#ff158a', // pink
  '#ff5ac4': '#ff5ac4', // light-pink
  '#784bd1': '#784bd1', // dark-purple
  '#7f5347': '#7f5347', // brown
  '#c4c4c4': '#c4c4c4', // gray
  '#333333': '#333333', // dark-gray
};
```

### 3.3 Column Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `column.id` | `Column` | `mondayId` (new) | Store for value lookup |
| `column.title` | `Column` | `title` | Direct copy |
| `column.type` | `Column` | `type` | Map to our ColumnType enum |
| `column.width` | `Column` | `width` | Default to 150 if not present |
| `column.settings_str` | `Column` | `settings` | Parse JSON, store labels/options |
| (array index) | `Column` | `position` | Derive from order |
| (board context) | `Column` | `boardId` | From parent board |

**Monday.com Column Types → Our Types:**
```typescript
const COLUMN_TYPE_MAP: Record<string, ColumnType> = {
  'name': 'TEXT',           // Special: item name, not stored as column
  'text': 'TEXT',
  'long_text': 'LONG_TEXT',
  'numbers': 'NUMBER',
  'status': 'STATUS',
  'date': 'DATE',
  'timeline': 'TIMELINE',
  'people': 'PEOPLE',
  'checkbox': 'CHECKBOX',
  'link': 'URL',
  'email': 'EMAIL',
  'phone': 'PHONE',
  'rating': 'RATING',
  'dropdown': 'DROPDOWN',
  'tags': 'TAGS',
  'dependency': 'DEPENDENCY',
  'file': 'FILES',
  'formula': 'FORMULA',
  'mirror': 'MIRROR',
  'color': 'STATUS',        // Treat as status
  'country': 'DROPDOWN',    // Treat as dropdown
  'world_clock': 'TEXT',    // Store as text
  'week': 'DATE',           // Treat as date
  'hour': 'TEXT',           // Store as text
  'location': 'TEXT',       // Store as JSON text
  'vote': 'NUMBER',         // Store vote count
  'auto_number': 'NUMBER',  // Read-only, store as number
  'creation_log': 'DATE',   // Store as date
  'last_updated': 'DATE',   // Store as date
  'item_id': 'TEXT',        // Store as text
  // Unknown types → 'TEXT' as fallback
};
```

### 3.4 Item Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `item.id` | `Item` | `mondayId` (new) | Store for dedup/reference |
| `item.name` | `Item` | `name` | Direct copy |
| `item.group.id` | `Item` | `groupId` | Lookup by mondayId → our groupId |
| (array index in group) | `Item` | `position` | Derive from order |
| `item.creator.id` | `Item` | `creatorId` | Match user or use importer |
| `item.created_at` | `Item` | `createdAt` | Parse ISO date |
| `item.updated_at` | `Item` | `updatedAt` | Parse ISO date |
| (board context) | `Item` | `boardId` | From parent board |
| (null for top-level) | `Item` | `parentId` | null for items, set for subitems |

### 3.5 ItemValue Mapping (per column type)

| Monday Column Type | Value JSON Structure | Target `ItemValue.value` | `textValue` | `numValue` | `dateValue` |
|--------------------|----------------------|--------------------------|-------------|------------|-------------|
| `text` | `"Some text"` | `{ "text": "Some text" }` | "Some text" | null | null |
| `long_text` | `{"text": "Long..."}` | `{ "text": "Long..." }` | "Long..." | null | null |
| `numbers` | `"123.45"` or `123.45` | `{ "number": 123.45 }` | "123.45" | 123.45 | null |
| `status` | `{"index": 0, "label": "Done"}` | `{ "statusId": "0", "label": "Done", "color": "#00c875" }` | "Done" | null | null |
| `date` | `{"date": "2024-01-15"}` | `{ "date": "2024-01-15" }` | "2024-01-15" | null | 2024-01-15 |
| `timeline` | `{"from": "2024-01-01", "to": "2024-01-15"}` | `{ "startDate": "2024-01-01", "endDate": "2024-01-15" }` | "2024-01-01 - 2024-01-15" | null | 2024-01-01 |
| `people` | `{"personsAndTeams": [{...}]}` | `{ "userIds": ["user_1", "user_2"] }` | "John, Jane" | null | null |
| `checkbox` | `{"checked": "true"}` | `{ "checked": true }` | "Yes" / "No" | 1 / 0 | null |
| `link` | `{"url": "...", "text": "..."}` | `{ "url": "https://...", "text": "Link" }` | "https://..." | null | null |
| `email` | `{"email": "...", "text": "..."}` | `{ "email": "a@b.com", "text": "Contact" }` | "a@b.com" | null | null |
| `phone` | `{"phone": "...", "countryShortName": "US"}` | `{ "phone": "+1234567890", "country": "US" }` | "+1234567890" | null | null |
| `rating` | `{"rating": 4}` | `{ "rating": 4 }` | "4" | 4 | null |
| `dropdown` | `{"ids": [1, 2]}` | `{ "selectedIds": ["1", "2"], "labels": ["High", "Medium"] }` | "High, Medium" | null | null |
| `tags` | `{"tag_ids": [123, 456]}` | `{ "tagIds": ["123", "456"], "labels": ["Tag1", "Tag2"] }` | "Tag1, Tag2" | null | null |
| `file` | `{"files": [{...}]}` | `{ "fileCount": 2 }` | "2 files" | 2 | null |

### 3.6 Subitem Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `subitem.id` | `Item` | `mondayId` | Store for dedup |
| `subitem.name` | `Item` | `name` | Direct copy |
| (parent item id) | `Item` | `parentId` | Lookup parent item's DB id |
| `subitem.column_values` | `ItemValue` | (multiple) | Same as item values |
| (inherit from parent) | `Item` | `boardId` | Same as parent |
| (inherit from parent) | `Item` | `groupId` | Same as parent |

### 3.7 Comment/Update Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `update.id` | `Comment` | `mondayId` (new) | Store for dedup |
| `update.body` | `Comment` | `content` | HTML → plain text or keep HTML |
| `update.creator.email` | `Comment` | `authorId` | Lookup user by email |
| `update.created_at` | `Comment` | `createdAt` | Parse ISO date |
| (item context) | `Comment` | `itemId` | From parent item |
| (extract @mentions) | `Comment` | `mentions` | Parse body for @user mentions |

### 3.8 Attachment/File Mapping

| Monday Export Field | Target Model | Target Field | Transformation |
|---------------------|--------------|--------------|----------------|
| `file.id` | `Attachment` | `mondayId` (new) | Store for dedup |
| `file.name` | `Attachment` | `fileName` | Direct copy |
| `file.url` | `Attachment` | `url` | Direct copy (may need re-upload) |
| `file.file_size` | `Attachment` | `fileSize` | Direct copy (bytes) |
| `file.file_extension` | `Attachment` | `mimeType` | Derive from extension |
| `file.uploaded_by.email` | `Attachment` | `uploaderId` | Lookup user by email |
| (item context) | `Attachment` | `itemId` | From parent item |

---

## 4. Handling Ambiguous Areas

### 4.1 Unknown Users (People Columns)

**Problem:** Monday.com exports may reference users not in our system.

**Strategies:**

```typescript
enum UnknownUserStrategy {
  CREATE_PLACEHOLDER = 'create_placeholder',  // Create inactive user accounts
  MAP_TO_IMPORTER = 'map_to_importer',        // Assign to importing user
  SKIP = 'skip',                               // Leave field empty
  STORE_AS_TEXT = 'store_as_text',            // Store name/email in text field
}

interface UserMapping {
  mondayUserId: number;
  mondayEmail: string;
  mondayName: string;
  ourUserId: string | null;  // null if not found
  strategy: UnknownUserStrategy;
}

// Pre-import: Build user mapping table
async function buildUserMapping(mondayUsers: MondayUser[]): Promise<Map<number, UserMapping>> {
  const mapping = new Map();
  
  for (const mondayUser of mondayUsers) {
    const existingUser = await prisma.user.findUnique({
      where: { email: mondayUser.email.toLowerCase() }
    });
    
    mapping.set(mondayUser.id, {
      mondayUserId: mondayUser.id,
      mondayEmail: mondayUser.email,
      mondayName: mondayUser.name,
      ourUserId: existingUser?.id ?? null,
      strategy: existingUser ? 'found' : config.unknownUserStrategy,
    });
  }
  
  return mapping;
}
```

**Recommended Default:** `STORE_AS_TEXT` - Store the Monday.com user name/email in the value JSON, allowing manual resolution later.

### 4.2 Custom/Unknown Column Types

**Problem:** Monday.com may have column types we don't support.

**Strategy:**

```typescript
function mapColumnType(mondayType: string): ColumnType {
  const mapped = COLUMN_TYPE_MAP[mondayType];
  if (mapped) return mapped;
  
  // Log unknown type for review
  console.warn(`Unknown Monday.com column type: ${mondayType}, defaulting to TEXT`);
  
  return 'TEXT';  // Fallback: store as text
}

// Store original type in settings for future reference
function createColumnSettings(mondayColumn: MondayColumn): Record<string, unknown> {
  return {
    originalMondayType: mondayColumn.type,
    originalSettings: JSON.parse(mondayColumn.settings_str || '{}'),
    // Preserve labels for status/dropdown columns
    labels: extractLabels(mondayColumn),
  };
}
```

### 4.3 Status/Dropdown Labels

**Problem:** Status columns have custom labels with colors that may differ between boards.

**Solution:** Store labels in column settings and reference by ID in values.

```typescript
// Column settings
{
  "labels": {
    "0": { "label": "Working on it", "color": "#fdab3d" },
    "1": { "label": "Done", "color": "#00c875" },
    "2": { "label": "Stuck", "color": "#e2445c" }
  }
}

// ItemValue for status
{
  "statusId": "1",
  "label": "Done",      // Denormalized for display
  "color": "#00c875"    // Denormalized for display
}
```

### 4.4 Duplicate Detection (Re-imports)

**Problem:** Need to update existing data without creating duplicates.

**Solution:** Use `mondayId` fields for deduplication.

```typescript
interface ImportOptions {
  mode: 'create_only' | 'upsert' | 'update_only';
  conflictResolution: 'skip' | 'overwrite' | 'merge';
}

async function upsertItem(mondayItem: MondayItem, options: ImportOptions) {
  const existing = await prisma.item.findFirst({
    where: { mondayId: mondayItem.id }
  });
  
  if (existing) {
    if (options.mode === 'create_only') return existing;
    if (options.conflictResolution === 'skip') return existing;
    
    return prisma.item.update({
      where: { id: existing.id },
      data: mapItemData(mondayItem),
    });
  }
  
  if (options.mode === 'update_only') return null;
  
  return prisma.item.create({
    data: { ...mapItemData(mondayItem), mondayId: mondayItem.id },
  });
}
```

### 4.5 File/Attachment URLs

**Problem:** Monday.com file URLs may expire or require authentication.

**Strategies:**
1. **Direct Link (Temporary):** Store Monday.com URL, but it may break
2. **Re-upload:** Download and re-upload to our storage (S3, etc.)
3. **Skip Files:** Import metadata only, mark for manual upload

```typescript
interface AttachmentImportOptions {
  mode: 'link_only' | 'reupload' | 'skip';
  storageProvider: 's3' | 'local' | 'cloudinary';
}
```

---

## 5. Schema Additions for Import

Add these fields to support import/deduplication:

```prisma
// Add to Board model
model Board {
  // ... existing fields
  mondayId    String?   @unique @map("monday_id")  // External ID for dedup
  importedAt  DateTime? @map("imported_at")        // When imported
}

// Add to ItemGroup model
model ItemGroup {
  // ... existing fields
  mondayId    String?   @map("monday_id")
  @@unique([boardId, mondayId])
}

// Add to Column model
model Column {
  // ... existing fields
  mondayId    String?   @map("monday_id")
  @@unique([boardId, mondayId])
}

// Add to Item model
model Item {
  // ... existing fields
  mondayId    String?   @unique @map("monday_id")
}

// Add to Comment model
model Comment {
  // ... existing fields
  mondayId    String?   @unique @map("monday_id")
}

// Add to Attachment model
model Attachment {
  // ... existing fields
  mondayId    String?   @unique @map("monday_id")
}
```

---

## 6. Performance Optimizations for Large Datasets

### 6.1 Batch Processing

```typescript
const BATCH_SIZE = 100;

async function importItems(items: MondayItem[], boardId: string) {
  const batches = chunk(items, BATCH_SIZE);
  
  for (const batch of batches) {
    await prisma.$transaction(
      batch.map(item => prisma.item.create({ data: mapItemData(item, boardId) }))
    );
    
    // Progress callback
    onProgress({ processed: batches.indexOf(batch) * BATCH_SIZE, total: items.length });
  }
}
```

### 6.2 Bulk Insert with createMany

```typescript
// For items without relations
await prisma.item.createMany({
  data: items.map(item => mapItemData(item, boardId)),
  skipDuplicates: true,  // Skip if mondayId already exists
});

// Then handle relations separately
for (const item of items) {
  await prisma.itemValue.createMany({
    data: item.column_values.map(cv => mapValueData(cv, item.id)),
  });
}
```

### 6.3 Disable Indexes During Bulk Import

```sql
-- Before import
ALTER INDEX items_board_id_idx SET (enable = false);
ALTER INDEX items_group_id_idx SET (enable = false);

-- After import
ALTER INDEX items_board_id_idx SET (enable = true);
ALTER INDEX items_group_id_idx SET (enable = true);
REINDEX TABLE items;
```

### 6.4 Stream Processing for Large CSV Files

```typescript
import { createReadStream } from 'fs';
import { parse } from 'csv-parse';

async function importFromCSV(filePath: string, boardId: string) {
  const parser = createReadStream(filePath).pipe(
    parse({ columns: true, skip_empty_lines: true })
  );
  
  let batch: MondayItem[] = [];
  
  for await (const record of parser) {
    batch.push(mapCSVRowToItem(record));
    
    if (batch.length >= BATCH_SIZE) {
      await importItems(batch, boardId);
      batch = [];
    }
  }
  
  // Handle remaining items
  if (batch.length > 0) {
    await importItems(batch, boardId);
  }
}
```

### 6.5 Pre-build Lookup Maps

```typescript
// Build lookup maps once before processing
interface ImportContext {
  userMap: Map<string, string>;       // mondayEmail → ourUserId
  groupMap: Map<string, string>;      // mondayGroupId → ourGroupId
  columnMap: Map<string, string>;     // mondayColumnId → ourColumnId
  columnTypes: Map<string, ColumnType>; // mondayColumnId → type
}

async function buildImportContext(board: MondayBoard): Promise<ImportContext> {
  // Pre-fetch all users by email
  const users = await prisma.user.findMany({
    where: { email: { in: extractEmails(board) } },
    select: { id: true, email: true },
  });
  
  return {
    userMap: new Map(users.map(u => [u.email.toLowerCase(), u.id])),
    groupMap: new Map(),  // Populated during group import
    columnMap: new Map(), // Populated during column import
    columnTypes: new Map(board.columns.map(c => [c.id, mapColumnType(c.type)])),
  };
}
```

---

## 7. Import Order (Dependency Chain)

Execute imports in this order to satisfy foreign key constraints:

```
1. Users (if creating placeholders)
   ↓
2. Workspace (if new)
   ↓
3. Board
   ↓
4. Columns (need boardId)
   ↓
5. Groups (need boardId)
   ↓
6. Items (need boardId, groupId)
   ↓
7. ItemValues (need itemId, columnId)
   ↓
8. Subitems (need parentId → itemId)
   ↓
9. Subitem Values
   ↓
10. Comments (need itemId, authorId)
    ↓
11. Attachments (need itemId, uploaderId)
```

---

## 8. Validation & Error Handling

```typescript
interface ImportResult {
  success: boolean;
  stats: {
    boards: { created: number; updated: number; failed: number };
    groups: { created: number; updated: number; failed: number };
    columns: { created: number; updated: number; failed: number };
    items: { created: number; updated: number; failed: number };
    values: { created: number; updated: number; failed: number };
    comments: { created: number; updated: number; failed: number };
    attachments: { created: number; updated: number; failed: number };
  };
  errors: ImportError[];
  warnings: ImportWarning[];
}

interface ImportError {
  entity: 'board' | 'item' | 'value' | ...;
  mondayId: string;
  field?: string;
  message: string;
  raw?: unknown;
}

interface ImportWarning {
  type: 'unknown_user' | 'unknown_column_type' | 'date_parse_failed' | ...;
  message: string;
  suggestion?: string;
}
```

---

## 9. CSV Parsing Specifics

### 9.1 Header Mapping

CSV exports use column titles, not IDs. Build a header map:

```typescript
function buildHeaderMap(headers: string[], columns: Column[]): Map<string, Column> {
  const map = new Map();
  
  for (const header of headers) {
    const normalizedHeader = header.trim().toLowerCase();
    
    // Special columns
    if (normalizedHeader === 'name') continue;  // Item name, not a column
    if (normalizedHeader === 'group') continue; // Group name
    if (normalizedHeader === 'subitems') continue; // Subitem count
    
    // Find matching column by title
    const column = columns.find(c => 
      c.title.trim().toLowerCase() === normalizedHeader
    );
    
    if (column) {
      map.set(header, column);
    } else {
      console.warn(`Unknown column in CSV: "${header}"`);
    }
  }
  
  return map;
}
```

### 9.2 Value Parsing by Type

```typescript
function parseCSVValue(value: string, columnType: ColumnType): Record<string, unknown> {
  if (!value || value.trim() === '') return {};
  
  switch (columnType) {
    case 'TEXT':
    case 'LONG_TEXT':
      return { text: value };
      
    case 'NUMBER':
      const num = parseFloat(value.replace(/[^0-9.-]/g, ''));
      return isNaN(num) ? {} : { number: num };
      
    case 'DATE':
      const date = parseDate(value);
      return date ? { date: date.toISOString().split('T')[0] } : {};
      
    case 'CHECKBOX':
      const checked = ['true', 'yes', '1', 'v', '✓', '✔'].includes(value.toLowerCase());
      return { checked };
      
    case 'STATUS':
    case 'DROPDOWN':
      return { label: value };  // Will need to map to statusId later
      
    case 'PEOPLE':
      const people = value.split(',').map(p => p.trim()).filter(Boolean);
      return { names: people };  // Will need to resolve to userIds
      
    case 'TIMELINE':
      const match = value.match(/(.+?)\s*[-–—]\s*(.+)/);
      if (match) {
        const start = parseDate(match[1]);
        const end = parseDate(match[2]);
        return {
          startDate: start?.toISOString().split('T')[0],
          endDate: end?.toISOString().split('T')[0],
        };
      }
      return {};
      
    default:
      return { text: value };
  }
}

function parseDate(value: string): Date | null {
  // Try multiple formats
  const formats = [
    /^(\d{4})-(\d{2})-(\d{2})$/,           // 2024-01-15
    /^(\d{2})\/(\d{2})\/(\d{4})$/,         // 01/15/2024
    /^(\d{2})-(\d{2})-(\d{4})$/,           // 15-01-2024
    /^(\w+)\s+(\d{1,2}),?\s+(\d{4})$/,     // January 15, 2024
  ];
  
  // Use date-fns or similar for robust parsing
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}
```

---

## 10. Example Import Configuration

```typescript
interface ImportConfig {
  // Source
  source: 'csv' | 'json' | 'api';
  filePath?: string;
  apiKey?: string;
  
  // Target
  workspaceId: string;
  creatorId: string;  // User performing import
  
  // Behavior
  mode: 'create_only' | 'upsert' | 'update_only';
  conflictResolution: 'skip' | 'overwrite' | 'merge';
  
  // User handling
  unknownUserStrategy: 'create_placeholder' | 'map_to_importer' | 'skip' | 'store_as_text';
  
  // Files
  attachmentMode: 'link_only' | 'reupload' | 'skip';
  
  // Performance
  batchSize: number;
  dryRun: boolean;  // Validate without committing
  
  // Callbacks
  onProgress?: (progress: { current: number; total: number; entity: string }) => void;
  onError?: (error: ImportError) => void;
  onWarning?: (warning: ImportWarning) => void;
}

// Default config
const defaultConfig: Partial<ImportConfig> = {
  mode: 'upsert',
  conflictResolution: 'overwrite',
  unknownUserStrategy: 'store_as_text',
  attachmentMode: 'link_only',
  batchSize: 100,
  dryRun: false,
};
```
