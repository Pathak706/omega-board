/**
 * Monday.com API Client
 * Fetches board data directly from Monday.com GraphQL API
 */

import { MondayBoard, MondayColumn, MondayGroup, MondayItem } from './types';

const MONDAY_API_URL = 'https://api.monday.com/v2';

interface MondayApiResponse<T> {
  data: T;
  errors?: Array<{ message: string }>;
}

// Retry configuration - aggressive for 100% reliability
const MAX_RETRIES = 10;
const INITIAL_RETRY_DELAY = 30000; // 30 seconds
const MAX_RETRY_DELAY = 300000; // 5 minutes
const MIN_REQUEST_INTERVAL = 1000; // Minimum 1 second between requests

// Rate limiting tracker
let lastRequestTime = 0;
let consecutiveErrors = 0;
let adaptiveDelay = 0; // Additional delay added when rate limited

/**
 * Sleep for a given number of milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Make a GraphQL request to Monday.com API with robust retry logic
 */
async function mondayGraphQL<T>(
  query: string,
  variables: Record<string, unknown>,
  apiToken: string,
  retryCount = 0
): Promise<T> {
  // Enforce minimum interval between requests
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  const requiredDelay = MIN_REQUEST_INTERVAL + adaptiveDelay;
  
  if (timeSinceLastRequest < requiredDelay) {
    await sleep(requiredDelay - timeSinceLastRequest);
  }
  lastRequestTime = Date.now();

  let response: Response;
  try {
    response = await fetch(MONDAY_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiToken,
        'API-Version': '2024-10',
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch (networkError) {
    // Handle network errors (connection reset, etc.)
    if (retryCount >= MAX_RETRIES) {
      throw new Error(`Network error after ${MAX_RETRIES} retries: ${networkError}`);
    }
    const delay = Math.min(INITIAL_RETRY_DELAY * Math.pow(1.5, retryCount), MAX_RETRY_DELAY);
    console.log(`   ⏳ Network error, waiting ${delay/1000}s before retry ${retryCount + 1}/${MAX_RETRIES}...`);
    await sleep(delay);
    return mondayGraphQL<T>(query, variables, apiToken, retryCount + 1);
  }

  // Handle rate limiting with exponential backoff
  if (response.status === 429) {
    consecutiveErrors++;
    // Increase adaptive delay when we hit rate limits
    adaptiveDelay = Math.min(adaptiveDelay + 5000, 30000);
    
    if (retryCount >= MAX_RETRIES) {
      throw new Error(`Monday.com API error: 429 Too Many Requests (max retries exceeded after ${MAX_RETRIES} attempts)`);
    }
    
    // Get retry-after header or use exponential backoff
    const retryAfter = response.headers.get('retry-after');
    const baseDelay = retryAfter 
      ? parseInt(retryAfter) * 1000 
      : INITIAL_RETRY_DELAY;
    const delay = Math.min(baseDelay * Math.pow(1.5, retryCount), MAX_RETRY_DELAY);
    
    console.log(`   ⏳ Rate limited (429), waiting ${delay/1000}s before retry ${retryCount + 1}/${MAX_RETRIES}... (adaptive delay: ${adaptiveDelay/1000}s)`);
    await sleep(delay);
    
    return mondayGraphQL<T>(query, variables, apiToken, retryCount + 1);
  }

  // Handle gateway timeout with retry
  if (response.status === 504 || response.status === 502 || response.status === 503) {
    consecutiveErrors++;
    
    if (retryCount >= MAX_RETRIES) {
      throw new Error(`Monday.com API error: ${response.status} ${response.statusText} (max retries exceeded after ${MAX_RETRIES} attempts)`);
    }
    
    const delay = Math.min(INITIAL_RETRY_DELAY * Math.pow(1.5, retryCount), MAX_RETRY_DELAY);
    console.log(`   ⏳ Gateway error (${response.status}), waiting ${delay/1000}s before retry ${retryCount + 1}/${MAX_RETRIES}...`);
    await sleep(delay);
    
    return mondayGraphQL<T>(query, variables, apiToken, retryCount + 1);
  }
  
  // Success - reduce adaptive delay gradually
  if (consecutiveErrors > 0) {
    consecutiveErrors = 0;
    adaptiveDelay = Math.max(adaptiveDelay - 2000, 0);
  }

  if (!response.ok) {
    throw new Error(`Monday.com API error: ${response.status} ${response.statusText}`);
  }

  const result = await response.json() as MondayApiResponse<T>;
  
  if (result.errors && result.errors.length > 0) {
    throw new Error(`Monday.com API error: ${result.errors.map(e => e.message).join(', ')}`);
  }

  return result.data;
}

/**
 * Fetch a board with all its data from Monday.com
 */
export async function fetchMondayBoard(
  boardId: string,
  apiToken: string
): Promise<MondayBoard> {
  // First, get board basic info and columns
  const boardQuery = `
    query GetBoard($boardId: [ID!]!) {
      boards(ids: $boardId) {
        id
        name
        description
        columns {
          id
          title
          type
          width
          settings_str
        }
        groups {
          id
          title
          color
          position
        }
      }
    }
  `;

  const boardData = await mondayGraphQL<{
    boards: Array<{
      id: string;
      name: string;
      description?: string;
      columns: MondayColumn[];
      groups: MondayGroup[];
    }>;
  }>(boardQuery, { boardId: [boardId] }, apiToken);

  if (!boardData.boards || boardData.boards.length === 0) {
    throw new Error(`Board ${boardId} not found`);
  }

  const board = boardData.boards[0];
  if (!board) {
    throw new Error(`Board ${boardId} not found`);
  }

  // Then, get all items with pagination
  const items = await fetchAllItems(boardId, apiToken);

  return {
    id: board.id,
    name: board.name,
    description: board.description,
    columns: board.columns,
    groups: board.groups,
    items,
  };
}

/**
 * Fetch all items from a board with pagination
 */
async function fetchAllItems(
  boardId: string,
  apiToken: string
): Promise<MondayItem[]> {
  const allItems: MondayItem[] = [];
  let cursor: string | null = null;
  const limit = 100;

  do {
    const itemsQuery = `
      query GetItems($boardId: ID!, $limit: Int!, $cursor: String) {
        boards(ids: [$boardId]) {
          items_page(limit: $limit, cursor: $cursor) {
            cursor
            items {
              id
              name
              group {
                id
                title
              }
              column_values {
                id
                text
                value
                type
              }
              subitems {
                id
                name
                column_values {
                  id
                  text
                  value
                  type
                }
              }
              updates(limit: 100) {
                id
                body
                created_at
                creator {
                  id
                  name
                  email
                }
              }
              assets {
                id
                name
                url
                file_size
                file_extension
                created_at
              }
              creator {
                id
                name
                email
              }
              created_at
              updated_at
            }
          }
        }
      }
    `;

    interface ItemsPageResult {
      boards: Array<{
        items_page: {
          cursor: string | null;
          items: MondayItem[];
        };
      }>;
    }
    
    const itemsResult: ItemsPageResult = await mondayGraphQL<ItemsPageResult>(
      itemsQuery, 
      { boardId, limit, cursor }, 
      apiToken
    );

    const board = itemsResult.boards?.[0];
    if (!board?.items_page) break;

    allItems.push(...board.items_page.items);
    cursor = board.items_page.cursor;

    // Delay between pagination requests to avoid rate limiting
    if (cursor) {
      await new Promise(resolve => setTimeout(resolve, 500 + adaptiveDelay));
    }
  } while (cursor);

  return allItems;
}

/**
 * Fetch multiple boards (for listing available boards)
 */
export async function fetchMondayBoards(
  apiToken: string,
  limit = 50
): Promise<Array<{ id: string; name: string; description?: string; items_count: number }>> {
  const query = `
    query GetBoards($limit: Int!) {
      boards(limit: $limit) {
        id
        name
        description
        items_count
      }
    }
  `;

  const result = await mondayGraphQL<{
    boards: Array<{
      id: string;
      name: string;
      description?: string;
      items_count: number;
    }>;
  }>(query, { limit }, apiToken);

  return result.boards || [];
}

/**
 * Verify API token is valid
 */
export async function verifyMondayToken(apiToken: string): Promise<{
  valid: boolean;
  user?: { id: number; name: string; email: string };
  account?: { id: number; name: string };
}> {
  try {
    const query = `
      query {
        me {
          id
          name
          email
          account {
            id
            name
          }
        }
      }
    `;

    const result = await mondayGraphQL<{
      me: {
        id: number;
        name: string;
        email: string;
        account: { id: number; name: string };
      };
    }>(query, {}, apiToken);

    return {
      valid: true,
      user: { id: result.me.id, name: result.me.name, email: result.me.email },
      account: result.me.account,
    };
  } catch {
    return { valid: false };
  }
}

// ============================================================================
// FULL MIGRATION API FUNCTIONS
// ============================================================================

export interface MondayUserFull {
  id: number;
  name: string;
  email: string;
  title?: string;
  photo_thumb?: string;
  enabled: boolean;
  is_admin: boolean;
  is_guest: boolean;
  created_at?: string;
}

export interface MondayWorkspaceFull {
  id: number;
  name: string;
  description?: string;
  kind: string;
}

export interface MondayBoardSummary {
  id: string;
  name: string;
  description?: string;
  state: string;
  board_kind: string;
  items_count: number;
  workspace?: { id: number; name: string };
  columns: MondayColumn[];
  groups: MondayGroup[];
}

/**
 * Fetch all users from Monday.com account
 */
export async function fetchMondayUsers(apiToken: string): Promise<MondayUserFull[]> {
  const query = `
    query {
      users(limit: 1000) {
        id
        name
        email
        title
        photo_thumb
        enabled
        is_admin
        is_guest
        created_at
      }
    }
  `;

  const result = await mondayGraphQL<{
    users: MondayUserFull[];
  }>(query, {}, apiToken);

  return result.users || [];
}

/**
 * Fetch all workspaces from Monday.com account
 */
export async function fetchMondayWorkspaces(apiToken: string): Promise<MondayWorkspaceFull[]> {
  const query = `
    query {
      workspaces {
        id
        name
        description
        kind
      }
    }
  `;

  const result = await mondayGraphQL<{
    workspaces: MondayWorkspaceFull[];
  }>(query, {}, apiToken);

  return result.workspaces || [];
}

/**
 * Fetch all boards with their workspace info (for full migration)
 */
export async function fetchAllMondayBoards(apiToken: string): Promise<MondayBoardSummary[]> {
  const allBoards: MondayBoardSummary[] = [];
  let page = 1;
  const limit = 100;
  
  while (true) {
    const query = `
      query GetAllBoards($limit: Int!, $page: Int!) {
        boards(limit: $limit, page: $page, state: active) {
          id
          name
          description
          state
          board_kind
          items_count
          workspace {
            id
            name
          }
          columns {
            id
            title
            type
            width
            settings_str
          }
          groups {
            id
            title
            color
            position
          }
        }
      }
    `;

    const result = await mondayGraphQL<{
      boards: MondayBoardSummary[];
    }>(query, { limit, page }, apiToken);

    if (!result.boards || result.boards.length === 0) break;
    
    allBoards.push(...result.boards);
    
    if (result.boards.length < limit) break;
    page++;
    
    // Rate limiting delay
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  return allBoards;
}

/**
 * Fetch complete account data for migration planning
 */
export async function fetchMondayAccountData(apiToken: string): Promise<{
  account: { id: number; name: string };
  currentUser: MondayUserFull;
  users: MondayUserFull[];
  workspaces: MondayWorkspaceFull[];
  boards: MondayBoardSummary[];
}> {
  console.log('📥 Fetching Monday.com account data...');
  
  // Get current user and account
  const meQuery = `
    query {
      me {
        id
        name
        email
        title
        photo_thumb
        enabled
        is_admin
        is_guest
        created_at
        account {
          id
          name
        }
      }
    }
  `;
  
  const meResult = await mondayGraphQL<{
    me: MondayUserFull & { account: { id: number; name: string } };
  }>(meQuery, {}, apiToken);
  
  console.log(`   Account: ${meResult.me.account.name}`);
  
  // Fetch all users
  console.log('   Fetching users...');
  const users = await fetchMondayUsers(apiToken);
  console.log(`   Found ${users.length} users`);
  
  // Fetch all workspaces
  console.log('   Fetching workspaces...');
  const workspaces = await fetchMondayWorkspaces(apiToken);
  console.log(`   Found ${workspaces.length} workspaces`);
  
  // Fetch all boards
  console.log('   Fetching boards...');
  const boards = await fetchAllMondayBoards(apiToken);
  console.log(`   Found ${boards.length} boards`);
  
  return {
    account: meResult.me.account,
    currentUser: meResult.me,
    users,
    workspaces,
    boards,
  };
}
