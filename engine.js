import * as webllm from "./vendor/webllm/index.js";
import { logTerm } from './logger.js';
import { loadGeneralTrainingCorpus, getCorpus } from './rag.js';
import { warmupEngineContext } from './chat.js';

console.log("[Module Loaded] engine.js | Functions: bootRagOnly, bootRobEngine, getEngine, isEngineBooting");

let engine = null;
let isBooting = false;
let corpusLoaded = false;
const selectedModel = "Qwen2-0.5B-Instruct-q4f16_1-MLC";

const appConfig = {
    model_list: [
        {
            model: "https://dmitrii-zavalin-deployments.github.io/eTutor/vendor/qwen2-0.5b/",
            model_id: selectedModel,
            model_lib: "https://dmitrii-zavalin-deployments.github.io/eTutor/vendor/webllm/Qwen2-0.5B-Instruct-q4f16_1_cs1k-webgpu.wasm"
        }
    ]
};

async function ensureCorpusLoaded() {
    const existing = getCorpus();
    if (corpusLoaded && existing && existing.length > 0) {
        return;
    }
    await loadGeneralTrainingCorpus();
    corpusLoaded = true;
}

export async function bootRagOnly() {
    const history = document.getElementById('chat-history');
    const inputField = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const statusBadge = document.getElementById('engine-status-badge');

    if (engine) {
        if (statusBadge) {
            statusBadge.className = "status-badge running";
            statusBadge.innerText = "🟢 Engine Running (RAG Bypass)";
        }
        if (inputField) inputField.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        return;
    }

    if (statusBadge) {
        statusBadge.className = "status-badge active";
        statusBadge.innerText = "🔒 RAG Bypass Mode (No LLM)";
    }

    logTerm("🔒 [engine.js -> bootRagOnly] Starting corpus-only boot (skipping Qwen download)...");
    await ensureCorpusLoaded();

    if (history) {
        history.innerHTML = `<div class="chat-msg chat-etutor"><b>eTutor:</b> Strict Verbatim RAG Bypass is active. Queries return matching sentences from <code>general_training/</code> without downloading Qwen. Uncheck Bypass to load the WebGPU LLM.</div>`;
        history.scrollTop = history.scrollHeight;
    }

    if (inputField) {
        inputField.disabled = false;
        inputField.placeholder = "Type a query to match against general_training/...";
    }
    if (sendBtn) sendBtn.disabled = false;

    logTerm("🔒 RAG-only mode ready. Zero WebGPU model weights downloaded.");
}

export async function bootRobEngine() {
    if (isBooting) return engine;
    isBooting = true;

    const history = document.getElementById('chat-history');
    const inputField = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const statusBadge = document.getElementById('engine-status-badge');

    if (inputField) inputField.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    if (statusBadge) {
        statusBadge.className = "status-badge loading";
        statusBadge.innerText = "⏳ Engine Booting...";
    }

    logTerm("🚀 [engine.js -> bootRobEngine] Boot sequence initiated...");
    await ensureCorpusLoaded();

    if (engine) {
        logTerm("🧹 Unloading previous WebGPU engine instance...");
        try { await engine.unload(); } catch (e) {}
        engine = null;
    }

    logTerm(`⚡ Initializing local WebGPU engine for model: ${selectedModel}`);
    if (history) {
        history.innerHTML += `<div class="chat-msg chat-etutor"><b>eTutor:</b> Initializing local WebGPU engine... Please wait.</div>`;
        history.scrollTop = history.scrollHeight;
    }

    try {
        if (!webllm || !webllm.CreateMLCEngine) {
            throw new Error("Local WebLLM module failed to load from ./vendor/webllm/index.js.");
        }

        // Pre-flight check for desktop-grade WebGPU workgroup storage support
        if (navigator.gpu) {
            const adapter = await navigator.gpu.requestAdapter();

            if (!adapter) {
                throw new Error("WebGPU adapter unavailable. Please restart the browser or check if hardware acceleration is enabled in your browser.");
            }

            if (adapter.limits && adapter.limits.maxComputeWorkgroupStorageSize < 32768) {
                throw new Error(`Unsupported device: Constrained GPU detected (workgroup storage limit: ${adapter.limits.maxComputeWorkgroupStorageSize} bytes). Recommended device to run: desktop computer or laptop with Microsoft Windows (Desktop WebGPU 32KB+ required).`);
            }
        } else {
            throw new Error("Unsupported device: WebGPU is not supported in this browser environment. Recommended device to run: desktop computer or laptop with Microsoft Windows.");
        }

        engine = await webllm.CreateMLCEngine(selectedModel, {
            appConfig: appConfig,
            initProgressCallback: async (progress) => {
                const pct = Math.round(progress.progress * 100);
                logTerm(`⚡ WebGPU Loading [${pct}%]: ${progress.text}`);

                if (progress.text && progress.text.includes("Finish loading on WebGPU")) {
                    logTerm("⚡ WebGPU engine finished loading reported by progress callback.");
                }
            }
        });

        // --- SILENT PIPELINE WARM-UP PASSING ENGINE EXPLICITLY ---
        logTerm("🔥 Executing WebGPU pipeline warm-up sequence...");
        await warmupEngineContext(engine);

        if (history) {
            history.innerHTML += `<div class="chat-msg chat-etutor"><b>eTutor:</b> Autonomous local intelligence &amp; client-side knowledge base are ready. How can I assist you today?</div>`;
            history.scrollTop = history.scrollHeight;
        }

        if (inputField) {
            inputField.disabled = false;
            inputField.placeholder = "Type a message to eTutor...";
        }
        if (sendBtn) sendBtn.disabled = false;

        if (statusBadge) {
            statusBadge.className = "status-badge running";
            statusBadge.innerText = "🟢 Engine Running";
        }
        logTerm("🟢 eTutor is fully online with active client-side RAG!");
        isBooting = false;
        return engine;

    } catch (err) {
        logTerm(`🔴 CRITICAL WebGPU Error: ${err.message}`);
        if (history) {
            history.innerHTML += `<div class="chat-msg chat-etutor" style="color: #a61c1c;"><b>eTutor:</b> WebGPU Error: ${err.message}.</div>`;
            history.scrollTop = history.scrollHeight;
        }
        if (statusBadge) {
            statusBadge.className = "status-badge error";
            statusBadge.innerText = "🔴 Boot Failed";
        }

        // Keep RAG Bypass usable if the user re-checks Bypass after a failed Qwen boot
        const bypassCheckbox = document.getElementById('toggle-verbatim-bypass');
        if (bypassCheckbox && bypassCheckbox.checked) {
            if (inputField) {
                inputField.disabled = false;
                inputField.placeholder = "Type a query to match against general_training/...";
            }
            if (sendBtn) sendBtn.disabled = false;
        }

        isBooting = false;
        return null;
    }
}

export function getEngine() {
    return engine;
}

export function isEngineBooting() {
    return isBooting;
}
