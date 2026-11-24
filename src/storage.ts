import { ObraItem, ReportData } from './types';

const DB_NAME = 'cinter_end_ut_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const KEY_OBRAS = 'obras';
const KEY_REPORT = 'active_report';

export const REPORT_STORAGE_KEY = 'cinter_end_ultrasonido_report_v3';
export const OBRAS_STORAGE_KEY = 'cinter_end_ultrasonido_obras_v1';

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
  });

const idbGet = async <T>(key: string): Promise<T | null> => {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
};

const idbSet = async <T>(key: string, value: T): Promise<boolean> => {
  try {
    const db = await openDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return false;
  }
};

export const loadObrasFromIDB = (): Promise<ObraItem[] | null> =>
  idbGet<ObraItem[]>(KEY_OBRAS);

export const loadReportFromIDB = (): Promise<ReportData | null> =>
  idbGet<ReportData>(KEY_REPORT);

export const persistObras = async (obras: ObraItem[]): Promise<boolean> => {
  let lsOk = false;
  try {
    localStorage.setItem(OBRAS_STORAGE_KEY, JSON.stringify(obras));
    lsOk = true;
  } catch (err) {
    try {
      localStorage.removeItem(OBRAS_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    console.warn('localStorage quota exceeded for obras, persisted in IndexedDB:', err);
  }
  const idbOk = await idbSet(KEY_OBRAS, obras);
  return lsOk || idbOk;
};

export const persistReport = async (report: ReportData): Promise<boolean> => {
  let lsOk = false;
  try {
    localStorage.setItem(REPORT_STORAGE_KEY, JSON.stringify(report));
    lsOk = true;
  } catch (err) {
    try {
      localStorage.removeItem(REPORT_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    console.warn('localStorage quota exceeded for report, persisted in IndexedDB:', err);
  }
  const idbOk = await idbSet(KEY_REPORT, report);
  return lsOk || idbOk;
};
