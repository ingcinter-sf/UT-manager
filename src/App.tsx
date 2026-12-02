/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { modeloActualizadoReport, blankReport, initialObras } from './initialData';
import { CaratulaConfig, ObraItem, PiezaItem, ReportData, SoldadorManualRecord, SoldadorOption } from './types';
import { Toolbar, MainAppMode } from './components/Toolbar';
import { ReportPage1 } from './components/ReportPage1';
import { ReportPage2 } from './components/ReportPage2';
import { CardsEditor } from './components/CardsEditor';
import { ObrasWorkspace } from './components/ObrasWorkspace';
import { SoldadoresWorkspace } from './components/SoldadoresWorkspace';
import { SignatureModal } from './components/SignatureModal';
import { WelderOkNoticeModal } from './components/WelderOkNoticeModal';
import {
  buildReportForPieza,
  calculateGananciaExploracion,
  cleanCroquisDataUrl,
  computeEspesoresEvaluadosFromDetalles,
  computeRangoAplicadoFromThicknesses,
  computeShowOkStamp,
  computeSumatoriaLongSold,
  formatRangoAplicado,
  getActiveDetailThicknesses,
  getActiveSoldadoresRoster,
  getNextUtForCaratula,
  getSuggestedRangoFromEspesores,
  hasAnyDetailLongSold,
  hasEnsayoRowData,
  isPiezaEvaluada,
  isReportEvaluado,
  normalizeCorrelativeFallas,
  normalizeCroquisPiezaTipo,
  reconcileCaratulaHojasResumen,
  sortPiezasForCaratula,
  syncCaratulaAfterPiezaControl,
  syncObraWithReportUpdate,
  syncSectorsFromTablaRegistro,
} from './utils';
import {
  compareStorageMeta,
  loadCustomSoldadoresFromIDBWithMeta,
  loadCustomSoldadoresFromLocalStorage,
  loadObrasFromIDBWithMeta,
  loadObrasFromLocalStorage,
  loadRawLocalCompactObras,
  loadRemovedSoldadoresFromIDBWithMeta,
  loadRemovedSoldadoresFromLocalStorage,
  loadReportFromIDBWithMeta,
  loadReportFromLocalStorage,
  loadSoldadorRecordsFromIDBWithMeta,
  loadSoldadorRecordsFromLocalStorage,
  persistCustomSoldadores,
  persistCustomSoldadoresToLocalStorageSync,
  persistObras,
  persistObrasToLocalStorageSync,
  persistRemovedSoldadores,
  persistRemovedSoldadoresToLocalStorageSync,
  persistReport,
  persistReportToLocalStorageSync,
  persistSoldadorRecords,
  persistSoldadorRecordsToLocalStorageSync,
  stripCompactTokensFromObras,
} from './storage';
import {
  FileText,
  CheckCircle,
  X,
  LayoutGrid,
  Eye,
  Columns,
  Printer,
  ArrowLeft,
  ArrowRight,
  Lock,
  Unlock,
} from 'lucide-react';

const ensureCorrelativeFallas = (data: ReportData): ReportData => {
  if (!Array.isArray(data.tablaRegistro)) return data;
  const needsNumber = data.tablaRegistro.some((r) => hasEnsayoRowData(r) && !r.numFallas);
  const withNumbers = needsNumber
    ? { ...data, tablaRegistro: normalizeCorrelativeFallas(data.tablaRegistro) }
    : data;
  const synced = withNumbers.tablaRegistro.some(hasEnsayoRowData)
    ? syncSectorsFromTablaRegistro(withNumbers)
    : withNumbers;
  const computedEspesores = computeEspesoresEvaluadosFromDetalles(synced);
  const nextEspesores = computedEspesores || synced.espesoresEvaluados;
  const computedRango = nextEspesores
    ? getSuggestedRangoFromEspesores(nextEspesores)
    : null;
  const formattedExistingRango = synced.rangoAplicado
    ? formatRangoAplicado(synced.rangoAplicado)
    : '';
  const shouldUseComputedRango =
    Boolean(computedRango) &&
    (!formattedExistingRango ||
      (!formattedExistingRango.includes('/') && Boolean(computedRango?.includes('/'))));

  return {
    ...synced,
    croquisPiezaTipo: normalizeCroquisPiezaTipo(
      synced.croquisPiezaTipo,
      synced.empalmeATope,
      Boolean(synced.croquisCustomImage)
    ),
    espesoresEvaluados: nextEspesores,
    rangoAplicado: shouldUseComputedRango ? computedRango || '' : formattedExistingRango,
  };
};

const normalizeLoadedReport = (raw: ReportData): ReportData => {
  const parsed = ensureCorrelativeFallas(raw);
  if (!parsed.resultadoEnsayo && !parsed.fechaEvaluacion) {
    return {
      ...parsed,
      palpadorNormalEvaluacion: parsed.palpadorNormalEvaluacion || 'aceptable',
      indicacionesNoRelevantes: parsed.indicacionesNoRelevantes || 'SI',
    };
  }
  return parsed;
};

const mergeWithSeededObras = (parsed: ObraItem[]): ObraItem[] => {
  const merged = parsed.map((obra: ObraItem) => {
    const seed = initialObras.find(
      (s) => s.nombre.trim().toUpperCase() === (obra.nombre || '').trim().toUpperCase()
    );
    const enrichedCaratulas = obra.caratulas.map((car) => {
      const seedCar = seed?.caratulas.find(
        (sc) => sc.letra.trim().toUpperCase() === car.letra.trim().toUpperCase()
      );
      const patchedPiezas = car.piezas.map((p) => {
        if (!p.reportData) return p;
        const normalizedTipo = normalizeCroquisPiezaTipo(
          p.reportData.croquisPiezaTipo,
          p.reportData.empalmeATope ?? car.empalmeATope,
          Boolean(p.reportData.croquisCustomImage)
        );
        const needsDefaults =
          !p.reportData.resultadoEnsayo &&
          !p.reportData.fechaEvaluacion &&
          (!p.reportData.palpadorNormalEvaluacion || !p.reportData.indicacionesNoRelevantes);
        if (needsDefaults || normalizedTipo !== p.reportData.croquisPiezaTipo) {
          return {
            ...p,
            reportData: {
              ...p.reportData,
              croquisPiezaTipo: normalizedTipo,
              ...(needsDefaults
                ? {
                    palpadorNormalEvaluacion: p.reportData.palpadorNormalEvaluacion || 'aceptable',
                    indicacionesNoRelevantes: p.reportData.indicacionesNoRelevantes || 'SI',
                  }
                : {}),
            },
          };
        }
        return p;
      });
      const normalizedCarTipo = normalizeCroquisPiezaTipo(
        car.croquisPiezaTipo,
        car.empalmeATope,
        Boolean(car.croquisCustomImage)
      );
      return {
        ...car,
        croquisPiezaTipo: normalizedCarTipo,
        ...(car.empalmeATope && !car.croquisCustomImage && car.numeroDetalles === 2
          ? { numeroDetalles: 3 }
          : {}),
        piezas: patchedPiezas,
        ...(seedCar &&
        car.ultimoEnsayoRegistrado === undefined &&
        seedCar.ultimoEnsayoRegistrado !== undefined
          ? { ultimoEnsayoRegistrado: seedCar.ultimoEnsayoRegistrado }
          : {}),
      };
    });

    // Only inject seeded hojasResumen when field was never initialized (undefined),
    // never overwrite an intentionally cleared/empty [] array.
    const needsHojas =
      !Array.isArray(obra.hojasResumen) &&
      Boolean(seed?.hojasResumen && seed.hojasResumen.length > 0);

    let nextObra: ObraItem = {
      ...obra,
      caratulas: enrichedCaratulas,
      hojasResumen: needsHojas ? seed!.hojasResumen : obra.hojasResumen,
    };

    // Reconcile any stale hojasResumen against active pieces / reset carátulas
    for (const car of nextObra.caratulas) {
      if (car.piezas.length > 0 || car.ultimoEnsayoRegistrado === 0) {
        const reconciled = reconcileCaratulaHojasResumen(nextObra, car);
        if (reconciled !== nextObra.hojasResumen) {
          nextObra = { ...nextObra, hojasResumen: reconciled };
        }
      }
    }

    return nextObra;
  });

  return merged;
};

const readOfflineSeed = (): {
  obras?: ObraItem[];
  activeReport?: ReportData;
  customSoldadores?: SoldadorOption[];
  removedSoldadores?: string[];
  soldadorManualRecords?: SoldadorManualRecord[];
} | null => {
  if (typeof document === 'undefined') return null;
  try {
    const el = document.getElementById('cinter-offline-seed');
    if (!el || !el.textContent?.trim()) return null;
    const parsed = JSON.parse(el.textContent);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export default function App() {
  const initialLocalReportRef = React.useRef<ReturnType<typeof loadReportFromLocalStorage> | null>(
    null
  );
  if (initialLocalReportRef.current === null) {
    initialLocalReportRef.current = loadReportFromLocalStorage();
  }

  const initialLocalObrasRef = React.useRef<ReturnType<typeof loadObrasFromLocalStorage> | null>(
    null
  );
  if (initialLocalObrasRef.current === null) {
    initialLocalObrasRef.current = loadObrasFromLocalStorage();
  }

  const [report, setReport] = useState<ReportData>(() => {
    const lsReport = initialLocalReportRef.current?.report;
    if (lsReport) {
      return normalizeLoadedReport(lsReport);
    }
    const seed = readOfflineSeed();
    if (seed?.activeReport) {
      return normalizeLoadedReport(seed.activeReport);
    }
    return { ...modeloActualizadoReport };
  });

  const [obras, setObras] = useState<ObraItem[]>(() => {
    const lsObras = initialLocalObrasRef.current?.obras;
    if (Array.isArray(lsObras)) {
      return mergeWithSeededObras(lsObras);
    }
    const seed = readOfflineSeed();
    if (seed && Array.isArray(seed.obras)) {
      return mergeWithSeededObras(seed.obras);
    }
    return initialObras;
  });

  const initialLocalCustomSoldadoresRef = React.useRef<ReturnType<
    typeof loadCustomSoldadoresFromLocalStorage
  > | null>(null);
  if (initialLocalCustomSoldadoresRef.current === null) {
    initialLocalCustomSoldadoresRef.current = loadCustomSoldadoresFromLocalStorage();
  }

  const initialLocalSoldadorRecordsRef = React.useRef<ReturnType<
    typeof loadSoldadorRecordsFromLocalStorage
  > | null>(null);
  if (initialLocalSoldadorRecordsRef.current === null) {
    initialLocalSoldadorRecordsRef.current = loadSoldadorRecordsFromLocalStorage();
  }

  const [customSoldadores, setCustomSoldadores] = useState<SoldadorOption[]>(() => {
    const ls = initialLocalCustomSoldadoresRef.current?.soldadores;
    if (Array.isArray(ls)) return ls;
    const seed = readOfflineSeed();
    if (seed && Array.isArray(seed.customSoldadores)) return seed.customSoldadores;
    return [];
  });

  const initialLocalRemovedSoldadoresRef = React.useRef<ReturnType<
    typeof loadRemovedSoldadoresFromLocalStorage
  > | null>(null);
  if (initialLocalRemovedSoldadoresRef.current === null) {
    initialLocalRemovedSoldadoresRef.current = loadRemovedSoldadoresFromLocalStorage();
  }

  const [removedSoldadores, setRemovedSoldadores] = useState<string[]>(() => {
    const ls = initialLocalRemovedSoldadoresRef.current?.removed;
    if (Array.isArray(ls)) return ls;
    const seed = readOfflineSeed();
    if (seed && Array.isArray(seed.removedSoldadores)) return seed.removedSoldadores;
    return [];
  });

  const [soldadorManualRecords, setSoldadorManualRecords] = useState<SoldadorManualRecord[]>(() => {
    const ls = initialLocalSoldadorRecordsRef.current?.records;
    if (Array.isArray(ls)) return ls;
    const seed = readOfflineSeed();
    if (seed && Array.isArray(seed.soldadorManualRecords)) return seed.soldadorManualRecords;
    return [];
  });

  const [selectedObraId, setSelectedObraId] = useState<string | null>(null);
  const [selectedCaratulaId, setSelectedCaratulaId] = useState<string | null>(null);
  const [activePiezaId, setActivePiezaId] = useState<string | null>(null);

  const [appMode, setAppMode] = useState<MainAppMode>('obras');
  const [activeView, setActiveView] = useState<'both' | 'page1' | 'page2'>('both');
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cinter_end_ut_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showOriginalPdfModal, setShowOriginalPdfModal] = useState(false);
  const [isHojaResumenOpen, setIsHojaResumenOpen] = useState(false);
  const [isApprovedEditUnlocked, setIsApprovedEditUnlocked] = useState(false);
  const [welderOkNoticeOpen, setWelderOkNoticeOpen] = useState(false);
  const [batchExportTarget, setBatchExportTarget] = useState<{
    obra: ObraItem;
    caratula: CaratulaConfig;
    reports: ReportData[];
  } | null>(null);
  const batchPrintContainerRef = React.useRef<HTMLDivElement>(null);
  const lastLoadedReportRef = React.useRef<ReportData | null>(null);
  const prevResultadoForNoticeRef = React.useRef<ReportData['resultadoEnsayo']>(
    report.resultadoEnsayo
  );
  const skipNextOkNoticeRef = React.useRef(false);
  const lastPersistedObrasRef = React.useRef<ObraItem[] | null>(null);
  const lastPersistedReportRef = React.useRef<ReportData | null>(null);
  const lastPersistedCustomSoldadoresRef = React.useRef<SoldadorOption[] | null>(null);
  const lastPersistedRemovedSoldadoresRef = React.useRef<string[] | null>(null);
  const lastPersistedSoldadorRecordsRef = React.useRef<SoldadorManualRecord[] | null>(null);
  const hydratedObrasRef = React.useRef(false);
  const hydratedReportRef = React.useRef(false);
  const hydratedSoldadoresRef = React.useRef(false);
  const hasUserEditedObrasRef = React.useRef(false);
  const hasUserEditedReportRef = React.useRef(false);
  const hasUserEditedCustomSoldadoresRef = React.useRef(false);
  const hasUserEditedRemovedSoldadoresRef = React.useRef(false);
  const hasUserEditedSoldadorRecordsRef = React.useRef(false);
  const obrasRef = React.useRef(obras);
  obrasRef.current = obras;
  const reportRef = React.useRef(report);
  reportRef.current = report;
  const customSoldadoresRef = React.useRef(customSoldadores);
  customSoldadoresRef.current = customSoldadores;
  const removedSoldadoresRef = React.useRef(removedSoldadores);
  removedSoldadoresRef.current = removedSoldadores;
  const soldadorManualRecordsRef = React.useRef(soldadorManualRecords);
  soldadorManualRecordsRef.current = soldadorManualRecords;

  const isReportApproved = report.resultadoEnsayo === 'APROBADO';
  const isReportLocked = isReportApproved && !isApprovedEditUnlocked;
  const isReportLockedRef = React.useRef(isReportLocked);
  isReportLockedRef.current = isReportLocked;

  const saveObrasRedundant = (nextObras: ObraItem[]) => {
    if (lastPersistedObrasRef.current === nextObras) return;
    lastPersistedObrasRef.current = nextObras;
    void persistObras(nextObras);
  };

  const saveReportRedundant = (nextReport: ReportData) => {
    if (lastPersistedReportRef.current === nextReport) return;
    lastPersistedReportRef.current = nextReport;
    void persistReport(nextReport);
  };

  const saveCustomSoldadoresRedundant = (nextList: SoldadorOption[]) => {
    if (lastPersistedCustomSoldadoresRef.current === nextList) return;
    lastPersistedCustomSoldadoresRef.current = nextList;
    void persistCustomSoldadores(nextList);
  };

  const saveRemovedSoldadoresRedundant = (nextRemoved: string[]) => {
    if (lastPersistedRemovedSoldadoresRef.current === nextRemoved) return;
    lastPersistedRemovedSoldadoresRef.current = nextRemoved;
    void persistRemovedSoldadores(nextRemoved);
  };

  const saveSoldadorRecordsRedundant = (nextRecords: SoldadorManualRecord[]) => {
    if (lastPersistedSoldadorRecordsRef.current === nextRecords) return;
    lastPersistedSoldadorRecordsRef.current = nextRecords;
    void persistSoldadorRecords(nextRecords);
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDarkMode);
    }
    try {
      localStorage.setItem('cinter_end_ut_theme', isDarkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }, [isDarkMode]);

  const handleSetAppMode = (mode: MainAppMode) => {
    setBatchExportTarget(null);
    setAppMode(mode);
  };

  const handleGoToAllObras = () => {
    setBatchExportTarget(null);
    setWelderOkNoticeOpen(false);
    setSelectedCaratulaId(null);
    setSelectedObraId(null);
    setIsHojaResumenOpen(false);
    setAppMode('obras');
  };

  const handleGoToCargaUt = () => {
    setBatchExportTarget(null);
    setWelderOkNoticeOpen(false);
    setIsHojaResumenOpen(false);

    const alreadyInCargaUt =
      appMode === 'cards' || appMode === 'preview' || appMode === 'split';
    if (alreadyInCargaUt) {
      setAppMode('cards');
      return;
    }

    const selectedObra = selectedObraId
      ? obras.find((o) => o.id === selectedObraId)
      : undefined;

    if (selectedObra) {
      const selectedCar = selectedCaratulaId
        ? selectedObra.caratulas.find((c) => c.id === selectedCaratulaId)
        : undefined;

      if (selectedCar) {
        const activeInCar = activePiezaId
          ? selectedCar.piezas.find((p) => p.id === activePiezaId)
          : undefined;
        if (activeInCar) {
          handleOpenPieza(selectedObra, selectedCar, activeInCar, 'cards');
          return;
        }
        const sorted = sortPiezasForCaratula(selectedCar.piezas);
        const targetPieza =
          sorted.find((p) => !isPiezaEvaluada(p)) || sorted[0];
        if (targetPieza) {
          handleOpenPieza(selectedObra, selectedCar, targetPieza, 'cards');
          return;
        }
        const nextUt = String(getNextUtForCaratula(selectedCar, selectedObra));
        const draftBuilt = buildReportForPieza(
          selectedObra,
          selectedCar,
          {
            id: '',
            identificacion: '',
            ensayoNumero: nextUt,
            descripcion: selectedCar.titulo,
          },
          blankReport
        );
        lastLoadedReportRef.current = draftBuilt;
        hasUserEditedReportRef.current = true;
        setActivePiezaId(null);
        setIsApprovedEditUnlocked(true);
        skipNextOkNoticeRef.current = true;
        setReport(draftBuilt);
        setAppMode('cards');
        return;
      }

      const activeCarInObra = activePiezaId
        ? selectedObra.caratulas.find((c) =>
            c.piezas.some((p) => p.id === activePiezaId)
          )
        : undefined;
      const activePiezaInObra =
        activeCarInObra && activePiezaId
          ? activeCarInObra.piezas.find((p) => p.id === activePiezaId)
          : undefined;
      if (activeCarInObra && activePiezaInObra) {
        handleOpenPieza(selectedObra, activeCarInObra, activePiezaInObra, 'cards');
        return;
      }

      let fallbackCar: CaratulaConfig | undefined;
      let fallbackPieza: PiezaItem | undefined;
      for (const car of selectedObra.caratulas) {
        const sorted = sortPiezasForCaratula(car.piezas);
        const pending = sorted.find((p) => !isPiezaEvaluada(p));
        if (pending) {
          fallbackCar = car;
          fallbackPieza = pending;
          break;
        }
        if (!fallbackPieza && sorted.length > 0) {
          fallbackCar = car;
          fallbackPieza = sorted[0];
        }
      }
      if (fallbackCar && fallbackPieza) {
        handleOpenPieza(selectedObra, fallbackCar, fallbackPieza, 'cards');
        return;
      }

      const firstCar = selectedObra.caratulas[0];
      const draftBuilt: ReportData = firstCar
        ? buildReportForPieza(
            selectedObra,
            firstCar,
            {
              id: '',
              identificacion: '',
              ensayoNumero: String(getNextUtForCaratula(firstCar, selectedObra)),
              descripcion: firstCar.titulo,
            },
            blankReport
          )
        : {
            ...blankReport,
            obra: selectedObra.nombre,
            caratula: '',
            identificacionPieza: '',
            ensayoNumero: '',
          };
      lastLoadedReportRef.current = draftBuilt;
      hasUserEditedReportRef.current = true;
      setActivePiezaId(null);
      setIsApprovedEditUnlocked(true);
      skipNextOkNoticeRef.current = true;
      setReport(draftBuilt);
      setAppMode('cards');
      return;
    }

    setAppMode('cards');
  };

  // Hydrate persisted obras, report & soldadores reconciling localStorage vs IndexedDB by latest revision
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [
        idbObrasRes,
        idbReportRes,
        idbCustomSoldRes,
        idbRemovedSoldRes,
        idbSoldRecsRes,
      ] = await Promise.all([
        loadObrasFromIDBWithMeta(),
        loadReportFromIDBWithMeta(),
        loadCustomSoldadoresFromIDBWithMeta(),
        loadRemovedSoldadoresFromIDBWithMeta(),
        loadSoldadorRecordsFromIDBWithMeta(),
      ]);
      if (cancelled) return;

      const lsObrasRes = initialLocalObrasRef.current;
      const lsReportRes = initialLocalReportRef.current;
      const lsCustomSoldRes = initialLocalCustomSoldadoresRef.current;
      const lsRemovedSoldRes = initialLocalRemovedSoldadoresRef.current;
      const lsSoldRecsRes = initialLocalSoldadorRecordsRef.current;

      hydratedSoldadoresRef.current = true;
      if (hasUserEditedCustomSoldadoresRef.current) {
        saveCustomSoldadoresRedundant(customSoldadoresRef.current);
      } else if (Array.isArray(idbCustomSoldRes.soldadores)) {
        const hasLs = Boolean(lsCustomSoldRes && Array.isArray(lsCustomSoldRes.soldadores));
        const cmp = hasLs
          ? compareStorageMeta(lsCustomSoldRes?.meta, idbCustomSoldRes.meta)
          : -1;
        if (hasLs && cmp > 0) {
          saveCustomSoldadoresRedundant(customSoldadoresRef.current);
        } else if (!hasLs || cmp < 0 || (!lsCustomSoldRes?.meta && !idbCustomSoldRes.meta)) {
          setCustomSoldadores(idbCustomSoldRes.soldadores);
          saveCustomSoldadoresRedundant(idbCustomSoldRes.soldadores);
        } else {
          lastPersistedCustomSoldadoresRef.current = customSoldadoresRef.current;
        }
      } else {
        saveCustomSoldadoresRedundant(customSoldadoresRef.current);
      }

      if (hasUserEditedRemovedSoldadoresRef.current) {
        saveRemovedSoldadoresRedundant(removedSoldadoresRef.current);
      } else if (Array.isArray(idbRemovedSoldRes.removed)) {
        const hasLs = Boolean(lsRemovedSoldRes && Array.isArray(lsRemovedSoldRes.removed));
        const cmp = hasLs
          ? compareStorageMeta(lsRemovedSoldRes?.meta, idbRemovedSoldRes.meta)
          : -1;
        if (hasLs && cmp > 0) {
          saveRemovedSoldadoresRedundant(removedSoldadoresRef.current);
        } else if (!hasLs || cmp < 0 || (!lsRemovedSoldRes?.meta && !idbRemovedSoldRes.meta)) {
          setRemovedSoldadores(idbRemovedSoldRes.removed);
          saveRemovedSoldadoresRedundant(idbRemovedSoldRes.removed);
        } else {
          lastPersistedRemovedSoldadoresRef.current = removedSoldadoresRef.current;
        }
      } else {
        saveRemovedSoldadoresRedundant(removedSoldadoresRef.current);
      }

      if (hasUserEditedSoldadorRecordsRef.current) {
        saveSoldadorRecordsRedundant(soldadorManualRecordsRef.current);
      } else if (Array.isArray(idbSoldRecsRes.records)) {
        const hasLs = Boolean(lsSoldRecsRes && Array.isArray(lsSoldRecsRes.records));
        const cmp = hasLs
          ? compareStorageMeta(lsSoldRecsRes?.meta, idbSoldRecsRes.meta)
          : -1;
        if (hasLs && cmp > 0) {
          saveSoldadorRecordsRedundant(soldadorManualRecordsRef.current);
        } else if (!hasLs || cmp < 0 || (!lsSoldRecsRes?.meta && !idbSoldRecsRes.meta)) {
          setSoldadorManualRecords(idbSoldRecsRes.records);
          saveSoldadorRecordsRedundant(idbSoldRecsRes.records);
        } else {
          lastPersistedSoldadorRecordsRef.current = soldadorManualRecordsRef.current;
        }
      } else {
        saveSoldadorRecordsRedundant(soldadorManualRecordsRef.current);
      }

      hydratedObrasRef.current = true;
      let resolvedObras = obrasRef.current;
      if (hasUserEditedObrasRef.current) {
        saveObrasRedundant(obrasRef.current);
      } else if (Array.isArray(idbObrasRes.obras)) {
        const hasLsObras = Boolean(lsObrasRes && Array.isArray(lsObrasRes.obras));
        const metaCmp = hasLsObras
          ? compareStorageMeta(lsObrasRes?.meta, idbObrasRes.meta)
          : -1;

        if (hasLsObras && metaCmp > 0) {
          // localStorage has a newer revision (e.g. crash before async IDB write completed)
          if (lsObrasRes?.isCompact) {
            const rawCompact = loadRawLocalCompactObras();
            resolvedObras = mergeWithSeededObras(
              rawCompact
                ? stripCompactTokensFromObras(rawCompact, idbObrasRes.obras)
                : lsObrasRes.obras!
            );
            setObras(resolvedObras);
          } else {
            resolvedObras = obrasRef.current;
          }
          saveObrasRedundant(resolvedObras);
        } else if (
          !hasLsObras ||
          metaCmp < 0 ||
          (metaCmp === 0 && Boolean(lsObrasRes?.isCompact)) ||
          (!lsObrasRes?.meta && !idbObrasRes.meta)
        ) {
          resolvedObras = mergeWithSeededObras(idbObrasRes.obras);
          setObras(resolvedObras);
          saveObrasRedundant(resolvedObras);
        } else {
          lastPersistedObrasRef.current = resolvedObras;
        }
      } else {
        saveObrasRedundant(resolvedObras);
      }

      hydratedReportRef.current = true;
      let resolvedReport = reportRef.current;
      if (hasUserEditedReportRef.current) {
        saveReportRedundant(reportRef.current);
      } else if (idbReportRes.report) {
        const hasLsReport = Boolean(lsReportRes?.report);
        const reportCmp = hasLsReport
          ? compareStorageMeta(lsReportRes?.meta, idbReportRes.meta)
          : -1;

        if (hasLsReport && reportCmp > 0) {
          resolvedReport = reportRef.current;
          saveReportRedundant(resolvedReport);
        } else if (
          !hasLsReport ||
          reportCmp < 0 ||
          (!lsReportRes?.meta && !idbReportRes.meta)
        ) {
          resolvedReport = normalizeLoadedReport(idbReportRes.report);
          skipNextOkNoticeRef.current = true;
          setReport(resolvedReport);
          saveReportRedundant(resolvedReport);
        } else {
          lastPersistedReportRef.current = resolvedReport;
        }
      } else {
        saveReportRedundant(resolvedReport);
      }

      // One-time background cleanup across all saved pieces so any previously imported croquis
      // also loses embedded A..L stamp boxes, Evaluación boxes, and thin outer PDF borders.
      const uniqueImages = new Set<string>();
      for (const o of resolvedObras) {
        for (const c of o.caratulas) {
          if (c.croquisCustomImage) uniqueImages.add(c.croquisCustomImage);
          for (const p of c.piezas) {
            if (p.reportData?.croquisCustomImage) {
              uniqueImages.add(p.reportData.croquisCustomImage);
            }
          }
        }
      }
      if (resolvedReport?.croquisCustomImage) {
        uniqueImages.add(resolvedReport.croquisCustomImage);
      }
      if (uniqueImages.size === 0) return;

      const cleanedMap = new Map<string, string>();
      for (const rawImg of uniqueImages) {
        if (cancelled) return;
        const cleaned = await cleanCroquisDataUrl(rawImg);
        if (cleaned) {
          cleanedMap.set(rawImg, cleaned);
        }
      }
      if (cancelled || cleanedMap.size === 0) return;

      setObras((prev) => {
        let anyChanged = false;
        const nextObras = prev.map((obra) => {
          let obraChanged = false;
          const nextCaratulas = obra.caratulas.map((car) => {
            const carCleaned = car.croquisCustomImage
              ? cleanedMap.get(car.croquisCustomImage)
              : undefined;
            let piezasChanged = false;
            const nextPiezas = car.piezas.map((p) => {
              const pImg = p.reportData?.croquisCustomImage;
              const pCleaned = pImg ? cleanedMap.get(pImg) : undefined;
              if (!pCleaned || !p.reportData) return p;
              piezasChanged = true;
              return {
                ...p,
                reportData: {
                  ...p.reportData,
                  croquisCustomImage: pCleaned,
                },
              };
            });
            if (!carCleaned && !piezasChanged) return car;
            obraChanged = true;
            return {
              ...car,
              ...(carCleaned ? { croquisCustomImage: carCleaned } : {}),
              piezas: nextPiezas,
            };
          });
          if (!obraChanged) return obra;
          anyChanged = true;
          return { ...obra, caratulas: nextCaratulas };
        });
        return anyChanged ? nextObras : prev;
      });

      setReport((prev) => {
        const cleaned = prev.croquisCustomImage
          ? cleanedMap.get(prev.croquisCustomImage)
          : undefined;
        if (!cleaned) return prev;
        return { ...prev, croquisCustomImage: cleaned };
      });
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Show editable welder allocation notice card whenever the active report transitions to APROBADO (OK)
  useEffect(() => {
    const prev = prevResultadoForNoticeRef.current;
    const cur = report.resultadoEnsayo;
    prevResultadoForNoticeRef.current = cur;
    if (skipNextOkNoticeRef.current) {
      skipNextOkNoticeRef.current = false;
      return;
    }
    if (prev !== 'APROBADO' && cur === 'APROBADO') {
      setWelderOkNoticeOpen(true);
    }
  }, [report.resultadoEnsayo]);

  // Auto-save active report & obras to LocalStorage (sync) + IndexedDB (async serialized) on every change
  useEffect(() => {
    if (!hydratedReportRef.current && !hasUserEditedReportRef.current) return;
    saveReportRedundant(report);
  }, [report]);

  useEffect(() => {
    if (!hydratedObrasRef.current && !hasUserEditedObrasRef.current) return;
    saveObrasRedundant(obras);
  }, [obras]);

  useEffect(() => {
    if (!hydratedSoldadoresRef.current && !hasUserEditedCustomSoldadoresRef.current) return;
    saveCustomSoldadoresRedundant(customSoldadores);
  }, [customSoldadores]);

  useEffect(() => {
    if (!hydratedSoldadoresRef.current && !hasUserEditedRemovedSoldadoresRef.current) return;
    saveRemovedSoldadoresRedundant(removedSoldadores);
  }, [removedSoldadores]);

  useEffect(() => {
    if (!hydratedSoldadoresRef.current && !hasUserEditedSoldadorRecordsRef.current) return;
    saveSoldadorRecordsRedundant(soldadorManualRecords);
  }, [soldadorManualRecords]);

  // Emergency synchronous flush to localStorage (+ async IDB trigger) on unexpected browser/tab closure
  useEffect(() => {
    const flushBeforeUnload = () => {
      if (hydratedObrasRef.current || hasUserEditedObrasRef.current) {
        if (lastPersistedObrasRef.current !== obrasRef.current) {
          lastPersistedObrasRef.current = obrasRef.current;
          persistObrasToLocalStorageSync(obrasRef.current);
          void persistObras(obrasRef.current);
        }
      }
      if (hydratedReportRef.current || hasUserEditedReportRef.current) {
        if (lastPersistedReportRef.current !== reportRef.current) {
          lastPersistedReportRef.current = reportRef.current;
          persistReportToLocalStorageSync(reportRef.current);
          void persistReport(reportRef.current);
        }
      }
      if (hydratedSoldadoresRef.current || hasUserEditedCustomSoldadoresRef.current) {
        if (lastPersistedCustomSoldadoresRef.current !== customSoldadoresRef.current) {
          lastPersistedCustomSoldadoresRef.current = customSoldadoresRef.current;
          persistCustomSoldadoresToLocalStorageSync(customSoldadoresRef.current);
          void persistCustomSoldadores(customSoldadoresRef.current);
        }
      }
      if (hydratedSoldadoresRef.current || hasUserEditedRemovedSoldadoresRef.current) {
        if (lastPersistedRemovedSoldadoresRef.current !== removedSoldadoresRef.current) {
          lastPersistedRemovedSoldadoresRef.current = removedSoldadoresRef.current;
          persistRemovedSoldadoresToLocalStorageSync(removedSoldadoresRef.current);
          void persistRemovedSoldadores(removedSoldadoresRef.current);
        }
      }
      if (hydratedSoldadoresRef.current || hasUserEditedSoldadorRecordsRef.current) {
        if (lastPersistedSoldadorRecordsRef.current !== soldadorManualRecordsRef.current) {
          lastPersistedSoldadorRecordsRef.current = soldadorManualRecordsRef.current;
          persistSoldadorRecordsToLocalStorageSync(soldadorManualRecordsRef.current);
          void persistSoldadorRecords(soldadorManualRecordsRef.current);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushBeforeUnload();
      }
    };

    window.addEventListener('pagehide', flushBeforeUnload);
    window.addEventListener('beforeunload', flushBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushBeforeUnload);
      window.removeEventListener('beforeunload', flushBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Sync edits from active report back into the selected Pieza & Obra Control / Hojas Resumen
  useEffect(() => {
    if (!activePiezaId) return;
    if (lastLoadedReportRef.current === report) return;

    setObras((prev) => {
      let changed = false;
      const nextObras = prev.map((obra) => {
        let matchedCaratulaId: string | null = null;
        let matchedUt = '';

        const updatedCaratulas = obra.caratulas.map((car) => {
          const targetPieza = car.piezas.find((p) => p.id === activePiezaId);
          if (!targetPieza) return car;

          matchedCaratulaId = car.id;
          if (targetPieza.reportData === report) return car;

          matchedUt = report.ensayoNumero || targetPieza.ensayoNumero;
          changed = true;

          const wasEvaluated = isPiezaEvaluada(targetPieza);
          const nowEvaluated = isReportEvaluado(report);
          const explicitUtChanged =
            (report.ensayoNumero || '').trim() !==
            (lastLoadedReportRef.current?.ensayoNumero || '').trim();

          const updatedPieza: PiezaItem = {
            ...targetPieza,
            identificacion: report.identificacionPieza || targetPieza.identificacion,
            descripcion: report.descripcionPieza || targetPieza.descripcion,
            ensayoNumero:
              nowEvaluated || wasEvaluated || explicitUtChanged
                ? matchedUt
                : targetPieza.ensayoNumero,
            soldadorCuno: report.soldadorCuno ?? targetPieza.soldadorCuno,
            lote: report.lote ?? targetPieza.lote,
            fechaReparacion: report.fechaReparacion ?? targetPieza.fechaReparacion,
            reportData: report,
          };

          const rawCar: CaratulaConfig = {
            ...car,
            piezas: car.piezas.map((p) => (p.id === activePiezaId ? updatedPieza : p)),
          };

          if (nowEvaluated || wasEvaluated || explicitUtChanged) {
            return syncCaratulaAfterPiezaControl(rawCar, activePiezaId, obra);
          }
          return rawCar;
        });

        if (!matchedCaratulaId) return obra;

        const updatedCaratulaObj = updatedCaratulas.find((c) => c.id === matchedCaratulaId);
        const reconciledHojas = updatedCaratulaObj
          ? reconcileCaratulaHojasResumen(obra, updatedCaratulaObj)
          : obra.hojasResumen;

        const baseObra: ObraItem = {
          ...obra,
          caratulas: updatedCaratulas,
          hojasResumen: reconciledHojas,
        };

        const shouldRegisterHoja = Boolean(report.resultadoEnsayo);
        const syncedObra = syncObraWithReportUpdate(
          baseObra,
          matchedCaratulaId,
          matchedUt,
          report,
          shouldRegisterHoja
        );
        if (syncedObra !== baseObra || reconciledHojas !== obra.hojasResumen) {
          changed = true;
        }
        return syncedObra;
      });
      if (changed) {
        hasUserEditedObrasRef.current = true;
      }
      return changed ? nextObras : prev;
    });
  }, [report, activePiezaId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleAddCustomSoldador = (option: SoldadorOption) => {
    hasUserEditedRemovedSoldadoresRef.current = true;
    setRemovedSoldadores((prev) => {
      const next = prev.filter((l) => l.toLowerCase() !== option.label.toLowerCase());
      if (next.length !== prev.length) saveRemovedSoldadoresRedundant(next);
      return next;
    });
    hasUserEditedCustomSoldadoresRef.current = true;
    setCustomSoldadores((prev) => {
      if (prev.some((s) => s.label.toLowerCase() === option.label.toLowerCase())) {
        return prev;
      }
      const next = [...prev, option];
      saveCustomSoldadoresRedundant(next);
      return next;
    });
    showToast(`Soldador agregado al padrón: ${option.label}`);
  };

  const handleConfirmWelderOkNotice = (
    updatedPatch: Partial<ReportData>,
    summaryText: string
  ) => {
    hasUserEditedReportRef.current = true;
    setReport((prev) => ({
      ...prev,
      ...updatedPatch,
    }));
    setWelderOkNoticeOpen(false);
    showToast(summaryText);
  };

  const updateReport = (updated: Partial<ReportData>) => {
    if (isReportLockedRef.current) return;
    hasUserEditedReportRef.current = true;
    setReport((prev) => {
      let next = { ...prev, ...updated };
      if ('empalmeATope' in updated && updated.empalmeATope && !next.croquisCustomImage) {
        if (!('croquisPiezaTipo' in updated)) {
          next.croquisPiezaTipo = 'empalme_tope_wah';
          next.croquisTransform = { x: 0, y: 0, scale: 1 };
        }
      }
      if (
        (('empalmeATope' in updated && updated.empalmeATope) ||
          updated.croquisPiezaTipo === 'empalme_tope_wah') &&
        next.croquisPiezaTipo === 'empalme_tope_wah' &&
        !next.detallesActivos &&
        (!next.detallesExtra || Object.keys(next.detallesExtra).length === 0) &&
        !next.detalleDEspesor &&
        (!next.detalleDStatus || next.detalleDStatus === 'VACIO') &&
        !next.detalleDLongSold &&
        (next.numeroDetalles === 4 || next.numeroDetalles === 2)
      ) {
        next.numeroDetalles = 3;
      }
      // Always maintain the formula: Ganancia exploración = referencia + transferencia + barrido
      if (
        'gananciaReferencia' in updated ||
        'correccionTransferencia' in updated ||
        'gananciaBarrido' in updated
      ) {
        if (!('gananciaExploracion' in updated)) {
          next.gananciaExploracion = calculateGananciaExploracion(
            next.gananciaReferencia,
            next.correccionTransferencia,
            next.gananciaBarrido
          );
        }
      }
      // Auto-aggregate Espesores evaluados from involved details (A..L)
      const detailChanged =
        'detalleAEspesor' in updated ||
        'detalleBEspesor' in updated ||
        'detalleCEspesor' in updated ||
        'detalleDEspesor' in updated ||
        'detalleAStatus' in updated ||
        'detalleBStatus' in updated ||
        'detalleCStatus' in updated ||
        'detalleDStatus' in updated ||
        'detallesExtra' in updated ||
        'numeroDetalles' in updated ||
        'detallesActivos' in updated;

      if (detailChanged && !('espesoresEvaluados' in updated)) {
        const aggregated = computeEspesoresEvaluadosFromDetalles(next);
        next.espesoresEvaluados = aggregated;
        if (!('rangoAplicado' in updated)) {
          const computedRange = computeRangoAplicadoFromThicknesses(
            getActiveDetailThicknesses(next)
          );
          if (computedRange) {
            next.rangoAplicado = computedRange;
          }
        }
      } else if ('espesoresEvaluados' in updated && !('rangoAplicado' in updated)) {
        // Auto-suggest range(s) based on selected thickness(es)
        const suggested = getSuggestedRangoFromEspesores(next.espesoresEvaluados);
        if (suggested !== null) {
          next.rangoAplicado = suggested;
        }
      }

      // Auto-sum Long. sold from details (A..L) into sumatoriaLongitudSoldadura
      const longSoldChanged =
        'detalleALongSold' in updated ||
        'detalleBLongSold' in updated ||
        'detalleCLongSold' in updated ||
        'detalleDLongSold' in updated ||
        'detallesExtra' in updated;

      const anyExtraLongSold = next.detallesExtra
        ? Object.values(next.detallesExtra).some((d) => Boolean((d?.longSold || '').trim()))
        : false;

      const anyLongSoldValue = Boolean(
        (next.detalleALongSold || '').trim() ||
          (next.detalleBLongSold || '').trim() ||
          (next.detalleCLongSold || '').trim() ||
          (next.detalleDLongSold || '').trim() ||
          anyExtraLongSold
      );

      if (
        !('sumatoriaLongitudSoldadura' in updated) &&
        (longSoldChanged ||
          ((detailChanged || 'tablaRegistro' in updated) &&
            (hasAnyDetailLongSold(next) || anyLongSoldValue)))
      ) {
        next.sumatoriaLongitudSoldadura = computeSumatoriaLongSold(next);
      }
      // Auto-sync detail stamps (REPARAR / REP OK / OK), table OK stamp, and Resultado del Ensayo
      if ('tablaRegistro' in updated) {
        next = syncSectorsFromTablaRegistro(next);
      } else if (
        'detalleAStatus' in updated ||
        'detalleBStatus' in updated ||
        'detalleCStatus' in updated ||
        'detalleDStatus' in updated ||
        'detallesExtra' in updated ||
        'numeroDetalles' in updated ||
        'detallesActivos' in updated
      ) {
        if (next.tablaRegistro.some(hasEnsayoRowData)) {
          next = syncSectorsFromTablaRegistro(next);
        } else if (!('showOkStampTabla1' in updated)) {
          next.showOkStampTabla1 = computeShowOkStamp(next);
          if (next.showOkStampTabla1 && !('resultadoEnsayo' in updated)) {
            next.resultadoEnsayo = 'APROBADO';
          }
        }
      } else if (
        'showOkStampTabla1' in updated &&
        next.showOkStampTabla1 &&
        !('resultadoEnsayo' in updated)
      ) {
        next.resultadoEnsayo = 'APROBADO';
      }
      return next;
    });
  };

  const handleOpenPieza = (
    obra: ObraItem,
    caratula: CaratulaConfig,
    pieza: PiezaItem,
    targetMode: 'cards' | 'preview'
  ) => {
    const alreadyEvaluated = isPiezaEvaluada(pieza);
    const rawBuilt = ensureCorrelativeFallas(
      buildReportForPieza(obra, caratula, pieza, blankReport)
    );
    const built: ReportData = alreadyEvaluated
      ? rawBuilt
      : {
          ...rawBuilt,
          ensayoNumero: String(getNextUtForCaratula(caratula, obra)),
        };

    lastLoadedReportRef.current = built;

    if (alreadyEvaluated) {
      hasUserEditedObrasRef.current = true;
      setObras((prev) =>
        prev.map((o) => {
          if (o.id !== obra.id) return o;
          const updatedObra: ObraItem = {
            ...o,
            caratulas: o.caratulas.map((c) =>
              c.id !== caratula.id
                ? c
                : {
                    ...c,
                    piezas: c.piezas.map((p) =>
                      p.id === pieza.id ? { ...p, reportData: built } : p
                    ),
                  }
            ),
          };
          return syncObraWithReportUpdate(
            updatedObra,
            caratula.id,
            built.ensayoNumero || pieza.ensayoNumero,
            built,
            Boolean(built.resultadoEnsayo)
          );
        })
      );
    }

    hasUserEditedReportRef.current = true;
    setWelderOkNoticeOpen(false);
    setIsApprovedEditUnlocked(built.resultadoEnsayo !== 'APROBADO');
    setSelectedObraId(obra.id);
    setSelectedCaratulaId(caratula.id);
    setActivePiezaId(pieza.id);
    setIsHojaResumenOpen(false);
    skipNextOkNoticeRef.current = true;
    setReport(built);
    handleSetAppMode(targetMode);
    showToast(
      built.resultadoEnsayo === 'APROBADO'
        ? `Planilla abierta en modo protegido (APROBADO): ${pieza.identificacion} (UT Nº ${built.ensayoNumero || '-'})`
        : `Planilla abierta: ${pieza.identificacion} (UT Nº ${built.ensayoNumero || '-'})`
    );
  };

  const handlePrint = () => {
    if (activePiezaId) {
      hasUserEditedObrasRef.current = true;
      setObras((prev) =>
        prev.map((obra) => {
          const matchingCar = obra.caratulas.find((c) =>
            c.piezas.some((p) => p.id === activePiezaId)
          );
          if (!matchingCar) return obra;
          const nextCaratulas = obra.caratulas.map((c) => {
            if (c.id !== matchingCar.id) return c;
            const rawCar: CaratulaConfig = {
              ...c,
              piezas: c.piezas.map((p) =>
                p.id === activePiezaId
                  ? {
                      ...p,
                      ensayoNumero: report.ensayoNumero || p.ensayoNumero,
                      reportData: report,
                    }
                  : p
              ),
            };
            return syncCaratulaAfterPiezaControl(rawCar, activePiezaId, obra);
          });
          const updatedCar = nextCaratulas.find((c) => c.id === matchingCar.id)!;
          const baseObra: ObraItem = {
            ...obra,
            caratulas: nextCaratulas,
            hojasResumen: reconcileCaratulaHojasResumen(obra, updatedCar),
          };
          return syncObraWithReportUpdate(
            baseObra,
            matchingCar.id,
            report.ensayoNumero,
            report,
            true
          );
        })
      );
    }
    window.print();
  };

  const triggerBatchPrintWithTitle = (obraNombre: string, carLetra: string) => {
    const prevTitle = document.title;
    const safeObra = (obraNombre || 'Obra').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safeCar = (carLetra || 'A').replace(/[^a-zA-Z0-9_-]+/g, '_');
    document.title = `END-UT_${safeObra}_Caratula-${safeCar}_Aprobadas`;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 4000);
  };

  const handleExportApprovedPdf = (obra: ObraItem, caratula: CaratulaConfig) => {
    const sorted = sortPiezasForCaratula(caratula.piezas);
    const approvedPiezas = sorted.filter(
      (p) => (p.reportData?.resultadoEnsayo || '') === 'APROBADO'
    );
    if (approvedPiezas.length === 0) {
      showToast(
        `No hay piezas con control APROBADO en Carátula ${caratula.letra} para exportar`
      );
      return;
    }
    const reports = approvedPiezas.map((pieza) =>
      ensureCorrelativeFallas(buildReportForPieza(obra, caratula, pieza, blankReport))
    );
    setBatchExportTarget({ obra, caratula, reports });
    showToast(
      `Preparando 1 PDF con ${reports.length} pieza${reports.length === 1 ? '' : 's'} aprobada${reports.length === 1 ? '' : 's'} (${reports.length * 2} páginas)`
    );
  };

  useEffect(() => {
    if (!batchExportTarget) return;
    let cancelled = false;

    const runPrint = async () => {
      const container = batchPrintContainerRef.current;
      if (container) {
        const imgs = Array.from(container.querySelectorAll('img'));
        await Promise.all(
          imgs.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise<void>((resolve) => {
              const done = () => resolve();
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
              setTimeout(done, 1500);
            });
          })
        );
      }
      if (cancelled) return;
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (!cancelled) {
            triggerBatchPrintWithTitle(
              batchExportTarget.obra.nombre,
              batchExportTarget.caratula.letra
            );
          }
        }, 120);
      });
    };

    void runPrint();
    return () => {
      cancelled = true;
    };
  }, [batchExportTarget]);

  const handleExportFullBackup = () => {
    const payload = {
      version: 1,
      type: 'CINTER_FULL_BACKUP',
      exportedAt: new Date().toISOString(),
      obras,
      activeReport: report,
      customSoldadores,
      removedSoldadores,
      soldadorManualRecords,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `CINTER_Respaldo_Obras_${dateStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast(`Respaldo completo descargado (${obras.length} obra${obras.length === 1 ? '' : 's'})`);
  };

  const handleImportFullBackup = (fileContent: string) => {
    try {
      const parsed = JSON.parse(fileContent);
      if (parsed && Array.isArray(parsed.obras)) {
        hasUserEditedObrasRef.current = true;
        setObras(parsed.obras);
        saveObrasRedundant(parsed.obras);
        setSelectedObraId(null);
        setSelectedCaratulaId(null);
        setActivePiezaId(null);
        setWelderOkNoticeOpen(false);
        setIsApprovedEditUnlocked(false);
        if (parsed.activeReport) {
          const normalized = ensureCorrelativeFallas(parsed.activeReport);
          hasUserEditedReportRef.current = true;
          skipNextOkNoticeRef.current = true;
          setReport(normalized);
          saveReportRedundant(normalized);
        }
        if (Array.isArray(parsed.customSoldadores)) {
          hasUserEditedCustomSoldadoresRef.current = true;
          setCustomSoldadores(parsed.customSoldadores);
          saveCustomSoldadoresRedundant(parsed.customSoldadores);
        }
        if (Array.isArray(parsed.removedSoldadores)) {
          hasUserEditedRemovedSoldadoresRef.current = true;
          setRemovedSoldadores(parsed.removedSoldadores);
          saveRemovedSoldadoresRedundant(parsed.removedSoldadores);
        }
        if (Array.isArray(parsed.soldadorManualRecords)) {
          hasUserEditedSoldadorRecordsRef.current = true;
          setSoldadorManualRecords(parsed.soldadorManualRecords);
          saveSoldadorRecordsRedundant(parsed.soldadorManualRecords);
        }
        handleSetAppMode('obras');
        showToast(
          `Respaldo restaurado: ${parsed.obras.length} obra${
            parsed.obras.length === 1 ? '' : 's'
          } cargada${parsed.obras.length === 1 ? '' : 's'}`
        );
        return;
      }
      if (Array.isArray(parsed)) {
        hasUserEditedObrasRef.current = true;
        setObras(parsed);
        saveObrasRedundant(parsed);
        setSelectedObraId(null);
        setSelectedCaratulaId(null);
        setActivePiezaId(null);
        setWelderOkNoticeOpen(false);
        handleSetAppMode('obras');
        showToast(`Respaldo restaurado: ${parsed.length} obras`);
        return;
      }
      if (parsed && typeof parsed === 'object' && 'identificacionPieza' in parsed) {
        const normalized = ensureCorrelativeFallas(parsed as ReportData);
        hasUserEditedReportRef.current = true;
        setWelderOkNoticeOpen(false);
        skipNextOkNoticeRef.current = true;
        setReport(normalized);
        saveReportRedundant(normalized);
        handleSetAppMode('cards');
        showToast('Se cargó un informe individual desde el archivo seleccionado');
        return;
      }
      showToast('El archivo JSON no corresponde a un respaldo válido de obras');
    } catch {
      showToast('No se pudo leer el archivo de respaldo JSON');
    }
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(report, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `END-UT_${report.obra || 'CINTER'}_UT-${report.ensayoNumero || '1'}_${report.identificacionPieza || 'pieza'}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Reporte exportado exitosamente a archivo JSON');
  };

  const handleImportJson = (importedData: ReportData) => {
    const normalized = ensureCorrelativeFallas(importedData);
    hasUserEditedReportRef.current = true;
    setWelderOkNoticeOpen(false);
    setIsApprovedEditUnlocked(normalized.resultadoEnsayo !== 'APROBADO');
    skipNextOkNoticeRef.current = true;
    setReport(normalized);
    handleSetAppMode('cards');
    showToast('Reporte importado correctamente');
  };

  const handleSaveSignature = (sigData: {
    nombre: string;
    nivel: string;
    certificacion: string;
    signatureImage: string;
  }) => {
    if (isReportLockedRef.current) return;
    updateReport({
      responsableNombre: sigData.nombre,
      responsableNivel: sigData.nivel,
      responsableCertificacion: sigData.certificacion,
      responsableFirma: sigData.signatureImage,
    });
    showToast('Firma y datos del inspector actualizados');
  };

  const handleUploadCroquis = (
    dataUrl: string,
    metadataPatch?: Partial<ReportData>,
    suggestedDescripcion?: string
  ) => {
    if (isReportLockedRef.current) {
      showToast('Planilla bloqueada por aprobación definitiva. Desbloqueala para cambiar el croquis.');
      return;
    }
    const shouldApplyDesc =
      Boolean(suggestedDescripcion) &&
      (!report.descripcionPieza?.trim() ||
        report.descripcionPieza === 'Columna Laminada' ||
        report.descripcionPieza.startsWith('Alcance Carátula'));
    updateReport({
      ...(metadataPatch || {}),
      croquisCustomImage: dataUrl,
      croquisPiezaTipo: 'custom',
      croquisTransform: { x: 0, y: 0, scale: 1 },
      ...(shouldApplyDesc ? { descripcionPieza: suggestedDescripcion } : {}),
    });
    showToast(
      metadataPatch?.sumatoriaLongitudSoldadura
        ? `Croquis y datos cargados (Sumatoria: ${metadataPatch.sumatoriaLongitudSoldadura} mm)`
        : metadataPatch?.espesoresEvaluados
        ? `Croquis y espesores de detalle cargados (${metadataPatch.espesoresEvaluados} mm)`
        : 'Croquis cargado correctamente en la Página 2'
    );
  };

  const activePiezaCtx = activePiezaId
    ? (() => {
        const ctxObra = obras.find((o) =>
          o.caratulas.some((c) => c.piezas.some((p) => p.id === activePiezaId))
        );
        const ctxCaratula = ctxObra?.caratulas.find((c) =>
          c.piezas.some((p) => p.id === activePiezaId)
        );
        const ctxPiezaIndex =
          ctxCaratula?.piezas.findIndex((p) => p.id === activePiezaId) ?? -1;
        const ctxPieza =
          ctxCaratula && ctxPiezaIndex >= 0
            ? ctxCaratula.piezas[ctxPiezaIndex]
            : undefined;
        return ctxObra && ctxCaratula && ctxPieza
          ? { ctxObra, ctxCaratula, ctxPiezaIndex, ctxPieza }
          : null;
      })()
    : null;

  const activeCaratulaFlow = activePiezaCtx
    ? (() => {
        const piezasList = activePiezaCtx.ctxCaratula.piezas;
        const idx = activePiezaCtx.ctxPiezaIndex;
        const prevPieza = idx > 0 ? piezasList[idx - 1] : undefined;

        let copySourcePieza: PiezaItem | undefined;
        for (let i = idx - 1; i >= 0; i--) {
          if (piezasList[i]?.reportData) {
            copySourcePieza = piezasList[i];
            break;
          }
        }

        const nextPendingPieza =
          piezasList.find(
            (p, pIdx) => pIdx > idx && !p.reportData?.resultadoEnsayo
          ) ||
          piezasList.find(
            (p, pIdx) => pIdx < idx && !p.reportData?.resultadoEnsayo
          );

        const nextSequentialPieza =
          idx >= 0 && idx + 1 < piezasList.length ? piezasList[idx + 1] : undefined;

        const nextTargetPieza = nextPendingPieza || nextSequentialPieza;
        const isNextPending = Boolean(nextPendingPieza);

        const evaluated = piezasList.filter((p) =>
          Boolean(p.reportData?.resultadoEnsayo)
        ).length;
        const approved = piezasList.filter(
          (p) => p.reportData?.resultadoEnsayo === 'APROBADO'
        ).length;

        return {
          prevPieza,
          copySourcePieza,
          nextTargetPieza,
          isNextPending,
          caratulaProgress: {
            evaluated,
            total: piezasList.length,
            approved,
            caratulaLetra: activePiezaCtx.ctxCaratula.letra,
            obraNombre: activePiezaCtx.ctxObra.nombre,
          },
        };
      })()
    : null;

  const handleCopyFromPreviousPieza = (sourcePieza: PiezaItem) => {
    if (isReportLocked || !sourcePieza.reportData) return;
    const src = sourcePieza.reportData;
    const nextExtra = src.detallesExtra
      ? Object.fromEntries(
          Object.entries(src.detallesExtra).map(([k, z]) => [
            k,
            {
              espesor: z.espesor || '',
              longSold: z.longSold || '',
              status: 'VACIO' as const,
            },
          ])
        )
      : undefined;

    updateReport({
      instrumento: src.instrumento,
      instrumentoOtroNombre: src.instrumentoOtroNombre,
      rangoAplicado: src.rangoAplicado,
      gananciaReferencia: src.gananciaReferencia,
      correccionTransferencia: src.correccionTransferencia,
      gananciaBarrido: src.gananciaBarrido,
      gananciaExploracion: src.gananciaExploracion,
      soldadoresInvolucrados: src.soldadoresInvolucrados
        ? [...src.soldadoresInvolucrados]
        : [],
      soldadorCuno: src.soldadorCuno,
      operadorMSRSA: src.operadorMSRSA,
      cordonesSoldaduraPC: src.cordonesSoldaduraPC,
      empalmeATope: src.empalmeATope,
      espesoresEvaluados: src.espesoresEvaluados,
      palpadorNormalEvaluacion: src.palpadorNormalEvaluacion,
      numeroDetalles: src.numeroDetalles,
      detallesActivos: src.detallesActivos ? [...src.detallesActivos] : undefined,
      detalleAEspesor: src.detalleAEspesor,
      detalleAStatus: 'VACIO',
      detalleALongSold: src.detalleALongSold,
      detalleBEspesor: src.detalleBEspesor,
      detalleBStatus: 'VACIO',
      detalleBLongSold: src.detalleBLongSold,
      detalleCEspesor: src.detalleCEspesor,
      detalleCStatus: 'VACIO',
      detalleCLongSold: src.detalleCLongSold,
      detalleDEspesor: src.detalleDEspesor,
      detalleDStatus: 'VACIO',
      detalleDLongSold: src.detalleDLongSold,
      detallesExtra: nextExtra,
      espesorAla: src.espesorAla,
      espesorPlaca: src.espesorPlaca,
      sumatoriaLongitudSoldadura: src.sumatoriaLongitudSoldadura,
      responsableNombre: src.responsableNombre,
      responsableNivel: src.responsableNivel,
      responsableCertificacion: src.responsableCertificacion,
      responsableFirma: src.responsableFirma,
      showResponsableStamp: src.showResponsableStamp,
      soldadoresUnidadesEditadas: undefined,
    });
    showToast(
      `Configuración técnica copiada de ${sourcePieza.identificacion} (equipo, soldadores y espesores)`
    );
  };

  const prevPieceCopyInfo =
    activeCaratulaFlow?.copySourcePieza && !isReportLocked
      ? {
          label: activeCaratulaFlow.copySourcePieza.identificacion,
          onCopy: () =>
            activeCaratulaFlow.copySourcePieza &&
            handleCopyFromPreviousPieza(activeCaratulaFlow.copySourcePieza),
        }
      : undefined;

  const nextPieceInfo =
    activePiezaCtx && activeCaratulaFlow?.nextTargetPieza
      ? {
          label: activeCaratulaFlow.isNextPending
            ? `Siguiente pendiente: ${activeCaratulaFlow.nextTargetPieza.identificacion}`
            : `Siguiente: ${activeCaratulaFlow.nextTargetPieza.identificacion}`,
          isPending: activeCaratulaFlow.isNextPending,
          onGo: () =>
            activeCaratulaFlow.nextTargetPieza &&
            handleOpenPieza(
              activePiezaCtx.ctxObra,
              activePiezaCtx.ctxCaratula,
              activeCaratulaFlow.nextTargetPieza,
              appMode === 'preview' ? 'preview' : 'cards'
            ),
        }
      : undefined;

  return (
    <div className="app-shell min-h-screen bg-slate-200/90 print:bg-white print:min-h-0 flex flex-col font-sans selection:bg-blue-200 dark:selection:bg-blue-800">
      {/* Unified Sticky Top Shell (Main Toolbar + Carga UT Context Bar) */}
      <div className="no-print sticky top-0 z-40 w-full">
        <Toolbar
          appMode={appMode}
          setAppMode={handleSetAppMode}
          onGoToAllObras={handleGoToAllObras}
          onGoToCargaUt={handleGoToCargaUt}
          onPrint={handlePrint}
          onExportFullBackup={handleExportFullBackup}
          onImportFullBackup={handleImportFullBackup}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onOpenPdfComparison={() => setShowOriginalPdfModal(true)}
          onUploadCroquis={handleUploadCroquis}
          isReportLocked={isReportLocked}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
        />

        {/* Active Report Navigation, Sub-mode Switcher & Continuous Piece Flow Bar */}
        {appMode !== 'obras' && appMode !== 'soldadores' && (() => {
          const prevPieza = activeCaratulaFlow?.prevPieza;
          const nextTargetPieza = activeCaratulaFlow?.nextTargetPieza;
          const isNextPending = Boolean(activeCaratulaFlow?.isNextPending);

          const statusLabel = report.resultadoEnsayo || 'PENDIENTE';
          const statusBadgeClass =
            report.resultadoEnsayo === 'APROBADO'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : report.resultadoEnsayo === 'RECHAZADO'
              ? 'bg-red-50 text-red-800 border-red-300'
              : report.resultadoEnsayo === 'CONDICIONAL'
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : 'bg-slate-100 text-slate-600 border-slate-300';

          return (
            <div className="w-full bg-slate-200/95 dark:bg-[#0b1120]/95 backdrop-blur-sm border-b border-slate-300/80 dark:border-slate-800/90 shadow-xs">
              <div className="max-w-7xl mx-auto w-full px-3 py-2 sm:px-4 md:px-6 sm:py-2.5 md:py-3 flex justify-center">
                <div
                  className={`w-full ${
                    appMode === 'split' ? 'max-w-7xl' : 'max-w-5xl'
                  } bg-white border border-slate-200 rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 shadow-xs space-y-2 sm:space-y-2.5 text-xs`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    {/* Left: Breadcrumb + Live Status + Auto-saved */}
                    <div className="flex flex-wrap items-center gap-2 text-slate-600 min-w-0">
                      {activePiezaCtx ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedObraId(activePiezaCtx.ctxObra.id);
                              setSelectedCaratulaId(null);
                              handleSetAppMode('obras');
                            }}
                            className="font-bold text-slate-900 hover:text-blue-700 hover:underline"
                          >
                            {activePiezaCtx.ctxObra.nombre}
                          </button>
                          <span aria-hidden="true">/</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedObraId(activePiezaCtx.ctxObra.id);
                              setSelectedCaratulaId(activePiezaCtx.ctxCaratula.id);
                              handleSetAppMode('obras');
                            }}
                            className="hover:text-blue-700 hover:underline font-medium"
                          >
                            Carátula {activePiezaCtx.ctxCaratula.letra}
                          </button>
                          <span aria-hidden="true">/</span>
                          <span className="font-bold text-blue-700">
                            {activePiezaCtx.ctxPieza.identificacion} (UT Nº{' '}
                            {report.ensayoNumero || activePiezaCtx.ctxPieza.ensayoNumero || '-'})
                          </span>
                        </>
                      ) : (
                        <span className="font-bold text-slate-800">
                          {report.obra || 'Obra'} · {report.identificacionPieza || 'Planilla libre'} (UT Nº{' '}
                          {report.ensayoNumero || '-'})
                        </span>
                      )}

                      <span
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-bold uppercase ${statusBadgeClass}`}
                      >
                        {statusLabel}
                      </span>

                      <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-emerald-700 font-medium">
                        <CheckCircle className="w-3 h-3" />
                        <span>Guardado automático</span>
                      </span>
                    </div>

                    {isReportApproved && (
                      <div className="flex items-center gap-2 shrink-0">
                        {isReportLocked ? (
                          <>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10.5px] font-bold">
                              <Lock className="w-3 h-3" />
                              <span>Planilla bloqueada (Aprobado definitivo)</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsApprovedEditUnlocked(true);
                                showToast('Edición habilitada temporalmente para esta pieza aprobada');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold transition-colors whitespace-nowrap"
                              title="Habilitar edición excepcional sobre una pieza con aprobado definitivo"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Desbloquear edición</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold">
                              <Unlock className="w-3 h-3" />
                              <span>Edición habilitada</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsApprovedEditUnlocked(false);
                                showToast('Planilla bloqueada nuevamente (Aprobado definitivo)');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold transition-colors whitespace-nowrap"
                              title="Proteger esta planilla contra modificaciones accidentales"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>Bloquear planilla</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Carga UT Sub-Views & Continuous Piece Navigation Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                    {/* Left: Sub-views inside Carga UT */}
                    <div
                      className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
                      role="tablist"
                      aria-label="Vistas de Carga UT"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={appMode === 'cards'}
                        onClick={() => handleSetAppMode('cards')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all whitespace-nowrap ${
                          appMode === 'cards'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Tarjetas</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={appMode === 'preview'}
                        onClick={() => handleSetAppMode('preview')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all whitespace-nowrap ${
                          appMode === 'preview'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Vista Informe</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={appMode === 'split'}
                        onClick={() => handleSetAppMode('split')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all whitespace-nowrap ${
                          appMode === 'split'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                        }`}
                      >
                        <Columns className="w-3.5 h-3.5" />
                        <span>Vista Dividida</span>
                      </button>
                    </div>

                    {/* Right: Continuous Piece Navigation */}
                    {activePiezaCtx && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedObraId(activePiezaCtx.ctxObra.id);
                            setSelectedCaratulaId(activePiezaCtx.ctxCaratula.id);
                            handleSetAppMode('obras');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Volver a Lista de Piezas</span>
                        </button>

                        <button
                          type="button"
                          disabled={!prevPieza}
                          onClick={() =>
                            prevPieza &&
                            handleOpenPieza(
                              activePiezaCtx.ctxObra,
                              activePiezaCtx.ctxCaratula,
                              prevPieza,
                              appMode === 'preview' ? 'preview' : 'cards'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-semibold whitespace-nowrap"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Anterior</span>
                        </button>

                        {nextTargetPieza && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPieza(
                                activePiezaCtx.ctxObra,
                                activePiezaCtx.ctxCaratula,
                                nextTargetPieza,
                                appMode === 'preview' ? 'preview' : 'cards'
                              )
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap text-white ${
                              isNextPending
                                ? 'bg-blue-600 hover:bg-blue-700'
                                : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 dark:border dark:border-slate-600'
                            }`}
                          >
                            <span>
                              {isNextPending
                                ? `Siguiente pendiente: ${nextTargetPieza.identificacion}`
                                : `Siguiente: ${nextTargetPieza.identificacion}`}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Toast Alert */}
      {toastMessage && (
        <div className="no-print fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main
        className={`flex-1 max-w-7xl mx-auto w-full px-4 pb-4 md:px-6 md:pb-6 ${
          appMode !== 'obras' && appMode !== 'soldadores' ? 'pt-3 md:pt-4' : 'pt-4 md:pt-6'
        } print:p-0 print:m-0 print:max-w-none print:w-full print:block flex flex-col items-center`}
      >

        {/* MODE 0: OBRAS, CARÁTULAS Y PIEZAS */}
        {appMode === 'obras' && !batchExportTarget && (
          <div className="w-full animate-in fade-in duration-150">
            <ObrasWorkspace
              obras={obras}
              onChangeObras={(updated) => {
                hasUserEditedObrasRef.current = true;
                setObras(updated);
                saveObrasRedundant(updated);
                if (
                  activePiezaId &&
                  !updated.some((o) =>
                    o.caratulas.some((c) => c.piezas.some((p) => p.id === activePiezaId))
                  )
                ) {
                  setActivePiezaId(null);
                }
              }}
              selectedObraId={selectedObraId}
              setSelectedObraId={setSelectedObraId}
              selectedCaratulaId={selectedCaratulaId}
              setSelectedCaratulaId={setSelectedCaratulaId}
              activePiezaId={activePiezaId}
              onOpenPieza={handleOpenPieza}
              onExportApprovedPdf={handleExportApprovedPdf}
              onNotify={showToast}
              onHojaPreviewChange={setIsHojaResumenOpen}
              customSoldadores={customSoldadores}
              removedSoldadores={removedSoldadores}
            />
          </div>
        )}

        {/* MODE 0.5: SOLDADORES */}
        {appMode === 'soldadores' && (
          <div className="w-full animate-in fade-in duration-150">
            <SoldadoresWorkspace
              obras={obras}
              onChangeObras={(updated) => {
                hasUserEditedObrasRef.current = true;
                setObras(updated);
                saveObrasRedundant(updated);
                if (activePiezaId) {
                  for (const o of updated) {
                    for (const c of o.caratulas) {
                      const found = c.piezas.find((p) => p.id === activePiezaId);
                      if (found?.reportData && found.reportData !== reportRef.current) {
                        lastLoadedReportRef.current = found.reportData;
                        skipNextOkNoticeRef.current = true;
                        setReport(found.reportData);
                      }
                    }
                  }
                }
              }}
              customSoldadores={customSoldadores}
              onChangeCustomSoldadores={(updated) => {
                hasUserEditedCustomSoldadoresRef.current = true;
                setCustomSoldadores(updated);
                saveCustomSoldadoresRedundant(updated);
              }}
              removedSoldadores={removedSoldadores}
              onChangeRemovedSoldadores={(updated) => {
                hasUserEditedRemovedSoldadoresRef.current = true;
                setRemovedSoldadores(updated);
                saveRemovedSoldadoresRedundant(updated);
              }}
              manualRecords={soldadorManualRecords}
              onChangeManualRecords={(updated) => {
                hasUserEditedSoldadorRecordsRef.current = true;
                setSoldadorManualRecords(updated);
                saveSoldadorRecordsRedundant(updated);
              }}
              onOpenPieza={handleOpenPieza}
              onNotify={showToast}
            />
          </div>
        )}

        {/* BATCH EXPORT VIEW: ALL APPROVED PIECES OF A CARÁTULA IN 1 SINGLE PDF */}
        {appMode === 'obras' && batchExportTarget && (
          <div className="w-full flex flex-col items-center animate-in fade-in duration-150">
            <div className="no-print w-full max-w-[210mm] mb-4 bg-white p-3.5 rounded-xl shadow-sm border border-slate-300 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Exportar todo a PDF · {batchExportTarget.obra.nombre} · Carátula{' '}
                  {batchExportTarget.caratula.letra}
                </div>
                <div className="text-[11px] text-slate-600">
                  {batchExportTarget.reports.length} pieza
                  {batchExportTarget.reports.length === 1 ? '' : 's'} con control{' '}
                  <span className="font-bold text-emerald-700">APROBADO</span> en 1 solo archivo (
                  {batchExportTarget.reports.length * 2} páginas A4)
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBatchExportTarget(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerBatchPrintWithTitle(
                      batchExportTarget.obra.nombre,
                      batchExportTarget.caratula.letra
                    )
                  }
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg text-xs shadow transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Guardar / Imprimir 1 PDF</span>
                </button>
              </div>
            </div>

            <div
              ref={batchPrintContainerRef}
              className="sheet-container flex flex-col items-center gap-8 print:gap-0 print:block w-full"
            >
              {batchExportTarget.reports.map((rep, idx) => {
                const isLastReport = idx === batchExportTarget.reports.length - 1;
                return (
                  <React.Fragment key={`${rep.identificacionPieza}-${rep.ensayoNumero}-${idx}`}>
                    <div className="print-page-break w-full flex justify-center print:block">
                      <ReportPage1
                        data={rep}
                        onChange={() => {}}
                        isPrintMode={true}
                      />
                    </div>
                    <div
                      className={`${
                        !isLastReport ? 'print-page-break' : ''
                      } w-full flex justify-center print:block`}
                    >
                      <ReportPage2
                        data={rep}
                        onChange={() => {}}
                        isPrintMode={true}
                      />
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* MODE 1: TARJETAS DE CARGA (Card-based form) */}
        {appMode === 'cards' && (
          <div className="w-full animate-in fade-in duration-150">
            <CardsEditor
              data={report}
              onChange={updateReport}
              onOpenSignature={() => setIsSignatureModalOpen(true)}
              onGoToPreview={() => handleSetAppMode('preview')}
              onPrint={handlePrint}
              isLocked={isReportLocked}
              customSoldadores={customSoldadores}
              removedSoldadores={removedSoldadores}
              onAddCustomSoldador={handleAddCustomSoldador}
              caratulaProgress={activeCaratulaFlow?.caratulaProgress}
              prevPieceCopyInfo={prevPieceCopyInfo}
              nextPieceInfo={nextPieceInfo}
            />
          </div>
        )}

        {/* MODE 2: VISTA PREVIA DEL INFORME (Document Preview) */}
        {appMode === 'preview' && (
          <div className="w-full flex flex-col items-center animate-in fade-in duration-150">
            {/* Preview Navigation Header */}
            <div className="no-print w-full max-w-[210mm] mb-4 bg-white p-3 rounded-xl shadow-sm border border-slate-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSetAppMode('cards')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                  <span>Volver a Tarjetas</span>
                </button>
                <span className="text-slate-300">|</span>
                <span className="text-xs font-semibold text-slate-700">Ver Páginas:</span>
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveView('both')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      activeView === 'both' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    Ambas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page1')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      activeView === 'page1' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    Página 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page2')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      activeView === 'page2' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    Página 2
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  {isReportLocked
                    ? '(Planilla bloqueada por aprobado definitivo)'
                    : '(Haga clic sobre cualquier casilla para editar en la hoja)'}
                </span>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg text-xs shadow transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / Guardar PDF</span>
                </button>
              </div>
            </div>

            {/* Document Preview Pages */}
            <div className="sheet-container flex flex-col items-center gap-8 print:gap-0 print:block w-full">
              {(activeView === 'both' || activeView === 'page1') && (
                <div className={`${activeView === 'both' ? 'print-page-break' : ''} w-full flex justify-center print:block`}>
                  <ReportPage1
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                    isLocked={isReportLocked}
                    customSoldadores={customSoldadores}
                    removedSoldadores={removedSoldadores}
                  />
                </div>
              )}

              {(activeView === 'both' || activeView === 'page2') && (
                <div className="w-full flex justify-center print:block">
                  <ReportPage2
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                    isLocked={isReportLocked}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE 3: VISTA DIVIDIDA (Cards on Left, Live Document on Right) */}
        {appMode === 'split' && (
          <div className="w-full grid grid-cols-12 gap-6 items-start print:hidden">
            {/* Left Column: Cards */}
            <div className="col-span-12 lg:col-span-6 lg:h-[calc(100vh-215px)] lg:overflow-y-auto lg:pr-2">
              <CardsEditor
                data={report}
                onChange={updateReport}
                onOpenSignature={() => setIsSignatureModalOpen(true)}
                onGoToPreview={() => handleSetAppMode('preview')}
                onPrint={handlePrint}
                isLocked={isReportLocked}
                customSoldadores={customSoldadores}
                removedSoldadores={removedSoldadores}
                onAddCustomSoldador={handleAddCustomSoldador}
                caratulaProgress={activeCaratulaFlow?.caratulaProgress}
                prevPieceCopyInfo={prevPieceCopyInfo}
                nextPieceInfo={nextPieceInfo}
              />
            </div>

            {/* Right Column: Live Document Preview */}
            <div className="col-span-12 lg:col-span-6 lg:h-[calc(100vh-215px)] lg:overflow-y-auto flex flex-col items-center bg-slate-300/60 p-4 rounded-2xl border border-slate-300">
              <div className="w-full flex items-center justify-between mb-3 bg-white p-2 px-3 rounded-lg border border-slate-300 text-xs">
                <span className="font-bold text-slate-800">Vista Previa en Vivo (A4 Oficial)</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveView('both')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      activeView === 'both' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600'
                    }`}
                  >
                    Ambas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page1')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      activeView === 'page1' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600'
                    }`}
                  >
                    Pág 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page2')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      activeView === 'page2' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600'
                    }`}
                  >
                    Pág 2
                  </button>
                </div>
              </div>

              {/* Scaled Preview for Side-by-side */}
              <div className="transform origin-top scale-[0.72] w-[210mm] flex flex-col gap-6">
                {(activeView === 'both' || activeView === 'page1') && (
                  <ReportPage1
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                    isLocked={isReportLocked}
                    customSoldadores={customSoldadores}
                    removedSoldadores={removedSoldadores}
                  />
                )}
                {(activeView === 'both' || activeView === 'page2') && (
                  <ReportPage2
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                    isLocked={isReportLocked}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* ALWAYS PRESENT FOR PRINTING: Hidden in screen if not in Preview mode, active during print */}
        {appMode !== 'preview' && appMode !== 'soldadores' && !(appMode === 'obras' && isHojaResumenOpen) && (
          <div className="hidden print:block w-full">
            <div className="print-page-break w-full">
              <ReportPage1
                data={report}
                onChange={updateReport}
                onEditSignature={() => setIsSignatureModalOpen(true)}
                isPrintMode={true}
                customSoldadores={customSoldadores}
                removedSoldadores={removedSoldadores}
              />
            </div>
            <div className="w-full">
              <ReportPage2
                data={report}
                onChange={updateReport}
                onEditSignature={() => setIsSignatureModalOpen(true)}
                isPrintMode={true}
              />
            </div>
          </div>
        )}
      </main>

      {/* Signature Configuration Modal */}
      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        nombre={report.responsableNombre}
        nivel={report.responsableNivel}
        certificacion={report.responsableCertificacion}
        signatureImage={report.responsableFirma}
        onSave={handleSaveSignature}
      />

      {/* Welder Assignment Notice Card Modal on Report OK */}
      <WelderOkNoticeModal
        isOpen={welderOkNoticeOpen}
        report={report}
        allSoldadorOptions={getActiveSoldadoresRoster(customSoldadores, removedSoldadores)}
        onConfirm={handleConfirmWelderOkNotice}
        onClose={() => setWelderOkNoticeOpen(false)}
        onAddCustomSoldador={handleAddCustomSoldador}
      />

      {/* Reference PDF Comparison Modal */}
      {showOriginalPdfModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full h-[90vh] flex flex-col overflow-hidden border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" />
                <span className="font-bold text-sm">
                  Planilla Modelo Actualizada de Referencia (PC_C41000 / RFA-09-52-01/07)
                </span>
              </div>
              <button
                onClick={() => setShowOriginalPdfModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2 flex items-center justify-center">
              {typeof window !== 'undefined' && window.location.protocol === 'file:' ? (
                <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md text-center space-y-2 text-xs text-slate-600">
                  <p className="font-bold text-slate-900 text-sm">
                    Modo Offline Local
                  </p>
                  <p>
                    El PDF modelo de referencia no se incrusta en el archivo HTML offline para mantenerlo liviano y rápido sin internet.
                  </p>
                </div>
              ) : (
                <iframe
                  src="/assets/aistudio/PC_C41000_66e0c789.pdf"
                  title="PDF Modelo Actualizado"
                  className="w-full h-full rounded border border-slate-300"
                />
              )}
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex justify-between items-center">
              <span>Este visor muestra el PDF modelo actualizado para contrastar la fidelidad del formato digital.</span>
              <button
                type="button"
                onClick={() => setShowOriginalPdfModal(false)}
                className="px-3 py-1 bg-slate-800 text-white font-medium rounded text-xs"
              >
                Cerrar Visor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
