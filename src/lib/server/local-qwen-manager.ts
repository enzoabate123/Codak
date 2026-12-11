import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawn } from 'child_process';

export type LocalLlmRuntimeStatus = 'stopped' | 'starting' | 'running' | 'error';

export interface LocalLlmStatusSnapshot {
  status: LocalLlmRuntimeStatus;
  isLocal: boolean;
  baseUrl: string;
  model: string;
  pid: number | null;
  managedByCodak: boolean;
  startedAt: string | null;
  lastError: string | null;
}

interface PersistedRuntimeState {
  pid: number;
  port: number;
  model: string;
  startedAt: string;
  managedByCodak: boolean;
}

interface ManagerGlobalState {
  startingPromise: Promise<LocalLlmStatusSnapshot> | null;
  status: LocalLlmRuntimeStatus;
  pid: number | null;
  managedByCodak: boolean;
  startedAt: string | null;
  lastError: string | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __codakLocalQwenManager: ManagerGlobalState | undefined;
}

const DATA_DIR = path.join(process.cwd(), 'src', 'data', 'compendium');
const RUNTIME_STATE_FILE = path.join(DATA_DIR, '.qwen-runtime.json');
const SERVER_LOG_FILE = path.join(DATA_DIR, '.qwen-server.log');

function getGlobalState(): ManagerGlobalState {
  if (!globalThis.__codakLocalQwenManager) {
    const persisted = readPersistedState();
    globalThis.__codakLocalQwenManager = {
      startingPromise: null,
      status: 'stopped',
      pid: persisted?.pid ?? null,
      managedByCodak: persisted?.managedByCodak ?? false,
      startedAt: persisted?.startedAt ?? null,
      lastError: null,
    };
  }
  return globalThis.__codakLocalQwenManager;
}

function getHermesRoot(): string {
  if (process.env.HERMES_HOME) return process.env.HERMES_HOME;
  if (process.platform === 'win32') {
    return path.join(os.homedir(), 'AppData', 'Local', 'hermes');
  }
  return path.join(os.homedir(), '.hermes');
}

export function getResolvedLlmBaseUrl(): string {
  return (process.env.CODAK_LLM_BASE_URL || 'http://127.0.0.1:18434/v1').replace(/\/+$/, '');
}

export function getResolvedLlmModel(): string {
  return process.env.CODAK_LLM_MODEL || 'Qwen3.5-9B-Q4_K_M';
}

export function getResolvedLlmApiKey(): string {
  if (process.env.CODAK_LLM_API_KEY) return process.env.CODAK_LLM_API_KEY;
  try {
    const keyFile = path.join(getHermesRoot(), 'runtimes', 'llamacpp', '.api_key');
    if (fs.existsSync(keyFile)) {
      const key = fs.readFileSync(keyFile, 'utf-8').trim();
      if (key) return key;
    }
  } catch {
    // fallback below
  }
  return 'local-qwen';
}

export function isLocalLlmUrl(baseUrl: string): boolean {
  try {
    const u = new URL(baseUrl);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '::1';
  } catch {
    return false;
  }
}

function getPortFromBaseUrl(baseUrl: string): number {
  try {
    const u = new URL(baseUrl);
    if (u.port) return Number(u.port);
    return u.protocol === 'https:' ? 443 : 80;
  } catch {
    return 18434;
  }
}

function getOriginFromBaseUrl(baseUrl: string): string {
  try {
    const u = new URL(baseUrl);
    return u.origin;
  } catch {
    return 'http://127.0.0.1:18434';
  }
}

function readPersistedState(): PersistedRuntimeState | null {
  try {
    if (!fs.existsSync(RUNTIME_STATE_FILE)) return null;
    return JSON.parse(fs.readFileSync(RUNTIME_STATE_FILE, 'utf-8')) as PersistedRuntimeState;
  } catch {
    return null;
  }
}

function writePersistedState(state: PersistedRuntimeState | null): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!state) {
      if (fs.existsSync(RUNTIME_STATE_FILE)) fs.unlinkSync(RUNTIME_STATE_FILE);
      return;
    }
    fs.writeFileSync(RUNTIME_STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // best-effort persistence
  }
}

function resolveLlamaServerBinary(): string {
  if (process.env.CODAK_LLAMA_BIN && fs.existsSync(process.env.CODAK_LLAMA_BIN)) {
    return process.env.CODAK_LLAMA_BIN;
  }
  const hermesRoot = getHermesRoot();
  // 1. Check Hermes runtime server.json executable hint
  try {
    const serverJsonPath = path.join(hermesRoot, 'runtimes', 'llamacpp', 'server.json');
    if (fs.existsSync(serverJsonPath)) {
      const parsed = JSON.parse(fs.readFileSync(serverJsonPath, 'utf-8')) as { executable?: string };
      if (parsed.executable && fs.existsSync(parsed.executable)) {
        return parsed.executable;
      }
    }
  } catch {
    // continue scanning
  }
  // 2. Scan Hermes tools directory for llamacpp-*
  try {
    const toolsDir = path.join(hermesRoot, 'tools');
    if (fs.existsSync(toolsDir)) {
      const entries = fs.readdirSync(toolsDir).filter((d) => d.startsWith('llamacpp-'));
      const binName = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
      for (const dir of entries) {
        const candidate = path.join(toolsDir, dir, binName);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  } catch {
    // fall through
  }
  throw new Error('Binario llama-server nao encontrado. Configure CODAK_LLAMA_BIN no .env.local.');
}

function resolveModelPath(): string {
  if (process.env.CODAK_QWEN_MODEL_PATH && fs.existsSync(process.env.CODAK_QWEN_MODEL_PATH)) {
    return process.env.CODAK_QWEN_MODEL_PATH;
  }
  const hermesRoot = getHermesRoot();
  const modelName = getResolvedLlmModel();
  const direct = path.join(
    hermesRoot,
    'models',
    modelName.endsWith('.gguf') ? modelName : `${modelName}.gguf`
  );
  if (fs.existsSync(direct)) return direct;

  const fallback = path.join(hermesRoot, 'models', 'Qwen3.5-9B-Q4_K_M.gguf');
  if (fs.existsSync(fallback)) return fallback;

  throw new Error(`Modelo GGUF nao encontrado em ${direct}. Configure CODAK_QWEN_MODEL_PATH.`);
}

async function probeServerHealth(baseUrl: string, apiKey: string): Promise<'ready' | 'loading' | 'down'> {
  const origin = getOriginFromBaseUrl(baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${origin}/health`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (res.status === 200) return 'ready';
    if (res.status === 503) return 'loading';
    // Some OpenAI-compatible servers don't implement /health; try /v1/models
    const modelsRes = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (modelsRes.ok) return 'ready';
    return 'down';
  } catch {
    return 'down';
  } finally {
    clearTimeout(timer);
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function findLlamaPidOnPortWindows(port: number): number | null {
  try {
    const netstatOut = execFileSync('netstat', ['-ano'], { encoding: 'utf-8', windowsHide: true });
    const regex = new RegExp(`:${port}\s+\S+\s+LISTENING\s+(\d+)`, 'i');
    for (const line of netstatOut.split(/\r?\n/)) {
      const m = line.match(regex);
      if (m) {
        const pid = Number(m[1]);
        if (!Number.isFinite(pid) || pid <= 0) continue;
        // Safety check: confirm process is llama-server.exe before touching it
        const taskOut = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
          encoding: 'utf-8',
          windowsHide: true,
        });
        if (taskOut.toLowerCase().includes('llama-server')) {
          return pid;
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function killProcessTree(pid: number): void {
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch {
      // process may already be gone
    }
  } else {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // ignore
    }
  }
}

export async function getLocalQwenStatus(): Promise<LocalLlmStatusSnapshot> {
  const baseUrl = getResolvedLlmBaseUrl();
  const model = getResolvedLlmModel();
  const apiKey = getResolvedLlmApiKey();
  const isLocal = isLocalLlmUrl(baseUrl);
  const state = getGlobalState();

  if (!isLocal) {
    return {
      status: 'running',
      isLocal: false,
      baseUrl,
      model,
      pid: null,
      managedByCodak: false,
      startedAt: null,
      lastError: null,
    };
  }

  const health = await probeServerHealth(baseUrl, apiKey);
  if (health === 'ready') {
    state.status = 'running';
    state.lastError = null;
    if (state.pid && !isProcessAlive(state.pid)) {
      state.pid = null;
      state.managedByCodak = false;
    }
    if (!state.pid && process.platform === 'win32') {
      const discovered = findLlamaPidOnPortWindows(getPortFromBaseUrl(baseUrl));
      if (discovered) state.pid = discovered;
    }
  } else if (health === 'loading' || state.startingPromise) {
    state.status = 'starting';
  } else {
    state.status = state.lastError ? 'error' : 'stopped';
    if (state.pid && !isProcessAlive(state.pid)) {
      state.pid = null;
      state.managedByCodak = false;
      state.startedAt = null;
      writePersistedState(null);
    }
  }

  return {
    status: state.status,
    isLocal: true,
    baseUrl,
    model,
    pid: state.pid,
    managedByCodak: state.managedByCodak,
    startedAt: state.startedAt,
    lastError: state.lastError,
  };
}

export async function ensureLocalQwenRunning(): Promise<LocalLlmStatusSnapshot> {
  const baseUrl = getResolvedLlmBaseUrl();
  const model = getResolvedLlmModel();
  const apiKey = getResolvedLlmApiKey();
  const state = getGlobalState();

  if (!isLocalLlmUrl(baseUrl)) {
    return getLocalQwenStatus();
  }

  const existingHealth = await probeServerHealth(baseUrl, apiKey);
  if (existingHealth === 'ready') {
    return getLocalQwenStatus();
  }

  if (state.startingPromise) {
    return state.startingPromise;
  }

  state.status = 'starting';
  state.lastError = null;

  const boot = (async (): Promise<LocalLlmStatusSnapshot> => {
    try {
      const port = getPortFromBaseUrl(baseUrl);
      const binPath = resolveLlamaServerBinary();
      const modelPath = resolveModelPath();
      const ctxSize = process.env.CODAK_QWEN_CTX_SIZE || '8192';

      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const logFd = fs.openSync(SERVER_LOG_FILE, 'a');
      fs.writeSync(
        logFd,
        `\n=== CODAK QWEN AUTO-START ${new Date().toISOString()} ===\n`
      );

      const args = [
        '--host', '127.0.0.1',
        '--port', String(port),
        '--model', modelPath,
        '--alias', model,
        '--ctx-size', ctxSize,
        '--batch-size', '512',
        '--ubatch-size', '512',
        '--cache-type-k', 'q8_0',
        '--cache-type-v', 'q8_0',
        '--flash-attn', 'on',
        '--jinja',
        '--no-ui',
        '--api-key', apiKey,
      ];

      const child = spawn(binPath, args, {
        detached: true,
        stdio: ['ignore', logFd, logFd],
        windowsHide: true,
      });
      child.unref();
      fs.closeSync(logFd);

      if (!child.pid) {
        throw new Error('Falha ao iniciar processo llama-server (PID indefinido).');
      }

      const startedAt = new Date().toISOString();
      state.pid = child.pid;
      state.managedByCodak = true;
      state.startedAt = startedAt;
      writePersistedState({
        pid: child.pid,
        port,
        model,
        startedAt,
        managedByCodak: true,
      });

      // Wait until /health returns 200 (model loaded in GPU/RAM)
      const deadline = Date.now() + 90_000;
      while (Date.now() < deadline) {
        if (!state.startingPromise) {
          // Stopped manually while booting
          throw new Error('Inicializacao do Qwen cancelada manualmente.');
        }
        if (!isProcessAlive(child.pid)) {
          throw new Error(
            'llama-server encerrou durante a inicializacao. Verifique src/data/compendium/.qwen-server.log.'
          );
        }
        const health = await probeServerHealth(baseUrl, apiKey);
        if (health === 'ready') {
          state.status = 'running';
          state.lastError = null;
          return getLocalQwenStatus();
        }
        await new Promise((r) => setTimeout(r, 600));
      }

      throw new Error('Timeout (90s) aguardando Qwen local carregar o modelo.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido ao subir Qwen local';
      state.status = 'error';
      state.lastError = msg;
      throw err;
    } finally {
      state.startingPromise = null;
    }
  })();

  state.startingPromise = boot;
  return boot;
}

export async function stopLocalQwen(): Promise<{
  stopped: boolean;
  killedPid: number | null;
  snapshot: LocalLlmStatusSnapshot;
}> {
  const baseUrl = getResolvedLlmBaseUrl();
  const port = getPortFromBaseUrl(baseUrl);
  const state = getGlobalState();

  state.startingPromise = null;
  let targetPid = state.pid;

  if (!targetPid && process.platform === 'win32') {
    targetPid = findLlamaPidOnPortWindows(port);
  }

  let killedPid: number | null = null;
  if (targetPid) {
    killProcessTree(targetPid);
    killedPid = targetPid;
  }

  // Double-check if another llama-server child is still holding the port
  if (process.platform === 'win32') {
    await new Promise((r) => setTimeout(r, 350));
    const remainingPid = findLlamaPidOnPortWindows(port);
    if (remainingPid) {
      killProcessTree(remainingPid);
      killedPid = remainingPid;
    }
  }

  state.pid = null;
  state.managedByCodak = false;
  state.startedAt = null;
  state.status = 'stopped';
  state.lastError = null;
  writePersistedState(null);

  const snapshot = await getLocalQwenStatus();
  return {
    stopped: snapshot.status === 'stopped',
    killedPid,
    snapshot,
  };
}
