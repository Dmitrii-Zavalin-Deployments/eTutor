import { logTerm } from './logger.js';

console.log("[Module Loaded] cache.js | Functions: purgeStorageOnly, wipeWebGPUCache");

function isModelCacheKey(name = "") {
    const lower = String(name).toLowerCase();
    return (
        lower.includes("webllm") ||
        lower.includes("mlc") ||
        lower.includes("qwen") ||
        lower.includes("wasm")
    );
}

async function clearStorage({ includeModelCache = false } = {}) {
    const modeLabel = includeModelCache ? "FULL (including WebLLM/MLC)" : "SELECTIVE (preserving WebLLM/MLC)";
    logTerm(`🧹 [cache.js -> clearStorage] Storage cleanup mode: ${modeLabel}...`);

    // 1. Clear LocalStorage and SessionStorage
    try {
        localStorage.clear();
        sessionStorage.clear();
        logTerm("🗑 Cleared LocalStorage & SessionStorage.");
    } catch (e) {
        logTerm(`⚠ Error clearing Web Storage: ${e.message}`);
    }

    // 2. Clear Cache Storage
    try {
        if ('caches' in window) {
            const cacheKeys = await caches.keys();
            for (const key of cacheKeys) {
                if (!includeModelCache && isModelCacheKey(key)) {
                    logTerm(`💾 Preserved model CacheStorage entry: ${key}`);
                    continue;
                }
                await caches.delete(key);
                logTerm(`🗑 Deleted CacheStorage entry: ${key}`);
            }
        }
    } catch (e) {
        logTerm(`⚠ Error clearing CacheStorage: ${e.message}`);
    }

    // 3. Purge IndexedDB Databases
    try {
        if (window.indexedDB && indexedDB.databases) {
            const dbs = await indexedDB.databases();
            for (const db of dbs) {
                if (!db.name) continue;
                if (!includeModelCache && isModelCacheKey(db.name)) {
                    logTerm(`💾 Preserved model IndexedDB database: ${db.name}`);
                    continue;
                }
                indexedDB.deleteDatabase(db.name);
                logTerm(`🗑 Deleted IndexedDB database: ${db.name}`);
            }
        } else if (includeModelCache) {
            indexedDB.deleteDatabase("webllm/");
            indexedDB.deleteDatabase("mlc-chat");
            indexedDB.deleteDatabase("webllm/model");
            indexedDB.deleteDatabase("webllm/wasm");
        }
    } catch (e) {
        logTerm(`⚠ Error wiping IndexedDB: ${e.message}`);
    }

    logTerm("✅ Storage cleanup complete.");
}

export async function purgeStorageOnly() {
    logTerm("🧹 [cache.js -> purgeStorageOnly] Executing automatic pre-boot storage cleanup...");
    await clearStorage({ includeModelCache: false });
}

export async function wipeWebGPUCache() {
    // Lock down input field and send button immediately
    const inputField = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const engineBadge = document.getElementById('engine-status-badge');
    const ragBadge = document.getElementById('rag-status');

    if (inputField) {
        inputField.disabled = true;
        inputField.placeholder = "Clearing application cache & restarting eTutor AI...";
    }
    if (sendBtn) {
        sendBtn.disabled = true;
    }
    if (engineBadge) {
        engineBadge.className = "status-badge error";
        engineBadge.innerText = "🧹 Purging Storage...";
    }
    if (ragBadge) {
        ragBadge.className = "status-badge error";
        ragBadge.innerText = "🧹 Purging Storage...";
    }

    logTerm("🧹 [cache.js -> wipeWebGPUCache] User initiated full storage purge. Locking UI...");

    await clearStorage({ includeModelCache: true });
    logTerm("🔄 Storage purged. Reloading page...");
    setTimeout(() => window.location.reload(), 1000);
}
