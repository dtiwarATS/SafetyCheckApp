/**
 * API caching utilities to prevent duplicate requests and improve performance
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
}

interface CacheOptions {
  ttl?: number; // Default TTL in milliseconds
  maxSize?: number; // Maximum number of entries
}

// Global flag to disable caching (set to true to always fetch from DB)
const DISABLE_CACHE = false;

class ApiCache {
  private cache = new Map<string, CacheEntry<any>>();
  private defaultTTL: number;
  private maxSize: number;
  private localStoragePrefix = 'areyousafe_cache_';

  constructor(options: CacheOptions = {}) {
    this.defaultTTL = options.ttl || 5 * 60 * 1000; // 5 minutes default
    this.maxSize = options.maxSize || 100; // 100 entries max
  }

  /**
   * Generate cache key from URL and parameters
   */
  private generateKey(url: string, params?: any): string {
    const paramString = params ? JSON.stringify(params) : '';
    return `${url}${paramString}`;
  }

  /**
   * Check if cache entry is still valid
   */
  private isValid(entry: CacheEntry<any>): boolean {
    return Date.now() - entry.timestamp < entry.ttl;
  }

  /**
   * Check if cache entry exists and is valid (within TTL)
   */
  hasValidCache(url: string, params?: any): boolean {
    if (DISABLE_CACHE) {
      return false;
    }

    const key = this.generateKey(url, params);
    
    // Check memory cache first
    const entry = this.cache.get(key);
    if (entry && this.isValid(entry)) {
      return true;
    }
    
    // Check localStorage
    try {
      const localStorageKey = this.localStoragePrefix + key;
      const stored = localStorage.getItem(localStorageKey);
      if (stored) {
        const storedEntry: CacheEntry<any> = JSON.parse(stored);
        if (this.isValid(storedEntry)) {
          return true;
        }
      }
    } catch (error) {
      // Ignore errors
    }
    
    return false;
  }

  /**
   * Get cached data (checks both memory and localStorage)
   * Both memory cache and localStorage now respect TTL
   */
  get<T>(url: string, params?: any): T | null {
    // If cache is globally disabled, always return null
    if (DISABLE_CACHE) {
      return null;
    }

    const key = this.generateKey(url, params);
    
    // Check memory cache first (TTL applies to memory cache)
    const entry = this.cache.get(key);
    if (entry && this.isValid(entry)) {
      try {
        const ageMs = Date.now() - entry.timestamp;
        console.log(`⏱️ API cache hit: ${url} (age ${ageMs.toFixed(0)}ms)`);
      } catch {}
      return entry.data as T;
    }
    
    // Check localStorage for persistent cache (respect TTL)
    try {
      const localStorageKey = this.localStoragePrefix + key;
      const stored = localStorage.getItem(localStorageKey);
      if (stored) {
        const storedEntry: CacheEntry<T> = JSON.parse(stored);
        // Only return localStorage data if it's still valid (within TTL)
        if (this.isValid(storedEntry)) {
          // Restore to memory cache if still valid
          this.cache.set(key, storedEntry);
          try {
            const ageMs = Date.now() - storedEntry.timestamp;
            console.log(`⏱️ API cache hit (localStorage): ${url} (age ${ageMs.toFixed(0)}ms)`);
          } catch {}
          return storedEntry.data;
        } else {
          // Remove expired entry from localStorage
          localStorage.removeItem(localStorageKey);
        }
      }
    } catch (error) {
      console.warn('Error reading from localStorage:', error);
    }
    
    // Remove expired entry from memory
    if (entry) {
      this.cache.delete(key);
    }
    
    return null;
  }

  /**
   * Set cached data (stores in both memory and localStorage)
   */
  set<T>(url: string, data: T, params?: any, ttl?: number): void {
    const key = this.generateKey(url, params);
    
    // Remove oldest entries if cache is full
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.defaultTTL
    };
    
    // Store in memory cache
    this.cache.set(key, entry);
    
    // Store in localStorage for persistence
    try {
      const localStorageKey = this.localStoragePrefix + key;
      localStorage.setItem(localStorageKey, JSON.stringify(entry));
    } catch (error) {
      console.warn('Error writing to localStorage:', error);
    }
  }

  /**
   * Clear specific cache entry (from both memory and localStorage)
   */
  delete(url: string, params?: any): boolean {
    const key = this.generateKey(url, params);
    
    // Remove from memory cache
    const memoryDeleted = this.cache.delete(key);
    
    // Remove from localStorage
    try {
      const localStorageKey = this.localStoragePrefix + key;
      localStorage.removeItem(localStorageKey);
    } catch (error) {
      console.warn('Error removing from localStorage:', error);
    }
    
    return memoryDeleted;
  }

  /**
   * Clear all cache entries (from both memory and localStorage)
   */
  clear(): void {
    this.cache.clear();
    
    // Clear localStorage entries with our prefix
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.localStoragePrefix)) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      console.warn('Error clearing localStorage:', error);
    }
  }

  /**
   * Clear expired entries from memory cache only
   * localStorage entries persist indefinitely and only get updated with fresh data
   */
  cleanup(): void {
    // Clean memory cache (TTL applies to memory cache)
    for (const [key, entry] of this.cache.entries()) {
      if (!this.isValid(entry)) {
        this.cache.delete(key);
      }
    }
    
    // Only clean corrupted localStorage entries, not expired ones
    // localStorage entries persist indefinitely
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.localStoragePrefix)) {
          const stored = localStorage.getItem(key);
          if (stored) {
            try {
              // Only validate JSON structure, not TTL
              JSON.parse(stored);
            } catch (error) {
              // Remove corrupted entries only
              console.warn(`Removing corrupted cache entry: ${key}`);
              localStorage.removeItem(key);
            }
          }
        }
      });
    } catch (error) {
      console.warn('Error cleaning localStorage:', error);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; maxSize: number; hitRate?: number } {
    return {
      size: this.cache.size,
      maxSize: this.maxSize
    };
  }
}

// Create singleton instance
export const apiCache = new ApiCache({
  ttl: 5 * 60 * 1000, // 5 minutes for most API calls
  maxSize: 100 // Increased size for Teams app
});

/**
 * Request deduplication to prevent multiple identical requests
 */
class RequestDeduplicator {
  private pendingRequests = new Map<string, Promise<any>>();

  /**
   * Execute request only if not already pending
   */
  async deduplicate<T>(
    key: string,
    requestFn: () => Promise<T>
  ): Promise<T> {
    // If request is already pending, return the existing promise
    if (this.pendingRequests.has(key)) {
      return this.pendingRequests.get(key)!;
    }

    // Create new request
    const promise = requestFn().finally(() => {
      // Clean up when request completes
      this.pendingRequests.delete(key);
    });

    this.pendingRequests.set(key, promise);
    return promise;
  }

  /**
   * Clear all pending requests
   */
  clear(): void {
    this.pendingRequests.clear();
  }
}

export const requestDeduplicator = new RequestDeduplicator();

/**
 * Enhanced fetch with caching and deduplication
 */
export const cachedFetch = async <T>(
  url: string,
  params?: any,
  options?: RequestInit & { ttl?: number; skipCache?: boolean }
): Promise<T> => {
  const { ttl, skipCache, ...fetchOptions } = options || {};

  // Check cache first (unless skipCache is true or cache is globally disabled)
  if (!DISABLE_CACHE && !skipCache) {
    const cached = apiCache.get<T>(url, params);
    if (cached !== null) {
      try { console.log(`⏱️ API served from cache: ${url}`); } catch {}
      return cached;
    }
  }

  // Use deduplication to prevent multiple identical requests
  const key = `${url}${JSON.stringify(params || {})}`;
  
  return requestDeduplicator.deduplicate(key, async () => {
    try {
      const _t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const response = await fetch(url, fetchOptions);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      // Check if response has content
      const contentType = response.headers.get('content-type');
      const text = await response.text();
      
      if (!text || text.trim() === '') {
        console.warn('Empty response received from:', url);
        return null;
      }
      
      // Try to parse as JSON only if content-type indicates JSON or if text looks like JSON
      let data;
      if (contentType && contentType.includes('application/json')) {
        try {
          data = JSON.parse(text);
        } catch (parseError) {
          console.error('JSON parse error:', parseError, 'Response text:', text);
          throw new Error(`Invalid JSON response: ${parseError.message}`);
        }
      } else if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
        try {
          data = JSON.parse(text);
        } catch (parseError) {
          console.error('JSON parse error:', parseError, 'Response text:', text);
          throw new Error(`Invalid JSON response: ${parseError.message}`);
        }
      } else {
        // Return text as-is for non-JSON responses
        data = text;
      }
      
      // Cache successful response (unless cache is globally disabled)
      if (!DISABLE_CACHE && !skipCache) {
        apiCache.set(url, data, params, ttl);
      }
      try {
        const _t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        console.log(`⏱️ API fetched: ${url} in ${(_t1 - _t0).toFixed(2)}ms`);
      } catch {}
      return data;
    } catch (error) {
      // Enhanced error logging with more details
      const errorDetails = {
        url,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        name: error instanceof Error ? error.name : typeof error,
        error: error
      };
      console.error('Cached fetch error:', errorDetails);
      throw error;
    }
  });
};

/**
 * Cache invalidation strategies
 */
/** Latest in-flight assistance fetch. Older responses must not replace newer SOS rows. */
let assistanceFetchSeq = 0;

export function beginAssistanceFetch(): number {
  assistanceFetchSeq += 1;
  return assistanceFetchSeq;
}

export function isCurrentAssistanceFetch(id: number): boolean {
  return id === assistanceFetchSeq;
}

/** SOS rows added locally before the list API includes them. */
const pendingSosIds = new Set<string>();
let latestAssistanceRows: any[] = [];

export function prependPendingSos(current: any[] | null | undefined, row: any): any[] {
  const id = String(row?.id ?? "");
  if (id) pendingSosIds.add(id);
  const rest = (Array.isArray(current) ? current : []).filter(
    (item) => String(item?.id) !== id,
  );
  latestAssistanceRows = id ? [row, ...rest] : rest;
  return latestAssistanceRows;
}

/** Keep a just-sent SOS in the list if this response does not contain it yet. */
export function mergeAssistanceRows(fetched: any[]): any[] {
  const rows = Array.isArray(fetched) ? fetched : [];
  const fetchedIds = new Set(rows.map((row) => String(row?.id)));
  pendingSosIds.forEach((id) => {
    if (fetchedIds.has(id)) pendingSosIds.delete(id);
  });
  const pendingRows = latestAssistanceRows.filter(
    (row) => pendingSosIds.has(String(row?.id)) && !fetchedIds.has(String(row?.id)),
  );
  latestAssistanceRows = pendingRows.length > 0 ? [...pendingRows, ...rows] : rows;
  return latestAssistanceRows;
}

export const cacheInvalidation = {
  /**
   * Invalidate all incident-related cache entries
   */
  invalidateIncidents: () => {
    // In a real implementation, you'd track which keys are incident-related
    // For now, we'll clear everything
    apiCache.clear();
  },

  /**
   * Invalidate user-related cache entries
   */
  invalidateUserData: () => {
    apiCache.clear();
  },

  /**
   * Invalidate assistance-related cache entries
   */
  invalidateAssistanceData: () => {
    apiCache.clear();
  },

  /**
   * Invalidate emergency contacts cache
   */
  invalidateEmergencyContacts: () => {
    apiCache.clear();
  }
};

/**
 * Cleanup function to be called on app unmount
 */
export const cleanupCache = (): void => {
  apiCache.clear();
  requestDeduplicator.clear();
};

// Auto-cleanup expired entries from memory cache every 5 minutes
// localStorage entries persist indefinitely
setInterval(() => {
  apiCache.cleanup();
}, 5 * 60 * 1000);
