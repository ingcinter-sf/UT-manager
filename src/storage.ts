import { ObraItem, ReportData, SoldadorManualRecord, SoldadorOption } from './types';

const DB_NAME = 'cinter_end_ut_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const KEY_OBRAS = 'obras';
const KEY_OBRAS_BACKUP = 'obras_backup';
const KEY_OBRAS_META = 'obras_meta';
const KEY_REPORT = 'active_report';
const KEY_REPORT_META = 'active_report_meta';
const KEY_SOLDADORES_CUSTOM = 'soldadores_custom';
const KEY_SOLDADORES_CUSTOM_META = 'soldadores_custom_meta';
const KEY_SOLDADORES_REMOVED = 'soldadores_removed';
const KEY_SOLDADORES_REMOVED_META = 'soldadores_removed_meta';
const KEY_SOLDADOR_RECORDS = 'soldador_manual_records';
const KEY_SOLDADOR_RECORDS_META = 'soldador_manual_records_meta';

export const REPORT_STORAGE_KEY = 'cinter_end_ultrasonido_report_v3';
export const REPORT_META_STORAGE_KEY = 'cinter_end_ultrasonido_report_meta_v1';
export const OBRAS_STORAGE_KEY = 'cinter_end_ultrasonido_obras_v1';
export const OBRAS_BACKUP_STORAGE_KEY = 'cinter_end_ultrasonido_obras_backup_v1';
export const OBRAS_META_STORAGE_KEY = 'cinter_end_ultrasonido_obras_meta_v1';
export const SOLDADORES_CUSTOM_STORAGE_KEY = 'cinter_end_ultrasonido_soldadores_custom_v1';
export const SOLDADORES_CUSTOM_META_STORAGE_KEY = 'cinter_end_ultrasonido_soldadores_custom_meta_v1';
export const SOLDADORES_REMOVED_STORAGE_KEY = 'cinter_end_ultrasonido_soldadores_removed_v1';
export const SOLDADORES_REMOVED_META_STORAGE_KEY = 'cinter_end_ultrasonido_soldadores_removed_meta_v1';
export const SOLDADOR_RECORDS_STORAGE_KEY = 'cinter_end_ultrasonido_soldador_records_v1';
export const SOLDADOR_RECORDS_META_STORAGE_KEY = 'cinter_end_ultrasonido_soldador_records_meta_v1';

const COMPACT_IMG_PREFIX = '__CINTER_COMPACT_IMG__:';
const MAX_INLINE_DATAURL_LEN = 16 * 1024;

export interface StorageMeta {
  updatedAt: number;
  seq: number;
  isCompact?: boolean;
}

export interface LocalObrasLoadResult {
  obras: ObraItem[] | null;
  meta: StorageMeta | null;
  isCompact: boolean;
}

export interface LocalReportLoadResult {
  report: ReportData | null;
  meta: StorageMeta | null;
}

let lastSeq = 0;
let lastUpdatedAt = 0;

const observeStorageMeta = (meta: StorageMeta | null | undefined) => {
  if (!meta) return;
  if (typeof meta.updatedAt === 'number' && isFinite(meta.updatedAt)) {
    if (meta.updatedAt > lastUpdatedAt) {
      lastUpdatedAt = meta.updatedAt;
      lastSeq = typeof meta.seq === 'number' && isFinite(meta.seq) ? meta.seq : 0;
    } else if (
      meta.updatedAt === lastUpdatedAt &&
      typeof meta.seq === 'number' &&
      isFinite(meta.seq) &&
      meta.seq > lastSeq
    ) {
      lastSeq = meta.seq;
    }
  }
};

const nextStorageMeta = (isCompact = false): StorageMeta => {
  const now = Date.now();
  if (now > lastUpdatedAt) {
    lastUpdatedAt = now;
    lastSeq = 1;
  } else {
    lastSeq += 1;
  }
  return {
    updatedAt: lastUpdatedAt,
    seq: lastSeq,
    ...(isCompact ? { isCompact: true } : {}),
  };
};

export const compareStorageMeta = (
  a: StorageMeta | null | undefined,
  b: StorageMeta | null | undefined
): number => {
  if (!a && !b) return 0;
  if (a && !b) return 1;
  if (!a && b) return -1;
  if (a!.updatedAt !== b!.updatedAt) {
    return a!.updatedAt > b!.updatedAt ? 1 : -1;
  }
  if (a!.seq !== b!.seq) {
    return a!.seq > b!.seq ? 1 : -1;
  }
  return 0;
};

const toCompactToken = (val: string | null | undefined): string | null | undefined => {
  if (!val || typeof val !== 'string') return val;
  if (val.startsWith('data:') && val.length > MAX_INLINE_DATAURL_LEN) {
    return `${COMPACT_IMG_PREFIX}${val.length}:${val.slice(0, 48)}`;
  }
  return val;
};

export const isCompactToken = (val: unknown): val is string =>
  typeof val === 'string' && val.startsWith(COMPACT_IMG_PREFIX);

const buildCompactObrasSnapshot = (obras: ObraItem[]): ObraItem[] =>
  obras.map((obra) => ({
    ...obra,
    ...(obra.clienteLogo !== undefined
      ? { clienteLogo: toCompactToken(obra.clienteLogo) }
      : {}),
    caratulas: obra.caratulas.map((car) => ({
      ...car,
      ...(car.croquisCustomImage !== undefined
        ? { croquisCustomImage: toCompactToken(car.croquisCustomImage) }
        : {}),
      piezas: car.piezas.map((p) => {
        if (!p.reportData) return p;
        return {
          ...p,
          reportData: {
            ...p.reportData,
            croquisCustomImage: toCompactToken(p.reportData.croquisCustomImage) ?? null,
            responsableFirma: toCompactToken(p.reportData.responsableFirma) || '',
          },
        };
      }),
    })),
  }));

export const stripCompactTokensFromObras = (
  obras: ObraItem[],
  imageFallbackObras?: ObraItem[] | null
): ObraItem[] => {
  const fallbackByObraId = new Map<string, ObraItem>();
  if (Array.isArray(imageFallbackObras)) {
    for (const o of imageFallbackObras) {
      fallbackByObraId.set(o.id, o);
    }
  }

  return obras.map((obra) => {
    const fbObra = fallbackByObraId.get(obra.id);
    const clienteLogo = isCompactToken(obra.clienteLogo)
      ? fbObra?.clienteLogo ?? null
      : obra.clienteLogo;

    return {
      ...obra,
      ...(obra.clienteLogo !== undefined ? { clienteLogo } : {}),
      caratulas: obra.caratulas.map((car) => {
        const fbCar = fbObra?.caratulas.find((c) => c.id === car.id);
        const carCroquis = isCompactToken(car.croquisCustomImage)
          ? fbCar?.croquisCustomImage ?? null
          : car.croquisCustomImage;

        return {
          ...car,
          ...(car.croquisCustomImage !== undefined
            ? { croquisCustomImage: carCroquis }
            : {}),
          piezas: car.piezas.map((p) => {
            if (!p.reportData) return p;
            const fbPieza = fbCar?.piezas.find((fp) => fp.id === p.id);
            const rd = p.reportData;
            const fbRd = fbPieza?.reportData;
            return {
              ...p,
              reportData: {
                ...rd,
                croquisCustomImage: isCompactToken(rd.croquisCustomImage)
                  ? fbRd?.croquisCustomImage ?? null
                  : rd.croquisCustomImage,
                responsableFirma: isCompactToken(rd.responsableFirma)
                  ? fbRd?.responsableFirma ?? ''
                  : rd.responsableFirma,
              },
            };
          }),
        };
      }),
    };
  });
};

let dbPromise: Promise<IDBDatabase> | null = null;

const openDb = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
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
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Error abriendo IndexedDB'));
    };
  });
  return dbPromise;
};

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

const idbPutBatch = async (entries: Array<[string, unknown]>): Promise<boolean> => {
  try {
    const db = await openDb();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const [k, v] of entries) {
        store.put(v, k);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('Error escribiendo IndexedDB'));
      tx.onabort = () => reject(tx.error || new Error('Transacción IndexedDB abortada'));
    });
  } catch {
    return false;
  }
};

// Serialize IndexedDB writes so rapid consecutive updates cannot finish out of order
let idbWriteChain: Promise<boolean> = Promise.resolve(true);

const enqueueIdbBatch = (entries: Array<[string, unknown]>): Promise<boolean> => {
  const next = idbWriteChain
    .catch(() => false)
    .then(() => idbPutBatch(entries));
  idbWriteChain = next;
  return next;
};

const safeReadLocalJson = <T>(key: string): T | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

export const loadObrasFromLocalStorage = (): LocalObrasLoadResult => {
  const meta = safeReadLocalJson<StorageMeta>(OBRAS_META_STORAGE_KEY);
  observeStorageMeta(meta);
  const full = safeReadLocalJson<ObraItem[]>(OBRAS_STORAGE_KEY);
  if (Array.isArray(full)) {
    return { obras: full, meta, isCompact: false };
  }
  const backup = safeReadLocalJson<ObraItem[]>(OBRAS_BACKUP_STORAGE_KEY);
  if (Array.isArray(backup)) {
    return {
      obras: stripCompactTokensFromObras(backup),
      meta,
      isCompact: true,
    };
  }
  return { obras: null, meta, isCompact: false };
};

export const loadRawLocalCompactObras = (): ObraItem[] | null => {
  const backup = safeReadLocalJson<ObraItem[]>(OBRAS_BACKUP_STORAGE_KEY);
  return Array.isArray(backup) ? backup : null;
};

export const loadReportFromLocalStorage = (): LocalReportLoadResult => {
  const meta = safeReadLocalJson<StorageMeta>(REPORT_META_STORAGE_KEY);
  observeStorageMeta(meta);
  const report = safeReadLocalJson<ReportData>(REPORT_STORAGE_KEY);
  return {
    report: report && typeof report === 'object' ? report : null,
    meta,
  };
};

export const loadObrasFromIDBWithMeta = async (): Promise<{
  obras: ObraItem[] | null;
  meta: StorageMeta | null;
}> => {
  const [obras, backup, meta] = await Promise.all([
    idbGet<ObraItem[]>(KEY_OBRAS),
    idbGet<ObraItem[]>(KEY_OBRAS_BACKUP),
    idbGet<StorageMeta>(KEY_OBRAS_META),
  ]);
  observeStorageMeta(meta);
  if (Array.isArray(obras)) {
    return { obras, meta };
  }
  if (Array.isArray(backup)) {
    return { obras: backup, meta };
  }
  return { obras: null, meta };
};

export const loadReportFromIDBWithMeta = async (): Promise<{
  report: ReportData | null;
  meta: StorageMeta | null;
}> => {
  const [report, meta] = await Promise.all([
    idbGet<ReportData>(KEY_REPORT),
    idbGet<StorageMeta>(KEY_REPORT_META),
  ]);
  observeStorageMeta(meta);
  return {
    report: report && typeof report === 'object' ? report : null,
    meta,
  };
};

export const loadObrasFromIDB = (): Promise<ObraItem[] | null> =>
  idbGet<ObraItem[]>(KEY_OBRAS);

export const loadReportFromIDB = (): Promise<ReportData | null> =>
  idbGet<ReportData>(KEY_REPORT);

export const persistObrasToLocalStorageSync = (
  obras: ObraItem[],
  providedMeta?: StorageMeta
): { ok: boolean; meta: StorageMeta; isCompact: boolean } => {
  const meta = providedMeta || nextStorageMeta();
  if (typeof localStorage === 'undefined') {
    return { ok: false, meta, isCompact: false };
  }

  try {
    localStorage.setItem(OBRAS_STORAGE_KEY, JSON.stringify(obras));
    localStorage.setItem(OBRAS_META_STORAGE_KEY, JSON.stringify({ ...meta, isCompact: false }));
    try {
      localStorage.removeItem(OBRAS_BACKUP_STORAGE_KEY);
    } catch {
      // Ignore cleanup errors
    }
    return { ok: true, meta: { ...meta, isCompact: false }, isCompact: false };
  } catch (err) {
    try {
      localStorage.removeItem(OBRAS_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    // Fallback: persist compact snapshot without oversized data-URL images so all
    // obras, carátulas, piezas, ensayos and control metadata stay safely in localStorage.
    try {
      const compactObras = buildCompactObrasSnapshot(obras);
      const compactMeta: StorageMeta = { ...meta, isCompact: true };
      localStorage.setItem(OBRAS_BACKUP_STORAGE_KEY, JSON.stringify(compactObras));
      localStorage.setItem(OBRAS_META_STORAGE_KEY, JSON.stringify(compactMeta));
      console.warn(
        'localStorage quota exceeded for full obras; compact backup saved in localStorage and full copy in IndexedDB:',
        err
      );
      return { ok: true, meta: compactMeta, isCompact: true };
    } catch (backupErr) {
      try {
        localStorage.removeItem(OBRAS_BACKUP_STORAGE_KEY);
      } catch {
        // Ignore cleanup errors
      }
      console.warn('localStorage quota exceeded for obras, persisted in IndexedDB:', backupErr);
      return { ok: false, meta, isCompact: false };
    }
  }
};

export const persistReportToLocalStorageSync = (
  report: ReportData,
  providedMeta?: StorageMeta
): { ok: boolean; meta: StorageMeta } => {
  const meta = providedMeta || nextStorageMeta();
  if (typeof localStorage === 'undefined') {
    return { ok: false, meta };
  }
  try {
    localStorage.setItem(REPORT_STORAGE_KEY, JSON.stringify(report));
    localStorage.setItem(REPORT_META_STORAGE_KEY, JSON.stringify(meta));
    return { ok: true, meta };
  } catch (err) {
    try {
      localStorage.removeItem(REPORT_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    console.warn('localStorage quota exceeded for report, persisted in IndexedDB:', err);
    return { ok: false, meta };
  }
};

export const persistObras = async (obras: ObraItem[]): Promise<boolean> => {
  const { ok: lsOk, meta } = persistObrasToLocalStorageSync(obras);
  const idbMeta: StorageMeta = { updatedAt: meta.updatedAt, seq: meta.seq };
  const idbOk = await enqueueIdbBatch([
    [KEY_OBRAS, obras],
    [KEY_OBRAS_BACKUP, obras],
    [KEY_OBRAS_META, idbMeta],
  ]);
  return lsOk || idbOk;
};

export const persistReport = async (report: ReportData): Promise<boolean> => {
  const { ok: lsOk, meta } = persistReportToLocalStorageSync(report);
  const idbOk = await enqueueIdbBatch([
    [KEY_REPORT, report],
    [KEY_REPORT_META, meta],
  ]);
  return lsOk || idbOk;
};

export const loadCustomSoldadoresFromLocalStorage = (): {
  soldadores: SoldadorOption[] | null;
  meta: StorageMeta | null;
} => {
  const meta = safeReadLocalJson<StorageMeta>(SOLDADORES_CUSTOM_META_STORAGE_KEY);
  observeStorageMeta(meta);
  const soldadores = safeReadLocalJson<SoldadorOption[]>(SOLDADORES_CUSTOM_STORAGE_KEY);
  return {
    soldadores: Array.isArray(soldadores) ? soldadores : null,
    meta,
  };
};

export const loadCustomSoldadoresFromIDBWithMeta = async (): Promise<{
  soldadores: SoldadorOption[] | null;
  meta: StorageMeta | null;
}> => {
  const [soldadores, meta] = await Promise.all([
    idbGet<SoldadorOption[]>(KEY_SOLDADORES_CUSTOM),
    idbGet<StorageMeta>(KEY_SOLDADORES_CUSTOM_META),
  ]);
  observeStorageMeta(meta);
  return {
    soldadores: Array.isArray(soldadores) ? soldadores : null,
    meta,
  };
};

export const persistCustomSoldadoresToLocalStorageSync = (
  soldadores: SoldadorOption[],
  providedMeta?: StorageMeta
): { ok: boolean; meta: StorageMeta } => {
  const meta = providedMeta || nextStorageMeta();
  if (typeof localStorage === 'undefined') {
    return { ok: false, meta };
  }
  try {
    localStorage.setItem(SOLDADORES_CUSTOM_STORAGE_KEY, JSON.stringify(soldadores));
    localStorage.setItem(SOLDADORES_CUSTOM_META_STORAGE_KEY, JSON.stringify(meta));
    return { ok: true, meta };
  } catch {
    return { ok: false, meta };
  }
};

export const persistCustomSoldadores = async (
  soldadores: SoldadorOption[]
): Promise<boolean> => {
  const { ok: lsOk, meta } = persistCustomSoldadoresToLocalStorageSync(soldadores);
  const idbOk = await enqueueIdbBatch([
    [KEY_SOLDADORES_CUSTOM, soldadores],
    [KEY_SOLDADORES_CUSTOM_META, meta],
  ]);
  return lsOk || idbOk;
};

export const loadRemovedSoldadoresFromLocalStorage = (): {
  removed: string[] | null;
  meta: StorageMeta | null;
} => {
  const meta = safeReadLocalJson<StorageMeta>(SOLDADORES_REMOVED_META_STORAGE_KEY);
  observeStorageMeta(meta);
  const removed = safeReadLocalJson<string[]>(SOLDADORES_REMOVED_STORAGE_KEY);
  return {
    removed: Array.isArray(removed) ? removed : null,
    meta,
  };
};

export const loadRemovedSoldadoresFromIDBWithMeta = async (): Promise<{
  removed: string[] | null;
  meta: StorageMeta | null;
}> => {
  const [removed, meta] = await Promise.all([
    idbGet<string[]>(KEY_SOLDADORES_REMOVED),
    idbGet<StorageMeta>(KEY_SOLDADORES_REMOVED_META),
  ]);
  observeStorageMeta(meta);
  return {
    removed: Array.isArray(removed) ? removed : null,
    meta,
  };
};

export const persistRemovedSoldadoresToLocalStorageSync = (
  removed: string[],
  providedMeta?: StorageMeta
): { ok: boolean; meta: StorageMeta } => {
  const meta = providedMeta || nextStorageMeta();
  if (typeof localStorage === 'undefined') {
    return { ok: false, meta };
  }
  try {
    localStorage.setItem(SOLDADORES_REMOVED_STORAGE_KEY, JSON.stringify(removed));
    localStorage.setItem(SOLDADORES_REMOVED_META_STORAGE_KEY, JSON.stringify(meta));
    return { ok: true, meta };
  } catch {
    return { ok: false, meta };
  }
};

export const persistRemovedSoldadores = async (
  removed: string[]
): Promise<boolean> => {
  const { ok: lsOk, meta } = persistRemovedSoldadoresToLocalStorageSync(removed);
  const idbOk = await enqueueIdbBatch([
    [KEY_SOLDADORES_REMOVED, removed],
    [KEY_SOLDADORES_REMOVED_META, meta],
  ]);
  return lsOk || idbOk;
};

export const loadSoldadorRecordsFromLocalStorage = (): {
  records: SoldadorManualRecord[] | null;
  meta: StorageMeta | null;
} => {
  const meta = safeReadLocalJson<StorageMeta>(SOLDADOR_RECORDS_META_STORAGE_KEY);
  observeStorageMeta(meta);
  const records = safeReadLocalJson<SoldadorManualRecord[]>(SOLDADOR_RECORDS_STORAGE_KEY);
  return {
    records: Array.isArray(records) ? records : null,
    meta,
  };
};

export const loadSoldadorRecordsFromIDBWithMeta = async (): Promise<{
  records: SoldadorManualRecord[] | null;
  meta: StorageMeta | null;
}> => {
  const [records, meta] = await Promise.all([
    idbGet<SoldadorManualRecord[]>(KEY_SOLDADOR_RECORDS),
    idbGet<StorageMeta>(KEY_SOLDADOR_RECORDS_META),
  ]);
  observeStorageMeta(meta);
  return {
    records: Array.isArray(records) ? records : null,
    meta,
  };
};

export const persistSoldadorRecordsToLocalStorageSync = (
  records: SoldadorManualRecord[],
  providedMeta?: StorageMeta
): { ok: boolean; meta: StorageMeta } => {
  const meta = providedMeta || nextStorageMeta();
  if (typeof localStorage === 'undefined') {
    return { ok: false, meta };
  }
  try {
    localStorage.setItem(SOLDADOR_RECORDS_STORAGE_KEY, JSON.stringify(records));
    localStorage.setItem(SOLDADOR_RECORDS_META_STORAGE_KEY, JSON.stringify(meta));
    return { ok: true, meta };
  } catch {
    return { ok: false, meta };
  }
};

export const persistSoldadorRecords = async (
  records: SoldadorManualRecord[]
): Promise<boolean> => {
  const { ok: lsOk, meta } = persistSoldadorRecordsToLocalStorageSync(records);
  const idbOk = await enqueueIdbBatch([
    [KEY_SOLDADOR_RECORDS, records],
    [KEY_SOLDADOR_RECORDS_META, meta],
  ]);
  return lsOk || idbOk;
};


