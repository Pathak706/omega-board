# Monday.com-Style REST API Documentation

## Overview

A comprehensive REST API for a Monday.com-style project management application with dynamic boards, customizable columns, and real-time capabilities.

**Base URL**: `/api/v1`

---

## Standard API Response Shape

All API responses follow this structure:

```typescript
// Success Response
{
  "success": true,
  "data": { ... },
  "meta": {  // Optional - for paginated responses
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasMore": true
  }
}

// Error Response
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": {
      "email": ["Invalid email address"]
    }
  }
}
```

---

## Authentication

JWT-based authentication with access and refresh tokens.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login and get tokens |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/auth/logout` | Logout and invalidate refresh token |
| GET | `/auth/me` | Get current user profile |

### Token Usage
- Access token: Include in `Authorization: Bearer <token>` header
- Refresh token: Sent as HTTP-only cookie or in request body

---

## Workspaces

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/workspaces` | List my workspaces |
| POST | `/workspaces` | Create workspace |
| GET | `/workspaces/:id` | Get workspace details |
| PATCH | `/workspaces/:id` | Update workspace |
| DELETE | `/workspaces/:id` | Delete workspace |
| POST | `/workspaces/:id/members` | Add member |
| DELETE | `/workspaces/:id/members/:userId` | Remove member |
| PATCH | `/workspaces/:id/members/:userId` | Update member role |

---

## Boards

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/boards/workspace/:workspaceId` | List boards in workspace |
| GET | `/boards/:id` | Get board with columns & groups |
| POST | `/boards/workspace/:workspaceId` | Create board |
| PATCH | `/boards/:id` | Update board |
| DELETE | `/boards/:id` | Soft delete board |
| POST | `/boards/:id/duplicate` | Duplicate board |

---

## Columns

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/columns/board/:boardId` | List columns for board |
| POST | `/columns/board/:boardId` | Add column to board |
| PATCH | `/columns/:id` | Update column (title, settings, width) |
| DELETE | `/columns/:id` | Delete column and its values |
| POST | `/columns/board/:boardId/reorder` | Reorder columns |

### Column Types
```typescript
type ColumnType = 
  | 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'STATUS' | 'DATE' | 'TIMELINE'
  | 'PEOPLE' | 'CHECKBOX' | 'URL' | 'EMAIL' | 'PHONE' | 'RATING'
  | 'DROPDOWN' | 'TAGS' | 'DEPENDENCY' | 'FILES' | 'FORMULA' | 'MIRROR';
```

---

## Groups (Item Groups)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/groups/board/:boardId` | List groups for board |
| POST | `/groups/board/:boardId` | Create group |
| PATCH | `/groups/:id` | Update group (name, color, collapsed) |
| DELETE | `/groups/:id` | Delete group (fails if has items) |
| POST | `/groups/board/:boardId/reorder` | Reorder groups |

---

## Items

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/items/board/:boardId` | List items (paginated, filterable) |
| GET | `/items/:id` | Get item with values |
| POST | `/items/board/:boardId` | Create item |
| PATCH | `/items/:id` | Update item (name, group) |
| DELETE | `/items/:id` | Soft delete item |
| PUT | `/items/:id/values/:columnId` | Update single column value |
| PUT | `/items/:id/values` | Batch update column values |
| POST | `/items/:id/move` | Move item to group/position |

### Subitems
Items with `parentId` set are subitems. Query with `?parentId=<itemId>` to get subitems.

### Item Filtering
```
GET /items/board/:boardId?page=1&limit=20&groupId=xxx&search=text&parentId=null
```

---

## Comments

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/comments/item/:itemId` | List comments (paginated) |
| POST | `/comments/item/:itemId` | Create comment |
| PATCH | `/comments/:id` | Update comment (author only) |
| DELETE | `/comments/:id` | Soft delete comment |

---

## Attachments

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/attachments/item/:itemId` | List attachments (paginated) |
| POST | `/attachments/item/:itemId` | Create attachment metadata |
| DELETE | `/attachments/:id` | Delete attachment |

---

## Key TypeScript Types/DTOs

### Request DTOs

```typescript
// Auth
interface RegisterInput {
  email: string;
  password: string;  // min 8 chars
  firstName: string;
  lastName: string;
}

interface LoginInput {
  email: string;
  password: string;
}

// Board
interface CreateBoardInput {
  name: string;
  description?: string;
  color?: string;  // #RRGGBB format
  icon?: string;
  isTemplate?: boolean;
}

// Column
interface CreateColumnInput {
  title: string;
  type: ColumnType;
  position?: number;
  width?: number;  // 50-500, default 150
  isRequired?: boolean;
  settings?: Record<string, unknown>;  // Type-specific settings
}

// Item
interface CreateItemInput {
  name: string;
  groupId: string;
  position?: number;
  parentId?: string;  // For subitems
  values?: Array<{
    columnId: string;
    value: Record<string, unknown>;
  }>;
}

// Item Value (varies by column type)
// TEXT: { text: "value" }
// NUMBER: { number: 123.45 }
// STATUS: { statusId: "id", label: "Done", color: "#00c875" }
// DATE: { date: "2024-01-15" }
// CHECKBOX: { checked: true }
// PEOPLE: { userIds: ["user1", "user2"] }
```

### Response Types

```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: PaginationMeta;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}
```

---

## Route Wiring (app.ts)

```typescript
import express from 'express';
import { authRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { workspacesRouter } from './modules/workspaces/workspaces.routes.js';
import boardsRouter from './modules/boards/boards.routes.js';
import columnsRouter from './modules/columns/columns.routes.js';
import itemsRouter from './modules/items/items.routes.js';
import groupsRouter from './modules/groups/groups.routes.js';
import commentsRouter from './modules/comments/comments.routes.js';
import attachmentsRouter from './modules/attachments/attachments.routes.js';

const app = express();

// Auth & Users
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/users', usersRouter);

// Workspaces
app.use('/api/v1/workspaces', workspacesRouter);

// Boards
app.use('/api/v1/boards', boardsRouter);

// Columns
app.use('/api/v1/columns', columnsRouter);

// Groups
app.use('/api/v1/groups', groupsRouter);

// Items
app.use('/api/v1/items', itemsRouter);

// Comments
app.use('/api/v1/comments', commentsRouter);

// Attachments
app.use('/api/v1/attachments', attachmentsRouter);
```

---

## Example Handler Implementation

### Create Item with Validation

```typescript
// items.controller.ts
import { Response } from 'express';
import { AuthenticatedRequest } from '../../types/api.types';
import * as itemService from './items.service';
import { sendCreated } from '../../utils/response';
import { asyncHandler } from '../../utils/asyncHandler';

export const createItem = asyncHandler(
  async (req: AuthenticatedRequest, res: Response) => {
    const { boardId } = req.params;
    const userId = req.user!.userId;

    const item = await itemService.createItem(boardId!, userId, req.body);
    return sendCreated(res, item);
  }
);

// items.routes.ts
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { validate } from '../../middleware/validate';
import { createItemSchema } from '../../schemas';
import * as itemController from './items.controller';

const router = Router();

router.post(
  '/board/:boardId',
  authenticate,
  validate(createItemSchema),
  itemController.createItem
);
```

### Zod Validation Schema

```typescript
// schemas/index.ts
import { z } from 'zod';

export const createItemSchema = z.object({
  name: z.string().min(1, 'Name is required').max(500),
  groupId: z.string().cuid(),
  position: z.number().int().min(0).optional(),
  parentId: z.string().cuid().optional(),
  values: z.array(z.object({
    columnId: z.string().cuid(),
    value: z.record(z.unknown()),
  })).optional(),
});
```

### Validation Middleware

```typescript
// middleware/validate.ts
import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { sendValidationError } from '../utils/response';

export function validate(schema: ZodSchema, target: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      req[target] = schema.parse(req[target]);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const details: Record<string, string[]> = {};
        error.errors.forEach((err) => {
          const path = err.path.join('.');
          if (!details[path]) details[path] = [];
          details[path].push(err.message);
        });
        sendValidationError(res, details);
        return;
      }
      next(error);
    }
  };
}
```

---

## Real-Time Features Preparation

The API is designed to support real-time features via WebSocket/Server-Sent Events:

### Event Types (for future implementation)

```typescript
type BoardEvent = 
  | { type: 'ITEM_CREATED'; boardId: string; item: Item }
  | { type: 'ITEM_UPDATED'; boardId: string; itemId: string; changes: Partial<Item> }
  | { type: 'ITEM_DELETED'; boardId: string; itemId: string }
  | { type: 'ITEM_VALUE_UPDATED'; boardId: string; itemId: string; columnId: string; value: unknown }
  | { type: 'COLUMN_CREATED'; boardId: string; column: Column }
  | { type: 'COLUMN_UPDATED'; boardId: string; columnId: string; changes: Partial<Column> }
  | { type: 'GROUP_CREATED'; boardId: string; group: ItemGroup }
  | { type: 'GROUP_UPDATED'; boardId: string; groupId: string; changes: Partial<ItemGroup> }
  | { type: 'COMMENT_ADDED'; itemId: string; comment: Comment }
  | { type: 'USER_PRESENCE'; boardId: string; userId: string; status: 'online' | 'offline' };
```

### Implementation Approach

1. **Event Emitter Pattern**: Services emit events after mutations
2. **Socket.IO Integration**: Subscribe clients to board rooms
3. **Redis Pub/Sub**: For horizontal scaling across server instances

```typescript
// Example service with event emission (future)
export async function updateItemValue(itemId: string, columnId: string, value: unknown) {
  const itemValue = await prisma.itemValue.update({ ... });
  
  // Emit event for real-time sync
  eventEmitter.emit('board:update', {
    type: 'ITEM_VALUE_UPDATED',
    boardId: item.boardId,
    itemId,
    columnId,
    value,
  });
  
  return itemValue;
}
```

---

## Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `VALIDATION_ERROR` | 400 | Request validation failed |
| `UNAUTHORIZED` | 401 | Missing or invalid auth token |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | Resource already exists |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Server error |

---

## Security

- JWT tokens with configurable expiration
- HTTP-only cookies for refresh tokens
- Rate limiting (configurable)
- Helmet.js security headers
- CORS configuration
- Input validation with Zod
- Workspace-based access control
