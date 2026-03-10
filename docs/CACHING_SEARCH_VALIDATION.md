# Caching, Service Worker, and Search Validation Guide

This document provides step-by-step test plans to verify React Query caching, Service Worker behavior, and search functionality.

---

## 1. React Query Caching Validation

### 1.1 Cache Reuse Test (Navigation)

**Objective**: Verify that navigating between boards uses cached data.

**Steps**:
1. Open DevTools → Network tab
2. Navigate to Board A
3. Note the API call to `/api/v1/boards/{boardA-id}`
4. Navigate to Board B
5. Note the API call to `/api/v1/boards/{boardB-id}`
6. Navigate back to Board A
7. **Expected**: 
   - Board A data appears instantly (from cache)
   - If `staleTime` has passed, a background fetch occurs
   - Check Network tab: no immediate blocking request

**Verification Commands (Console)**:
```javascript
// Check React Query cache state
window.__REACT_QUERY_DEVTOOLS_GLOBAL_STATE__?.queryCache?.getAll()

// Or install React Query DevTools and inspect visually
```

### 1.2 Stale-While-Revalidate Test

**Objective**: Verify cached data shows while fresh data fetches in background.

**Steps**:
1. Open DevTools → Network tab → Set throttling to "Slow 3G"
2. Navigate to a board (first load)
3. Wait for data to load completely
4. Navigate away, then back to the same board
5. **Expected**:
   - Cached data appears immediately
   - Loading indicator may show briefly for background fetch
   - Once fresh data arrives, UI updates seamlessly

### 1.3 Cache Invalidation Test

**Objective**: Verify mutations invalidate and refetch relevant cache.

**Steps**:
1. Navigate to a board
2. Create a new item
3. **Expected**:
   - New item appears immediately (optimistic update)
   - Cache for board items is invalidated
   - Background refetch confirms server state

**Verification**:
```javascript
// Watch for cache invalidation in console
// Add this to your mutation:
onSettled: () => {
  console.log('[Cache] Invalidating board items');
  queryClient.invalidateQueries({ queryKey: ['boards', boardId, 'items'] });
}
```

### 1.4 Slow Network Simulation

**Steps**:
1. DevTools → Network → Throttling → "Slow 3G"
2. Navigate to a board you've visited before
3. **Expected**: Cached data shows in <100ms, fresh data loads in background
4. Set throttling to "Offline"
5. Navigate to the same board
6. **Expected**: Cached data still displays (if within gcTime)

---

## 2. Service Worker Validation

### 2.1 Inspect Service Worker in DevTools

**Steps**:
1. Open Chrome DevTools → Application tab
2. In left sidebar, click "Service Workers"
3. **Verify**:
   - Status shows "activated and is running"
   - Source shows `/sw.js`
   - Scope shows `/`

**Screenshot Reference**:
```
┌─────────────────────────────────────────────┐
│ Service Workers                             │
├─────────────────────────────────────────────┤
│ ☑ Update on reload                          │
│                                             │
│ Source: sw.js                               │
│ Status: activated and is running            │
│ Clients: 1                                  │
│                                             │
│ [Unregister] [Update] [Stop]                │
└─────────────────────────────────────────────┘
```

### 2.2 Verify Static Asset Caching

**Steps**:
1. DevTools → Network tab
2. Hard refresh the page (Cmd+Shift+R / Ctrl+Shift+R)
3. Look at requests for `.js`, `.css`, `.png` files
4. Refresh again (normal refresh)
5. **Expected**: 
   - Size column shows "(ServiceWorker)" or "(from ServiceWorker)"
   - Time should be very fast (<10ms)

**Console Check**:
```javascript
// List all caches
caches.keys().then(names => console.log('Caches:', names));

// Check static cache contents
caches.open('static-v1').then(cache => {
  cache.keys().then(requests => {
    console.log('Static cache:', requests.map(r => r.url));
  });
});
```

### 2.3 Cache Storage Inspection

**Steps**:
1. DevTools → Application tab
2. In left sidebar, expand "Cache Storage"
3. **Verify these caches exist**:
   - `static-v1` - Static assets
   - `dynamic-v1` - API responses
   - `board-v1` - Last viewed board

**Click each cache to see contents**.

### 2.4 Offline Behavior Test

**Steps**:
1. Navigate to a board (ensure it loads completely)
2. DevTools → Network tab → Check "Offline" checkbox
3. Refresh the page
4. **Expected for static assets**: App shell loads from cache
5. **Expected for board data**: 
   - If cached: Shows cached board data
   - If not cached: Shows offline error message

**Alternative Offline Test**:
1. DevTools → Application → Service Workers
2. Check "Offline" checkbox
3. Navigate around the app

### 2.5 Service Worker Update Test

**Steps**:
1. Modify `public/sw.js` (change `CACHE_VERSION`)
2. Refresh the page
3. DevTools → Application → Service Workers
4. **Expected**: 
   - New worker shows as "waiting to activate"
   - Or if skipWaiting is immediate, shows as active

**Force Update**:
```javascript
// In console
navigator.serviceWorker.getRegistration().then(reg => {
  reg.update().then(() => console.log('SW update checked'));
});
```

### 2.6 Last Viewed Board Cache Test

**Steps**:
1. Navigate to Board A
2. Go offline (Network tab → Offline)
3. Navigate to Board A again
4. **Expected**: Board A data loads from cache

**Verify in Cache Storage**:
1. DevTools → Application → Cache Storage → `board-v1`
2. Look for `last-viewed-board` entry

---

## 3. Search Functionality Validation

### 3.1 Verify Meilisearch is Running

**Command**:
```bash
# Check Meilisearch health
curl http://localhost:7700/health
# Expected: {"status":"available"}

# Check indexes
curl http://localhost:7700/indexes
# Expected: List of indexes including "items" and "comments"
```

### 3.2 Verify Index Creation

**Commands**:
```bash
# Get items index info
curl http://localhost:7700/indexes/items

# Get items index settings
curl http://localhost:7700/indexes/items/settings

# Count documents in items index
curl http://localhost:7700/indexes/items/stats
```

**Expected Output**:
```json
{
  "numberOfDocuments": 2000,
  "isIndexing": false,
  "fieldDistribution": {
    "id": 2000,
    "name": 2000,
    "boardId": 2000,
    ...
  }
}
```

### 3.3 Test Indexing on Item Create

**Steps**:
1. Create a new item with name "Unique Test Item XYZ123"
2. Wait 1-2 seconds for indexing
3. Search for "XYZ123"

**Direct Meilisearch Query**:
```bash
curl -X POST 'http://localhost:7700/indexes/items/search' \
  -H 'Content-Type: application/json' \
  --data '{"q": "XYZ123"}'
```

**Expected**: New item appears in search results

### 3.4 Test Indexing on Item Update

**Steps**:
1. Update an item's name to include "UpdatedName789"
2. Wait 1-2 seconds
3. Search for "UpdatedName789"

**Verification**:
```bash
curl -X POST 'http://localhost:7700/indexes/items/search' \
  -H 'Content-Type: application/json' \
  --data '{"q": "UpdatedName789"}'
```

### 3.5 Test Indexing on Item Delete

**Steps**:
1. Note an item's ID before deleting
2. Delete the item
3. Search should no longer return that item

**Verification**:
```bash
# Try to get the document directly
curl http://localhost:7700/indexes/items/documents/{item-id}
# Expected: 404 or empty result
```

### 3.6 Search Relevance Sanity Checks

Run these test queries and verify sensible results:

| Query | Expected Results |
|-------|------------------|
| `"dashboard"` | Items with "dashboard" in name/description |
| `"bug fix"` | Items related to bug fixes |
| `"dashbord"` (typo) | Same as "dashboard" (typo tolerance) |
| `"user auth"` | Items about authentication |

**Test Commands**:
```bash
# Basic search
curl -X POST 'http://localhost:7700/indexes/items/search' \
  -H 'Content-Type: application/json' \
  --data '{"q": "dashboard", "limit": 5}'

# Search with filter
curl -X POST 'http://localhost:7700/indexes/items/search' \
  -H 'Content-Type: application/json' \
  --data '{
    "q": "dashboard",
    "filter": "boardId = \"your-board-id\"",
    "limit": 10
  }'

# Typo tolerance test
curl -X POST 'http://localhost:7700/indexes/items/search' \
  -H 'Content-Type: application/json' \
  --data '{"q": "dashbord"}'
```

### 3.7 Search Performance Checks

**Expected Response Times**:
| Operation | Target | Acceptable |
|-----------|--------|------------|
| Simple search | <50ms | <100ms |
| Filtered search | <100ms | <200ms |
| Indexing single doc | <50ms | <100ms |

**Measure Response Time**:
```bash
# Time a search request
time curl -X POST 'http://localhost:7700/indexes/items/search' \
  -H 'Content-Type: application/json' \
  --data '{"q": "test"}'
```

**Via API Endpoint**:
```bash
# Test your search endpoint
time curl 'http://localhost:3001/api/v1/search?query=dashboard&workspaceId=xxx' \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

---

## 4. Logging and Metrics to Add

### 4.1 React Query Cache Metrics

Add this to your QueryClient setup:

```typescript
// frontend/src/lib/queryClient.ts

// Track cache hits/misses
let cacheHits = 0;
let cacheMisses = 0;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // ... existing options
    },
  },
});

// Log cache statistics periodically
if (import.meta.env.DEV) {
  setInterval(() => {
    const cache = queryClient.getQueryCache();
    const queries = cache.getAll();
    
    const fresh = queries.filter(q => !q.isStale()).length;
    const stale = queries.filter(q => q.isStale()).length;
    
    console.log('[QueryCache Stats]', {
      total: queries.length,
      fresh,
      stale,
      hitRatio: cacheHits / (cacheHits + cacheMisses) || 0,
    });
  }, 30000); // Every 30 seconds
}

// Track in query functions
export function trackCacheHit() {
  cacheHits++;
}

export function trackCacheMiss() {
  cacheMisses++;
}
```

### 4.2 Search Query Latency Logging

Add to search service:

```typescript
// backend/src/modules/search/search.service.ts

export async function search(options: SearchOptions): Promise<SearchResult[]> {
  const startTime = Date.now();
  
  try {
    const results = await performSearch(options);
    
    const latency = Date.now() - startTime;
    console.log('[Search] Query completed', {
      query: options.query,
      resultCount: results.length,
      latencyMs: latency,
      filters: { workspaceId: options.workspaceId, boardId: options.boardId },
    });
    
    // Track slow queries
    if (latency > 200) {
      console.warn('[Search] Slow query detected', { latency, query: options.query });
    }
    
    return results;
  } catch (error) {
    console.error('[Search] Query failed', {
      query: options.query,
      error: (error as Error).message,
      latencyMs: Date.now() - startTime,
    });
    throw error;
  }
}
```

### 4.3 Indexing Error Rate Logging

```typescript
// backend/src/modules/search/search.service.ts

let indexingSuccesses = 0;
let indexingFailures = 0;

export async function indexItem(item: SearchableItem): Promise<void> {
  try {
    await itemsIndex.addDocuments([item], { primaryKey: 'id' });
    indexingSuccesses++;
    
    console.log('[Search] Indexed item', { itemId: item.id });
  } catch (error) {
    indexingFailures++;
    
    console.error('[Search] Indexing failed', {
      itemId: item.id,
      error: (error as Error).message,
      errorRate: indexingFailures / (indexingSuccesses + indexingFailures),
    });
  }
}

// Expose metrics endpoint
export function getIndexingMetrics() {
  return {
    successes: indexingSuccesses,
    failures: indexingFailures,
    errorRate: indexingFailures / (indexingSuccesses + indexingFailures) || 0,
  };
}
```

### 4.4 Service Worker Logging

Add to Service Worker:

```javascript
// public/sw.js

// Track cache hits/misses
let cacheHits = 0;
let cacheMisses = 0;
let networkErrors = 0;

async function cacheFirst(request, cacheName) {
  const cachedResponse = await caches.match(request);
  
  if (cachedResponse) {
    cacheHits++;
    console.log('[SW] Cache HIT:', request.url.substring(0, 50));
    return cachedResponse;
  }
  
  cacheMisses++;
  console.log('[SW] Cache MISS:', request.url.substring(0, 50));
  
  try {
    const networkResponse = await fetch(request);
    // ... cache and return
  } catch (error) {
    networkErrors++;
    console.error('[SW] Network error:', error);
    throw error;
  }
}

// Report metrics on message
self.addEventListener('message', (event) => {
  if (event.data?.type === 'GET_SW_METRICS') {
    event.ports[0]?.postMessage({
      cacheHits,
      cacheMisses,
      networkErrors,
      hitRatio: cacheHits / (cacheHits + cacheMisses) || 0,
    });
  }
});
```

**Query metrics from main app**:
```javascript
// In browser console
const channel = new MessageChannel();
channel.port1.onmessage = (e) => console.log('SW Metrics:', e.data);
navigator.serviceWorker.controller.postMessage(
  { type: 'GET_SW_METRICS' },
  [channel.port2]
);
```

---

## 5. Quick Reference Checklist

### React Query Caching ✓
- [ ] Navigate between boards - cached data reused
- [ ] Slow network - stale data shows while fetching
- [ ] Mutations trigger cache invalidation
- [ ] Offline mode shows cached data (within gcTime)

### Service Worker ✓
- [ ] SW shows as "activated" in DevTools
- [ ] Static assets served from ServiceWorker
- [ ] Cache Storage shows expected caches
- [ ] Offline mode serves cached assets
- [ ] Last viewed board cached for offline

### Search ✓
- [ ] Meilisearch health check passes
- [ ] Indexes created with correct settings
- [ ] New items appear in search within 2s
- [ ] Updated items reflect changes in search
- [ ] Deleted items removed from search
- [ ] Typo tolerance works
- [ ] Search response time <100ms

### Metrics ✓
- [ ] Cache hit ratio logged
- [ ] Search latency logged
- [ ] Slow queries warned
- [ ] Indexing errors tracked

---

## 6. Troubleshooting

### Service Worker Not Activating
```javascript
// Force activation
navigator.serviceWorker.getRegistration().then(reg => {
  if (reg.waiting) {
    reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
});
```

### Clear All Caches
```javascript
caches.keys().then(names => {
  names.forEach(name => caches.delete(name));
});
// Then hard refresh
```

### Meilisearch Not Indexing
```bash
# Check tasks for errors
curl http://localhost:7700/tasks?status=failed

# Get task details
curl http://localhost:7700/tasks/{task-uid}
```

### React Query Cache Not Working
```javascript
// Check if queries are cached
const cache = queryClient.getQueryCache();
cache.getAll().forEach(q => {
  console.log(q.queryKey, q.state.status, q.isStale());
});
```
