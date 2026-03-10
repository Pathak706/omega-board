// ============================================================================
// SERVICE WORKER REGISTRATION
// ============================================================================
//
// Register and manage the service worker for offline support.
//
// Key Caveats:
// 1. Cache Invalidation: SW caches can become stale. Always version your SW.
// 2. Update Flow: Users may need to refresh twice to see updates.
// 3. Development: SW can interfere with hot reload - disable in dev.
// 4. HTTPS Required: SW only works on HTTPS (except localhost).
//
// ============================================================================

type ServiceWorkerStatus = 'idle' | 'installing' | 'waiting' | 'active' | 'error';

interface ServiceWorkerState {
  status: ServiceWorkerStatus;
  registration: ServiceWorkerRegistration | null;
  error: Error | null;
}

const state: ServiceWorkerState = {
  status: 'idle',
  registration: null,
  error: null,
};

// ============================================================================
// REGISTRATION
// ============================================================================

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  // Skip in development or if SW not supported
  if (!('serviceWorker' in navigator)) {
    console.log('[SW] Service workers not supported');
    return null;
  }

  // Optional: Skip in development
  if (import.meta.env.DEV && !import.meta.env.VITE_ENABLE_SW) {
    console.log('[SW] Skipping registration in development');
    return null;
  }

  try {
    state.status = 'installing';
    
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });
    
    state.registration = registration;
    
    // Handle different states
    if (registration.installing) {
      console.log('[SW] Installing...');
      trackInstallation(registration.installing);
    } else if (registration.waiting) {
      console.log('[SW] Waiting to activate...');
      state.status = 'waiting';
      notifyUpdateAvailable(registration);
    } else if (registration.active) {
      console.log('[SW] Active');
      state.status = 'active';
    }

    // Listen for updates
    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      if (newWorker) {
        trackInstallation(newWorker);
      }
    });

    // Check for updates periodically (every hour)
    setInterval(() => {
      registration.update();
    }, 60 * 60 * 1000);

    return registration;
  } catch (error) {
    console.error('[SW] Registration failed:', error);
    state.status = 'error';
    state.error = error as Error;
    return null;
  }
}

// ============================================================================
// UPDATE HANDLING
// ============================================================================

function trackInstallation(worker: ServiceWorker) {
  worker.addEventListener('statechange', () => {
    switch (worker.state) {
      case 'installed':
        if (navigator.serviceWorker.controller) {
          // New update available
          state.status = 'waiting';
          notifyUpdateAvailable(state.registration!);
        } else {
          // First install
          console.log('[SW] Installed for first time');
          state.status = 'active';
        }
        break;
      case 'activated':
        console.log('[SW] Activated');
        state.status = 'active';
        break;
      case 'redundant':
        console.log('[SW] Became redundant');
        break;
    }
  });
}

function notifyUpdateAvailable(registration: ServiceWorkerRegistration) {
  // Dispatch custom event that UI can listen to
  window.dispatchEvent(
    new CustomEvent('sw-update-available', {
      detail: { registration },
    })
  );
  
  console.log('[SW] Update available. Refresh to activate.');
}

/**
 * Force the waiting service worker to activate
 * Call this when user clicks "Update Now" button
 */
export function skipWaiting(): void {
  if (state.registration?.waiting) {
    state.registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
}

/**
 * Reload the page to activate new service worker
 */
export function reloadForUpdate(): void {
  skipWaiting();
  
  // Reload once the new SW takes over
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    window.location.reload();
  });
}

// ============================================================================
// CACHE MANAGEMENT
// ============================================================================

/**
 * Send message to service worker
 */
async function sendMessage<T>(message: { type: string; payload?: unknown }): Promise<T> {
  return new Promise((resolve, reject) => {
    if (!navigator.serviceWorker.controller) {
      reject(new Error('No active service worker'));
      return;
    }

    const messageChannel = new MessageChannel();
    
    messageChannel.port1.onmessage = (event) => {
      resolve(event.data);
    };

    navigator.serviceWorker.controller.postMessage(message, [messageChannel.port2]);
  });
}

/**
 * Cache a specific board for offline access
 */
export async function cacheBoardForOffline(boardId: string): Promise<void> {
  if (!navigator.serviceWorker.controller) {
    console.warn('[SW] No active service worker');
    return;
  }

  navigator.serviceWorker.controller.postMessage({
    type: 'CACHE_BOARD',
    payload: { boardId },
  });
  
  console.log('[SW] Requested caching for board:', boardId);
}

/**
 * Clear all service worker caches
 */
export async function clearAllCaches(): Promise<{ success: boolean }> {
  return sendMessage({ type: 'CLEAR_CACHE' });
}

/**
 * Get cache status
 */
export async function getCacheStatus(): Promise<Record<string, number>> {
  return sendMessage({ type: 'GET_CACHE_STATUS' });
}

// ============================================================================
// OFFLINE DETECTION
// ============================================================================

let isOnline = navigator.onLine;

export function getOnlineStatus(): boolean {
  return isOnline;
}

export function setupOnlineListener(callback: (online: boolean) => void): () => void {
  const handleOnline = () => {
    isOnline = true;
    callback(true);
  };

  const handleOffline = () => {
    isOnline = false;
    callback(false);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

// ============================================================================
// REACT HOOK
// ============================================================================

export function getServiceWorkerState(): ServiceWorkerState {
  return { ...state };
}

export default {
  register: registerServiceWorker,
  skipWaiting,
  reloadForUpdate,
  cacheBoardForOffline,
  clearAllCaches,
  getCacheStatus,
  getOnlineStatus,
  setupOnlineListener,
  getState: getServiceWorkerState,
};
