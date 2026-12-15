/**
 * Unified localStorage cache system for better performance
 * Replaces scattered localStorage implementations with a centralized, optimized approach
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
  version?: string; // For cache invalidation
}

interface CacheConfig {
  ttl: number;
  version?: string;
  keyPrefix: string;
}

class LocalStorageCache {
  private configs: Map<string, CacheConfig> = new Map();
  private readonly DEFAULT_PREFIX = 'areyousafe_';

  constructor() {
    // Define cache configurations for different data types
    this.configs.set('userPermissions', {
      ttl: 2 * 24 * 60 * 60 * 1000, // 2 days
      version: '1.0',
      keyPrefix: 'userPerm'
    });

    this.configs.set('userTeamData', {
      ttl: 30 * 60 * 1000, // 30 minutes
      version: '1.0',
      keyPrefix: 'teamData'
    });

    this.configs.set('userPhoneData', {
      ttl: 6 * 60 * 60 * 1000, // 6 hours
      version: '1.0',
      keyPrefix: 'phoneData'
    });

    this.configs.set('tenantUsers', {
      ttl: 60 * 60 * 1000, // 1 hour
      version: '1.0',
      keyPrefix: 'tenantUsers'
    });

    // Location list (Country/City/State/Department) for dropdowns (1 hour)
    this.configs.set('userLocationData', {
      ttl: 60 * 60 * 1000, // 1 hour
      version: '1.0',
      keyPrefix: 'userLoc'
    });

    this.configs.set('teamMembers', {
      ttl: 6 * 60 * 60 * 1000, // 6 hours
      version: '1.0',
      keyPrefix: 'teamMembers'
    });

    this.configs.set('incidentTemplates', {
      ttl: 24 * 60 * 60 * 1000, // 24 hours
      version: '1.0',
      keyPrefix: 'templates'
    });

    // Emergency contacts cached for 6 hours
    this.configs.set('emergencyContacts', {
      ttl: 6 * 60 * 60 * 1000, // 6 hours
      version: '1.0',
      keyPrefix: 'emContacts'
    });

    this.configs.set('uiState', {
      ttl: 7 * 24 * 60 * 60 * 1000, // 7 days
      version: '1.0',
      keyPrefix: 'ui'
    });

    this.configs.set('uiTranslations', {
      ttl: 24 * 60 * 60 * 1000, // 24 hours
      version: '2.2', // v2.2: userConsent row + defaultConsentMessage
      keyPrefix: 'uiTranslations'
    });

    this.configs.set('allLanguages', {
      ttl: 24 * 60 * 60 * 1000, // 24 hours
      version: '4.0', // v4: full NativeName (region) for grey secondary line
      keyPrefix: 'allLangs'
    });
  }

  /**
   * Generate cache key with prefix and parameters
   * Filters out null/undefined values to keep keys consistent and shorter
   */
  private generateKey(type: string, params?: Record<string, any>): string {
    const config = this.configs.get(type);
    if (!config) {
      throw new Error(`Unknown cache type: ${type}`);
    }

    // Filter out null/undefined values to keep keys consistent and shorter
    const filteredParams = params ? Object.fromEntries(
      Object.entries(params).filter(([_, value]) => value != null)
    ) : undefined;

    const paramString = filteredParams ? JSON.stringify(filteredParams) : '';
    return `${this.DEFAULT_PREFIX}${config.keyPrefix}_${paramString}`;
  }

  /**
   * Check if cache entry is still valid
   */
  private isValid<T>(entry: CacheEntry<T>): boolean {
    return Date.now() - entry.timestamp < entry.ttl;
  }

  /**
   * Get cached data - always returns localStorage data if available (ignores TTL)
   * localStorage persists indefinitely and only gets updated with fresh data
   */
  get<T>(type: string, params?: Record<string, any>): T | null {
    try {
      const key = this.generateKey(type, params);
      const stored = localStorage.getItem(key);
      
      if (!stored) return null;

      const entry: CacheEntry<T> = JSON.parse(stored);
      
      // Check version compatibility
      const config = this.configs.get(type);
      if (config?.version && entry.version !== config.version) {
        this.delete(type, params);
        return null;
      }

      // Always return localStorage data if available, regardless of TTL
      // localStorage persists indefinitely and only gets updated with fresh data
      return entry.data;
    } catch (error) {
      console.warn(`Error reading cache for ${type}:`, error);
      return null;
    }
  }

  /**
   * Set cached data
   */
  set<T>(type: string, data: T, params?: Record<string, any>): void {
    try {
      const config = this.configs.get(type);
      if (!config) {
        throw new Error(`Unknown cache type: ${type}`);
      }

      const key = this.generateKey(type, params);
      const entry: CacheEntry<T> = {
        data,
        timestamp: Date.now(),
        ttl: config.ttl,
        version: config.version
      };

      const serialized = JSON.stringify(entry);
      
      // Check if data is too large (localStorage limit is typically 5-10MB)
      const sizeInMB = new Blob([serialized]).size / (1024 * 1024);
      if (sizeInMB > 4) {
        console.warn(`⚠️ Cache entry for ${type} is too large (${sizeInMB.toFixed(2)}MB), skipping localStorage storage`);
        return;
      }

      localStorage.setItem(key, serialized);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        console.warn(`⚠️ localStorage quota exceeded for ${type}, attempting cleanup...`);
        // Try to clear old entries of the same type
        try {
          this.clearType(type);
          // Retry once after cleanup
          const config = this.configs.get(type);
          if (config) {
            const key = this.generateKey(type, params);
            const entry: CacheEntry<T> = {
              data,
              timestamp: Date.now(),
              ttl: config.ttl,
              version: config.version
            };
            localStorage.setItem(key, JSON.stringify(entry));
            console.log(`✅ Successfully cached ${type} after cleanup`);
          }
        } catch (retryError) {
          console.warn(`❌ Failed to cache ${type} even after cleanup:`, retryError);
        }
      } else {
        console.warn(`Error writing cache for ${type}:`, error);
      }
    }
  }

  /**
   * Delete specific cache entry
   */
  delete(type: string, params?: Record<string, any>): boolean {
    try {
      const key = this.generateKey(type, params);
      localStorage.removeItem(key);
      return true;
    } catch (error) {
      console.warn(`Error deleting cache for ${type}:`, error);
      return false;
    }
  }

  /**
   * Clear all cache entries for a specific type
   */
  clearType(type: string): void {
    try {
      const config = this.configs.get(type);
      if (!config) return;

      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(`${this.DEFAULT_PREFIX}${config.keyPrefix}_`)) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      console.warn(`Error clearing cache for ${type}:`, error);
    }
  }

  /**
   * Clear all cache entries
   */
  clearAll(): void {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.DEFAULT_PREFIX)) {
          localStorage.removeItem(key);
        }
      });
    } catch (error) {
      console.warn('Error clearing all cache:', error);
    }
  }

  /**
   * Clean up corrupted entries only (not expired entries)
   * localStorage entries persist indefinitely and only get updated with fresh data
   */
  cleanup(): void {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.DEFAULT_PREFIX)) {
          const stored = localStorage.getItem(key);
          if (stored) {
            try {
              // Only validate JSON structure, not TTL
              // localStorage entries persist indefinitely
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
      console.warn('Error cleaning up cache:', error);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): Record<string, { count: number; totalSize: number }> {
    const stats: Record<string, { count: number; totalSize: number }> = {};
    
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(this.DEFAULT_PREFIX)) {
          const stored = localStorage.getItem(key);
          if (stored) {
            const size = new Blob([stored]).size;
            
            // Determine cache type from key
            for (const [type, config] of this.configs.entries()) {
              if (key.startsWith(`${this.DEFAULT_PREFIX}${config.keyPrefix}_`)) {
                if (!stats[type]) {
                  stats[type] = { count: 0, totalSize: 0 };
                }
                stats[type].count++;
                stats[type].totalSize += size;
                break;
              }
            }
          }
        }
      });
    } catch (error) {
      console.warn('Error getting cache stats:', error);
    }

    return stats;
  }

  /**
   * Preload critical data on app startup
   */
  async preloadCriticalData(userId: string, teamId: string): Promise<{
    userPermissions?: any;
    userTeamData?: any;
    userPhoneData?: any;
    tenantUsers?: any;
  }> {
    const preloadedData: any = {};

    try {
      // Preload user permissions (most critical)
      const userPermissions = this.get('userPermissions', { userId, teamId });
      if (userPermissions) {
        preloadedData.userPermissions = userPermissions;
        console.log('✅ User permissions loaded from cache');
      }

      // Preload user team data (written with userAadObjId; fall back to legacy userId key)
      const userTeamData =
        this.get('userTeamData', { userAadObjId: userId }) ??
        this.get('userTeamData', { userId });
      if (userTeamData) {
        preloadedData.userTeamData = userTeamData;
        console.log('✅ User team data loaded from cache');
      }

      // Preload user phone data
      const userPhoneData = this.get('userPhoneData', { userId, teamId });
      if (userPhoneData) {
        preloadedData.userPhoneData = userPhoneData;
        console.log('✅ User phone data loaded from cache');
      }

      // Preload tenant users
      const tenantUsers = this.get('tenantUsers', { Tenantid: teamId });
      if (tenantUsers) {
        preloadedData.tenantUsers = tenantUsers;
        console.log('✅ Tenant users loaded from cache');
      }

      console.log(`🚀 Preloaded ${Object.keys(preloadedData).length} data types from cache`);
    } catch (error) {
      console.warn('Error preloading critical data:', error);
    }

    return preloadedData;
  }
}

// Create singleton instance
export const localStorageCache = new LocalStorageCache();

// Auto-cleanup corrupted entries every 10 minutes (not expired entries)
// localStorage entries persist indefinitely
setInterval(() => {
  localStorageCache.cleanup();
}, 10 * 60 * 1000);

/**
 * Legacy compatibility functions for existing code
 */
export const legacyLocalStorage = {
  /**
   * Get user permissions (legacy compatibility)
   */
  getUserPermissions: (userId: string, teamId: string) => {
    return localStorageCache.get('userPermissions', { userId, teamId });
  },

  /**
   * Set user permissions (legacy compatibility)
   */
  setUserPermissions: (userId: string, teamId: string, data: any) => {
    localStorageCache.set('userPermissions', data, { userId, teamId });
  },

  /**
   * Get display tour state (legacy compatibility)
   */
  getDisplayTour: () => {
    return localStorageCache.get('uiState', { type: 'displayTour' });
  },

  /**
   * Set display tour state (legacy compatibility)
   */
  setDisplayTour: (value: boolean) => {
    localStorageCache.set('uiState', value, { type: 'displayTour' });
  }
};
