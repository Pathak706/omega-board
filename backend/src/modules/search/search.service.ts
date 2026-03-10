// ============================================================================
// SEARCH SERVICE - Meilisearch Integration
// ============================================================================
//
// Meilisearch is chosen over Elasticsearch because:
// 1. Simpler setup (single binary, no JVM)
// 2. Lower resource usage (~100MB RAM vs 2GB+)
// 3. Built-in typo tolerance
// 4. Great developer experience
// 5. Perfect for small-medium apps (<1M documents)
//
// Index Structure:
// - items: Item search (name, description, status, assignee)
// - comments: Comment search (content, author)
//
// ============================================================================

// Note: Install meilisearch package: npm install meilisearch
// If Meilisearch is not available, search will fall back gracefully
let MeiliSearch: any;
let Index: any;

try {
  const meilisearch = require('meilisearch');
  MeiliSearch = meilisearch.MeiliSearch;
  Index = meilisearch.Index;
} catch {
  console.warn('Meilisearch package not installed. Search will use database fallback.');
}
import { config } from '../../config';

// ============================================================================
// TYPES
// ============================================================================

interface SearchableItem {
  id: string;
  name: string;
  description?: string;
  status?: string;
  statusColor?: string;
  assigneeId?: string;
  assigneeName?: string;
  boardId: string;
  boardName?: string;
  groupId: string;
  groupName?: string;
  workspaceId: string;
  createdAt: string;
  updatedAt: string;
}

interface SearchableComment {
  id: string;
  content: string;
  itemId: string;
  itemName?: string;
  boardId: string;
  authorId: string;
  authorName?: string;
  workspaceId: string;
  createdAt: string;
}

interface SearchResult {
  id: string;
  type: 'item' | 'comment';
  title: string;
  snippet: string;
  boardId: string;
  itemId?: string;
  metadata: Record<string, unknown>;
}

interface SearchOptions {
  query: string;
  workspaceId?: string;
  boardId?: string;
  type?: 'item' | 'comment' | 'all';
  limit?: number;
  offset?: number;
}

// ============================================================================
// MEILISEARCH CLIENT
// ============================================================================

const MEILISEARCH_HOST = config.meilisearchHost || 'http://localhost:7700';
const MEILISEARCH_KEY = config.meilisearchApiKey || '';

let client: any = null;
let itemsIndex: any = null;
let commentsIndex: any = null;

/**
 * Initialize Meilisearch client and indexes
 */
export async function initializeSearch(): Promise<boolean> {
  try {
    client = new MeiliSearch({
      host: MEILISEARCH_HOST,
      apiKey: MEILISEARCH_KEY,
    });

    // Test connection
    await client.health();
    console.log('✓ Meilisearch connected');

    // Initialize indexes
    await initializeIndexes();
    
    return true;
  } catch (error) {
    console.warn('⚠ Meilisearch not available:', (error as Error).message);
    console.warn('  Search functionality will be limited to database queries');
    client = null;
    return false;
  }
}

/**
 * Initialize and configure indexes
 */
async function initializeIndexes(): Promise<void> {
  if (!client) return;

  // Items index
  itemsIndex = client.index('items');
  await itemsIndex.updateSettings({
    searchableAttributes: [
      'name',
      'description',
      'status',
      'assigneeName',
      'groupName',
    ],
    filterableAttributes: [
      'workspaceId',
      'boardId',
      'groupId',
      'status',
      'assigneeId',
    ],
    sortableAttributes: [
      'createdAt',
      'updatedAt',
      'name',
    ],
    // Typo tolerance settings
    typoTolerance: {
      enabled: true,
      minWordSizeForTypos: {
        oneTypo: 4,
        twoTypos: 8,
      },
    },
  });

  // Comments index
  commentsIndex = client.index('comments');
  await commentsIndex.updateSettings({
    searchableAttributes: [
      'content',
      'authorName',
      'itemName',
    ],
    filterableAttributes: [
      'workspaceId',
      'boardId',
      'itemId',
      'authorId',
    ],
    sortableAttributes: [
      'createdAt',
    ],
  });

  console.log('✓ Search indexes configured');
}

// ============================================================================
// INDEX OPERATIONS - Keep Meilisearch in sync with PostgreSQL
// ============================================================================

/**
 * Index a new or updated item
 */
export async function indexItem(item: SearchableItem): Promise<void> {
  if (!itemsIndex) return;

  try {
    await itemsIndex.addDocuments([item], { primaryKey: 'id' });
  } catch (error) {
    console.error('Failed to index item:', error);
  }
}

/**
 * Index multiple items (batch operation)
 */
export async function indexItems(items: SearchableItem[]): Promise<void> {
  if (!itemsIndex || items.length === 0) return;

  try {
    // Batch in chunks of 1000 for performance
    const BATCH_SIZE = 1000;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      await itemsIndex.addDocuments(batch, { primaryKey: 'id' });
    }
  } catch (error) {
    console.error('Failed to batch index items:', error);
  }
}

/**
 * Remove an item from the index
 */
export async function removeItem(itemId: string): Promise<void> {
  if (!itemsIndex) return;

  try {
    await itemsIndex.deleteDocument(itemId);
  } catch (error) {
    console.error('Failed to remove item from index:', error);
  }
}

/**
 * Index a new or updated comment
 */
export async function indexComment(comment: SearchableComment): Promise<void> {
  if (!commentsIndex) return;

  try {
    await commentsIndex.addDocuments([comment], { primaryKey: 'id' });
  } catch (error) {
    console.error('Failed to index comment:', error);
  }
}

/**
 * Remove a comment from the index
 */
export async function removeComment(commentId: string): Promise<void> {
  if (!commentsIndex) return;

  try {
    await commentsIndex.deleteDocument(commentId);
  } catch (error) {
    console.error('Failed to remove comment from index:', error);
  }
}

/**
 * Reindex all items for a board
 */
export async function reindexBoard(boardId: string, items: SearchableItem[]): Promise<void> {
  if (!itemsIndex) return;

  try {
    // Delete all items for this board first
    await itemsIndex.deleteDocuments({
      filter: `boardId = "${boardId}"`,
    });
    
    // Re-add all items
    if (items.length > 0) {
      await indexItems(items);
    }
  } catch (error) {
    console.error('Failed to reindex board:', error);
  }
}

// ============================================================================
// SEARCH OPERATIONS
// ============================================================================

/**
 * Search across items and comments
 */
export async function search(options: SearchOptions): Promise<SearchResult[]> {
  const {
    query,
    workspaceId,
    boardId,
    type = 'all',
    limit = 20,
    offset = 0,
  } = options;

  if (!client) {
    // Fallback: Return empty results if Meilisearch not available
    console.warn('Search unavailable: Meilisearch not connected');
    return [];
  }

  const results: SearchResult[] = [];

  // Build filter
  const filters: string[] = [];
  if (workspaceId) filters.push(`workspaceId = "${workspaceId}"`);
  if (boardId) filters.push(`boardId = "${boardId}"`);
  const filterString = filters.length > 0 ? filters.join(' AND ') : undefined;

  // Search items
  if ((type === 'all' || type === 'item') && itemsIndex) {
    try {
      const itemResults = await itemsIndex.search(query, {
        filter: filterString,
        limit: type === 'all' ? Math.floor(limit / 2) : limit,
        offset: type === 'all' ? 0 : offset,
        attributesToHighlight: ['name', 'description'],
        highlightPreTag: '<mark>',
        highlightPostTag: '</mark>',
      });

      for (const hit of itemResults.hits) {
        const item = hit as unknown as SearchableItem & { _formatted?: Record<string, string> };
        results.push({
          id: item.id,
          type: 'item',
          title: item.name,
          snippet: item._formatted?.description || item.description || '',
          boardId: item.boardId,
          itemId: item.id,
          metadata: {
            status: item.status,
            statusColor: item.statusColor,
            groupName: item.groupName,
            assigneeName: item.assigneeName,
          },
        });
      }
    } catch (error) {
      console.error('Item search failed:', error);
    }
  }

  // Search comments
  if ((type === 'all' || type === 'comment') && commentsIndex) {
    try {
      const commentResults = await commentsIndex.search(query, {
        filter: filterString,
        limit: type === 'all' ? Math.floor(limit / 2) : limit,
        offset: type === 'all' ? 0 : offset,
        attributesToHighlight: ['content'],
        highlightPreTag: '<mark>',
        highlightPostTag: '</mark>',
      });

      for (const hit of commentResults.hits) {
        const comment = hit as unknown as SearchableComment & { _formatted?: Record<string, string> };
        results.push({
          id: comment.id,
          type: 'comment',
          title: `Comment on ${comment.itemName || 'item'}`,
          snippet: comment._formatted?.content || comment.content.slice(0, 150),
          boardId: comment.boardId,
          itemId: comment.itemId,
          metadata: {
            authorName: comment.authorName,
            createdAt: comment.createdAt,
          },
        });
      }
    } catch (error) {
      console.error('Comment search failed:', error);
    }
  }

  return results;
}

/**
 * Get search suggestions (autocomplete)
 */
export async function getSuggestions(
  query: string,
  workspaceId?: string
): Promise<string[]> {
  if (!itemsIndex || query.length < 2) return [];

  try {
    const filter = workspaceId ? `workspaceId = "${workspaceId}"` : undefined;
    
    const results = await itemsIndex.search(query, {
      filter,
      limit: 5,
      attributesToRetrieve: ['name'],
    });

    return results.hits.map((hit: { name: string }) => hit.name);
  } catch (error) {
    console.error('Suggestions failed:', error);
    return [];
  }
}

// ============================================================================
// HEALTH CHECK
// ============================================================================

export async function isSearchAvailable(): Promise<boolean> {
  if (!client) return false;
  
  try {
    await client.health();
    return true;
  } catch {
    return false;
  }
}

export default {
  initialize: initializeSearch,
  search,
  getSuggestions,
  indexItem,
  indexItems,
  removeItem,
  indexComment,
  removeComment,
  reindexBoard,
  isAvailable: isSearchAvailable,
};
