import { ToolVersionMap, TraceEntry, TraceFeedback } from '../types';

const DB_NAME = 'reposutra-ai-db';
const DB_VERSION = 1;
const TRACES_STORE = 'traces';
const KV_STORE = 'kv';

const LS_THEME_KEY = 'reposutra:theme';
const LS_TOOL_VERSIONS_KEY = 'reposutra:tool-versions';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TRACES_STORE)) {
        db.createObjectStore(TRACES_STORE, { keyPath: 'runId' });
      }
      if (!db.objectStoreNames.contains(KV_STORE)) {
        db.createObjectStore(KV_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

export async function loadAllTraces(): Promise<TraceEntry[]> {
  try {
    const db = await openDb();
    return await new Promise<TraceEntry[]>((resolve, reject) => {
      const tx = db.transaction(TRACES_STORE, 'readonly');
      const req = tx.objectStore(TRACES_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result as TraceEntry[]) ?? [];
        list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveTrace(entry: TraceEntry): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACES_STORE, 'readwrite');
      tx.objectStore(TRACES_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully skip if storage is disabled
  }
}

export async function updateTraceFeedback(
  runId: string,
  feedback: TraceFeedback
): Promise<TraceEntry | null> {
  try {
    const db = await openDb();
    return await new Promise<TraceEntry | null>((resolve, reject) => {
      const tx = db.transaction(TRACES_STORE, 'readwrite');
      const store = tx.objectStore(TRACES_STORE);
      const getReq = store.get(runId);
      getReq.onsuccess = () => {
        const record = getReq.result as TraceEntry | undefined;
        if (!record) {
          resolve(null);
          return;
        }
        const updated: TraceEntry = {
          ...record,
          feedback: { ...feedback, updatedAt: new Date().toISOString() },
        };
        store.put(updated);
        resolve(updated);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    return null;
  }
}

export async function clearAllTraces(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACES_STORE, 'readwrite');
      tx.objectStore(TRACES_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export interface StoredDraftsPayload {
  repoName: string;
  branch: string;
  drafts: Record<string, string>;
  savedAt: string;
}

export async function saveWorkspaceDrafts(payload: StoredDraftsPayload): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).put(payload, `drafts:${payload.repoName}:${payload.branch}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function loadWorkspaceDrafts(
  repoName: string,
  branch: string
): Promise<StoredDraftsPayload | null> {
  try {
    const db = await openDb();
    return await new Promise<StoredDraftsPayload | null>((resolve, reject) => {
      const tx = db.transaction(KV_STORE, 'readonly');
      const req = tx.objectStore(KV_STORE).get(`drafts:${repoName}:${branch}`);
      req.onsuccess = () => resolve((req.result as StoredDraftsPayload | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function loadThemePreference(): 'dark' | 'light' {
  try {
    const value = localStorage.getItem(LS_THEME_KEY);
    return value === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveThemePreference(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(LS_THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadToolVersions(): ToolVersionMap {
  try {
    const raw = localStorage.getItem(LS_TOOL_VERSIONS_KEY);
    if (!raw) {
      return { run_tests: '0.1.0', check_dependency_compatibility: '0.1.0' };
    }
    const parsed = JSON.parse(raw) as Partial<ToolVersionMap>;
    return {
      run_tests: parsed.run_tests === '0.2.0' ? '0.2.0' : '0.1.0',
      check_dependency_compatibility:
        parsed.check_dependency_compatibility === '0.2.0' ? '0.2.0' : '0.1.0',
    };
  } catch {
    return { run_tests: '0.1.0', check_dependency_compatibility: '0.1.0' };
  }
}

export function saveToolVersions(versions: ToolVersionMap): void {
  try {
    localStorage.setItem(LS_TOOL_VERSIONS_KEY, JSON.stringify(versions));
  } catch {
    // Ignore
  }
}
