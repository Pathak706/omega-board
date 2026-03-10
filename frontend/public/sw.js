// ============================================================================
// SERVICE WORKER - Offline Support and Caching
// ============================================================================
//
// Caching Strategy:
// 1. Static assets: Cache-first (CSS, JS, images)
// 2. API responses: Network-first with cache fallback
// 3. Last viewed board: Stored for offline read-only access
//
// ============================================================================

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `static-${CACHE_VERSION}`;
const DYNAMIC_CACHE = `dynamic-${CACHE_VERSION}`;
const BOARD_CACHE = `board-${CACHE_VERSION}`;

// Static assets to pre-cache
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
];

// API routes that should be cached
const CACHEABLE_API_ROUTES = [
  '/api/v1/boards/',
  '/api/v1/workspaces/',
];

// ============================================================================
// INSTALL - Pre-cache static assets
// ============================================================================

self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('[SW] Pre-caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        // Skip waiting to activate immediately
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[SW] Pre-cache failed:', error);
      })
  );
});

// ============================================================================
// ACTIVATE - Clean up old caches
// ============================================================================

self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => {
              // Delete old version caches
              return name.startsWith('static-') && name !== STATIC_CACHE ||
                     name.startsWith('dynamic-') && name !== DYNAMIC_CACHE ||
                     name.startsWith('board-') && name !== BOARD_CACHE;
            })
            .map((name) => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => {
        // Take control of all clients immediately
        return self.clients.claim();
      })
  );
});

// ============================================================================
// FETCH - Handle requests with caching strategies
// ============================================================================

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip chrome-extension and other non-http(s) requests
  if (!url.protocol.startsWith('http')) {
    return;
  }

  // Handle different request types
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  } else if (isAPIRequest(url)) {
    event.respondWith(networkFirstWithCache(request, DYNAMIC_CACHE));
  } else if (isBoardRequest(url)) {
    event.respondWith(networkFirstWithBoardCache(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function isStaticAsset(url) {
  const staticExtensions = ['.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.woff', '.woff2', '.ico'];
  return staticExtensions.some((ext) => url.pathname.endsWith(ext));
}

function isAPIRequest(url) {
  return url.pathname.startsWith('/api/');
}

function isBoardRequest(url) {
  return url.pathname.match(/^\/api\/v1\/boards\/[^/]+$/);
}

// ============================================================================
// CACHING STRATEGIES
// ============================================================================

/**
 * Cache-first strategy
 * Best for: Static assets that rarely change
 */
async function cacheFirst(request, cacheName) {
  const cachedResponse = await caches.match(request);
  
  if (cachedResponse) {
    // Return cached version, but update cache in background
    updateCache(request, cacheName);
    return cachedResponse;
  }
  
  // Fetch from network and cache
  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (error) {
    console.error('[SW] Cache-first fetch failed:', error);
    return new Response('Offline', { status: 503 });
  }
}

/**
 * Network-first with cache fallback
 * Best for: API responses that need freshness but can work offline
 */
async function networkFirstWithCache(request, cacheName) {
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache successful responses
      const cache = await caches.open(cacheName);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    // Network failed, try cache
    console.log('[SW] Network failed, trying cache:', request.url);
    const cachedResponse = await caches.match(request);
    
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // No cache, return offline response
    return new Response(
      JSON.stringify({ error: 'Offline', message: 'No cached data available' }),
      { 
        status: 503, 
        headers: { 'Content-Type': 'application/json' } 
      }
    );
  }
}

/**
 * Network-first strategy for board data
 * Caches the last viewed board for offline access
 */
async function networkFirstWithBoardCache(request) {
  try {
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // Cache this board as "last viewed"
      const cache = await caches.open(BOARD_CACHE);
      
      // Store with a special key for "last board"
      cache.put(request, networkResponse.clone());
      cache.put('last-viewed-board', networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.log('[SW] Network failed for board, trying cache');
    
    // Try exact match first
    let cachedResponse = await caches.match(request);
    
    if (!cachedResponse) {
      // Try last viewed board
      const cache = await caches.open(BOARD_CACHE);
      cachedResponse = await cache.match('last-viewed-board');
    }
    
    if (cachedResponse) {
      // Add header to indicate offline data
      const headers = new Headers(cachedResponse.headers);
      headers.set('X-From-Cache', 'true');
      headers.set('X-Cache-Time', new Date().toISOString());
      
      return new Response(cachedResponse.body, {
        status: cachedResponse.status,
        headers,
      });
    }
    
    return new Response(
      JSON.stringify({ 
        error: 'Offline', 
        message: 'Board data not available offline' 
      }),
      { 
        status: 503, 
        headers: { 'Content-Type': 'application/json' } 
      }
    );
  }
}

/**
 * Network-first without caching
 * Best for: Dynamic content that shouldn't be cached
 */
async function networkFirst(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    return new Response('Offline', { status: 503 });
  }
}

/**
 * Update cache in background
 */
async function updateCache(request, cacheName) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, networkResponse);
    }
  } catch (error) {
    // Silently fail - we already have cached version
  }
}

// ============================================================================
// MESSAGE HANDLING - Communication with main app
// ============================================================================

self.addEventListener('message', (event) => {
  const { type, payload } = event.data || {};

  switch (type) {
    case 'CACHE_BOARD':
      // Manually cache a specific board
      cacheBoardData(payload.boardId);
      break;
      
    case 'CLEAR_CACHE':
      // Clear all caches
      clearAllCaches().then(() => {
        event.ports[0]?.postMessage({ success: true });
      });
      break;
      
    case 'GET_CACHE_STATUS':
      // Return cache status
      getCacheStatus().then((status) => {
        event.ports[0]?.postMessage(status);
      });
      break;
  }
});

async function cacheBoardData(boardId) {
  try {
    const response = await fetch(`/api/v1/boards/${boardId}`);
    if (response.ok) {
      const cache = await caches.open(BOARD_CACHE);
      cache.put(`/api/v1/boards/${boardId}`, response.clone());
      cache.put('last-viewed-board', response);
      console.log('[SW] Board cached for offline:', boardId);
    }
  } catch (error) {
    console.error('[SW] Failed to cache board:', error);
  }
}

async function clearAllCaches() {
  const cacheNames = await caches.keys();
  await Promise.all(cacheNames.map((name) => caches.delete(name)));
  console.log('[SW] All caches cleared');
}

async function getCacheStatus() {
  const cacheNames = await caches.keys();
  const status = {};
  
  for (const name of cacheNames) {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    status[name] = keys.length;
  }
  
  return status;
}
