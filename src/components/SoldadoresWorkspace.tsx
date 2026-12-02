import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CaratulaConfig,
  ObraItem,
  PiezaItem,
  ReportData,
  SoldadorManualRecord,
  SoldadorOption,
  SoldadorUnitOverride,
} from '../types';
import {
  buildSoldadoresLedgerEntries,
  computeSoldadoresBreakdownForReport,
  createSoldadorOption,
  extractSoldadorCuno,
  extractSoldadorDisplayName,
  formatIsoToShortDate,
  formatSoldadoresLabel,
  formatWeldUnits,
  getActiveSoldadoresRoster,
  getReportSoldadores,
  isPiezaLocked,
  isReportCompletedForSoldadores,
  parseDateToIso,
  roundWeldUnits,
  SOLDADORES_CALIFICADOS,
} from '../utils';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Download,
  Edit3,
  Filter,
  Flame,
  FolderKanban,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CinterLogo } from './CinterLogo';
import {
  ObraWelderGroup,
  WelderObraChartsView,
  WelderSummaryRow,
  WelderTimelineChartView,
  WelderTotalsChartView,
} from './WelderPerformanceCharts';

interface SoldadoresWorkspaceProps {
  obras: ObraItem[];
  onChangeObras: (updated: ObraItem[]) => void;
  customSoldadores: SoldadorOption[];
  onChangeCustomSoldadores: (updated: SoldadorOption[]) => void;
  removedSoldadores: string[];
  onChangeRemovedSoldadores: (updated: string[]) => void;
  manualRecords: SoldadorManualRecord[];
  onChangeManualRecords: (updated: SoldadorManualRecord[]) => void;
  onOpenPieza: (
    obra: ObraItem,
    caratula: CaratulaConfig,
    pieza: PiezaItem,
    targetMode: 'cards' | 'preview'
  ) => void;
  onNotify: (msg: string) => void;
}

interface ReportEditTarget {
  obraId: string;
  caratulaId: string;
  piezaId: string;
}

interface WelderDraftAllocation {
  aprobadas: string;
  rechazadas: string;
  fecha: string;
  notas: string;
  isEdited: boolean;
}

interface ReportModalDraft {
  obraId: string;
  caratulaId: string;
  piezaId: string;
  obraNombre: string;
  caratulaLetra: string;
  identificacionPieza: string;
  ensayoNumero: string;
  dictamen: ReportData['resultadoEnsayo'];
  isLocked: boolean;
  involvedWelders: string[];
  defectAssignments: Record<number, string>;
  allocOverrides: Record<string, WelderDraftAllocation>;
}

interface DeleteWelderTarget {
  label: string;
  nombre: string;
  manualCount: number;
  reportCount: number;
}

const todayShortDate = (): string =>
  new Date().toLocaleDateString('es-AR', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  });

export const SoldadoresWorkspace: React.FC<SoldadoresWorkspaceProps> = ({
  obras,
  onChangeObras,
  customSoldadores,
  onChangeCustomSoldadores,
  removedSoldadores,
  onChangeRemovedSoldadores,
  manualRecords,
  onChangeManualRecords,
  onOpenPieza,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'resumen' | 'por_obra' | 'detalle'>('resumen');
  const [summaryViewMode, setSummaryViewMode] = useState<'lista' | 'tarjetas' | 'grafico'>('lista');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedObraFilter, setSelectedObraFilter] = useState<string>('TODAS');
  const [selectedSoldadorFilter, setSelectedSoldadorFilter] = useState<string>('TODOS');
  const [dateFromIso, setDateFromIso] = useState('');
  const [dateToIso, setDateToIso] = useState('');
  const [showAllRosterInSummary, setShowAllRosterInSummary] = useState(false);

  // Modals
  const [reportDraft, setReportDraft] = useState<ReportModalDraft | null>(null);
  const [draftWelderSearch, setDraftWelderSearch] = useState('');
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [editingManualId, setEditingManualId] = useState<string | null>(null);
  const [manualForm, setManualForm] = useState({
    soldadorLabel: '',
    fecha: todayShortDate(),
    obraNombre: '',
    caratulaLetra: '',
    identificacionPieza: '',
    ensayoNumero: '',
    aprobadas: '1',
    rechazadas: '0',
    notas: '',
  });

  const [isRosterModalOpen, setIsRosterModalOpen] = useState(false);
  const [newSoldadorNombre, setNewSoldadorNombre] = useState('');
  const [newSoldadorCuno, setNewSoldadorCuno] = useState('');
  const newSoldadorInputRef = useRef<HTMLInputElement>(null);

  const [deleteWelderTarget, setDeleteWelderTarget] = useState<DeleteWelderTarget | null>(null);
  const [deleteAlsoRecords, setDeleteAlsoRecords] = useState(true);
  const [deleteFromRoster, setDeleteFromRoster] = useState(true);

  const removedSet = useMemo(
    () => new Set(removedSoldadores.map((s) => s.trim())),
    [removedSoldadores]
  );

  // Complete merged active roster (respecting deleted welders)
  const allWeldersRoster = useMemo(() => {
    const map = new Map<string, SoldadorOption>();
    for (const s of getActiveSoldadoresRoster(customSoldadores, removedSoldadores)) {
      map.set(s.label, s);
    }
    for (const mr of manualRecords) {
      if (mr.soldadorLabel && !removedSet.has(mr.soldadorLabel) && !map.has(mr.soldadorLabel)) {
        map.set(mr.soldadorLabel, {
          nombre: extractSoldadorDisplayName(mr.soldadorLabel),
          cuno: extractSoldadorCuno(mr.soldadorLabel),
          label: mr.soldadorLabel,
        });
      }
    }
    for (const o of obras) {
      for (const c of o.caratulas) {
        for (const p of c.piezas) {
          const list = p.reportData
            ? getReportSoldadores(p.reportData)
            : p.soldadorCuno
            ? [p.soldadorCuno]
            : [];
          for (const w of list) {
            if (w && !removedSet.has(w) && !map.has(w)) {
              map.set(w, {
                nombre: extractSoldadorDisplayName(w),
                cuno: extractSoldadorCuno(w),
                label: w,
              });
            }
          }
        }
      }
    }
    return Array.from(map.values());
  }, [customSoldadores, removedSoldadores, removedSet, manualRecords, obras]);

  // All ledger entries across completed reports + manual records
  const allLedgerEntries = useMemo(
    () => buildSoldadoresLedgerEntries(obras, manualRecords),
    [obras, manualRecords]
  );

  // Completed reports needing welder selection, error attribution, or unit review
  const attentionReports = useMemo(() => {
    const list: Array<{
      obra: ObraItem;
      caratula: CaratulaConfig;
      pieza: PiezaItem;
      reason: 'sin_soldador' | 'error_sin_asignar' | 'sin_unidades';
      defectCount: number;
    }> = [];

    for (const obra of obras) {
      if (selectedObraFilter !== 'TODAS' && obra.nombre !== selectedObraFilter) continue;
      for (const car of obra.caratulas) {
        for (const pieza of car.piezas) {
          const rd = pieza.reportData;
          if (!rd || !isReportCompletedForSoldadores(rd)) continue;
          const bd = computeSoldadoresBreakdownForReport(rd);
          const hasEditedUnits = bd.allocations.some((a) => a.aprobadas + a.rechazadas > 0);
          if (bd.involvedWelders.length === 0) {
            list.push({
              obra,
              caratula: car,
              pieza,
              reason: 'sin_soldador',
              defectCount: bd.defectRows.length,
            });
          } else if (
            bd.unassignedDefectIndices.length > 0 ||
            bd.implicitRejectionUnassigned
          ) {
            list.push({
              obra,
              caratula: car,
              pieza,
              reason: 'error_sin_asignar',
              defectCount: bd.defectRows.length,
            });
          } else if (bd.totalUnidades <= 0 && !hasEditedUnits) {
            list.push({
              obra,
              caratula: car,
              pieza,
              reason: 'sin_unidades',
              defectCount: bd.defectRows.length,
            });
          }
        }
      }
    }
    return list;
  }, [obras, selectedObraFilter]);

  // Available Obra names for filter dropdown
  const obraOptions = useMemo(() => {
    const names = new Set<string>();
    for (const o of obras) {
      if (o.nombre.trim()) names.add(o.nombre.trim());
    }
    for (const mr of manualRecords) {
      if (mr.obraNombre.trim()) names.add(mr.obraNombre.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [obras, manualRecords]);

  // Filtered ledger entries
  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allLedgerEntries.filter((entry) => {
      if (selectedObraFilter !== 'TODAS' && entry.obraNombre !== selectedObraFilter) {
        return false;
      }
      if (
        selectedSoldadorFilter !== 'TODOS' &&
        entry.soldadorLabel !== selectedSoldadorFilter
      ) {
        return false;
      }
      if (dateFromIso && (!entry.fechaIso || entry.fechaIso < dateFromIso)) {
        return false;
      }
      if (dateToIso && (!entry.fechaIso || entry.fechaIso > dateToIso)) {
        return false;
      }
      if (q) {
        const hay = `${entry.soldadorLabel} ${entry.obraNombre} ${entry.identificacionPieza} ${entry.ensayoNumero} ${entry.fecha} ${entry.notas || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allLedgerEntries,
    selectedObraFilter,
    selectedSoldadorFilter,
    dateFromIso,
    dateToIso,
    searchTerm,
  ]);

  // Summary per welder
  const welderSummaryRows = useMemo(() => {
    const byWelder = new Map<string, WelderSummaryRow>();

    if (showAllRosterInSummary) {
      const q = searchTerm.trim().toLowerCase();
      for (const s of allWeldersRoster) {
        if (selectedSoldadorFilter !== 'TODOS' && s.label !== selectedSoldadorFilter) {
          continue;
        }
        if (q && !s.label.toLowerCase().includes(q)) continue;
        byWelder.set(s.label, {
          soldadorLabel: s.label,
          cuno: s.cuno,
          nombre: s.nombre,
          registrosCount: 0,
          aprobadas: 0,
          rechazadas: 0,
          totalUnidades: 0,
          porcentajeRechazo: 0,
          porcentajeAprobacion: 0,
          ultimaFecha: '',
          ultimaFechaIso: '',
          hasUnassignedErrors: false,
        });
      }
    }

    for (const e of filteredEntries) {
      const existing = byWelder.get(e.soldadorLabel) || {
        soldadorLabel: e.soldadorLabel,
        cuno: e.cuno,
        nombre: e.nombre,
        registrosCount: 0,
        aprobadas: 0,
        rechazadas: 0,
        totalUnidades: 0,
        porcentajeRechazo: 0,
        porcentajeAprobacion: 0,
        ultimaFecha: '',
        ultimaFechaIso: '',
        hasUnassignedErrors: false,
      };

      existing.registrosCount += 1;
      existing.aprobadas = roundWeldUnits(existing.aprobadas + e.aprobadas);
      existing.rechazadas = roundWeldUnits(existing.rechazadas + e.rechazadas);
      existing.totalUnidades = roundWeldUnits(existing.aprobadas + existing.rechazadas);
      existing.porcentajeRechazo =
        existing.totalUnidades > 0
          ? Math.round((existing.rechazadas / existing.totalUnidades) * 1000) / 10
          : 0;
      existing.porcentajeAprobacion =
        existing.totalUnidades > 0
          ? Math.round((existing.aprobadas / existing.totalUnidades) * 1000) / 10
          : 0;
      if (e.hasUnassignedErrors) existing.hasUnassignedErrors = true;
      if (
        e.fecha &&
        (!existing.ultimaFecha ||
          (e.fechaIso &&
            (!existing.ultimaFechaIso || e.fechaIso > existing.ultimaFechaIso)))
      ) {
        existing.ultimaFecha = e.fecha;
        existing.ultimaFechaIso = e.fechaIso;
      }

      byWelder.set(e.soldadorLabel, existing);
    }

    return Array.from(byWelder.values()).sort((a, b) => {
      if (b.totalUnidades !== a.totalUnidades) {
        return b.totalUnidades - a.totalUnidades;
      }
      return a.nombre.localeCompare(b.nombre);
    });
  }, [
    filteredEntries,
    showAllRosterInSummary,
    allWeldersRoster,
    searchTerm,
    selectedSoldadorFilter,
  ]);

  // Summary grouped by Obra and Welder
  const obraGroupedSummary = useMemo((): ObraWelderGroup[] => {
    const byObra = new Map<
      string,
      {
        registrosCount: number;
        aprobadas: number;
        rechazadas: number;
        byWelder: Map<string, WelderSummaryRow>;
      }
    >();

    for (const e of filteredEntries) {
      const obraName = (e.obraNombre || '').trim() || 'Sin obra';
      let group = byObra.get(obraName);
      if (!group) {
        group = {
          registrosCount: 0,
          aprobadas: 0,
          rechazadas: 0,
          byWelder: new Map<string, WelderSummaryRow>(),
        };
        byObra.set(obraName, group);
      }

      group.registrosCount += 1;
      group.aprobadas = roundWeldUnits(group.aprobadas + e.aprobadas);
      group.rechazadas = roundWeldUnits(group.rechazadas + e.rechazadas);

      const existing = group.byWelder.get(e.soldadorLabel) || {
        soldadorLabel: e.soldadorLabel,
        cuno: e.cuno,
        nombre: e.nombre,
        registrosCount: 0,
        aprobadas: 0,
        rechazadas: 0,
        totalUnidades: 0,
        porcentajeRechazo: 0,
        porcentajeAprobacion: 0,
        ultimaFecha: '',
        ultimaFechaIso: '',
        hasUnassignedErrors: false,
      };

      existing.registrosCount += 1;
      existing.aprobadas = roundWeldUnits(existing.aprobadas + e.aprobadas);
      existing.rechazadas = roundWeldUnits(existing.rechazadas + e.rechazadas);
      existing.totalUnidades = roundWeldUnits(existing.aprobadas + existing.rechazadas);
      existing.porcentajeRechazo =
        existing.totalUnidades > 0
          ? Math.round((existing.rechazadas / existing.totalUnidades) * 1000) / 10
          : 0;
      existing.porcentajeAprobacion =
        existing.totalUnidades > 0
          ? Math.round((existing.aprobadas / existing.totalUnidades) * 1000) / 10
          : 0;
      if (e.hasUnassignedErrors) existing.hasUnassignedErrors = true;
      if (
        e.fecha &&
        (!existing.ultimaFecha ||
          (e.fechaIso &&
            (!existing.ultimaFechaIso || e.fechaIso > existing.ultimaFechaIso)))
      ) {
        existing.ultimaFecha = e.fecha;
        existing.ultimaFechaIso = e.fechaIso;
      }

      group.byWelder.set(e.soldadorLabel, existing);
    }

    return Array.from(byObra.entries())
      .map(([obraNombre, data]) => {
        const totalUnidades = roundWeldUnits(data.aprobadas + data.rechazadas);
        const porcentajeRechazo =
          totalUnidades > 0
            ? Math.round((data.rechazadas / totalUnidades) * 1000) / 10
            : 0;
        const porcentajeAprobacion =
          totalUnidades > 0
            ? Math.round((data.aprobadas / totalUnidades) * 1000) / 10
            : 0;
        const welders = Array.from(data.byWelder.values()).sort((a, b) => {
          if (b.totalUnidades !== a.totalUnidades) {
            return b.totalUnidades - a.totalUnidades;
          }
          return a.nombre.localeCompare(b.nombre);
        });

        const matchedObra = obras.find(
          (o) => o.nombre.trim().toLowerCase() === obraNombre.toLowerCase()
        );

        return {
          obraNombre,
          cliente: matchedObra?.cliente,
          clienteLogo: matchedObra?.clienteLogo,
          registrosCount: data.registrosCount,
          aprobadas: data.aprobadas,
          rechazadas: data.rechazadas,
          totalUnidades,
          porcentajeRechazo,
          porcentajeAprobacion,
          welders,
        };
      })
      .sort((a, b) => {
        if (b.totalUnidades !== a.totalUnidades) {
          return b.totalUnidades - a.totalUnidades;
        }
        return a.obraNombre.localeCompare(b.obraNombre);
      });
  }, [filteredEntries, obras]);

  // Global KPI totals
  const kpiTotals = useMemo(() => {
    const activeWeldersSet = new Set<string>();
    let aprobadas = 0;
    let rechazadas = 0;

    for (const e of filteredEntries) {
      activeWeldersSet.add(e.soldadorLabel);
      aprobadas += e.aprobadas;
      rechazadas += e.rechazadas;
    }

    aprobadas = roundWeldUnits(aprobadas);
    rechazadas = roundWeldUnits(rechazadas);
    const totalUnidades = roundWeldUnits(aprobadas + rechazadas);
    const pctRechazo =
      totalUnidades > 0 ? Math.round((rechazadas / totalUnidades) * 1000) / 10 : 0;

    return {
      activeWeldersCount: activeWeldersSet.size,
      aprobadas,
      rechazadas,
      totalUnidades,
      pctRechazo,
    };
  }, [filteredEntries]);

  // Open report edit modal for a piece
  const openReportEditor = (target: ReportEditTarget) => {
    const obra = obras.find((o) => o.id === target.obraId);
    const car = obra?.caratulas.find((c) => c.id === target.caratulaId);
    const pieza = car?.piezas.find((p) => p.id === target.piezaId);
    const rd = pieza?.reportData;
    if (!obra || !car || !pieza || !rd) return;

    const involved = getReportSoldadores(rd);
    const breakdown = computeSoldadoresBreakdownForReport(rd);
    const defectAssignments: Record<number, string> = {};
    for (const { index, row } of breakdown.defectRows) {
      defectAssignments[index] =
        row.soldadorCuno || (involved.length === 1 ? involved[0] : '');
    }

    const allocOverrides: Record<string, WelderDraftAllocation> = {};
    for (const alloc of breakdown.allocations) {
      allocOverrides[alloc.soldadorLabel] = {
        aprobadas: String(alloc.aprobadas),
        rechazadas: String(alloc.rechazadas),
        fecha: alloc.fecha,
        notas: alloc.notas || '',
        isEdited: alloc.isEdited,
      };
    }

    setDraftWelderSearch('');
    setReportDraft({
      obraId: obra.id,
      caratulaId: car.id,
      piezaId: pieza.id,
      obraNombre: obra.nombre,
      caratulaLetra: car.letra,
      identificacionPieza: pieza.identificacion,
      ensayoNumero: rd.ensayoNumero || pieza.ensayoNumero || '-',
      dictamen: rd.resultadoEnsayo,
      isLocked: isPiezaLocked(pieza),
      involvedWelders: involved,
      defectAssignments,
      allocOverrides,
    });
  };

  // Live preview of draft inside report edit modal
  const draftSimulation = useMemo(() => {
    if (!reportDraft) return null;
    const obra = obras.find((o) => o.id === reportDraft.obraId);
    const car = obra?.caratulas.find((c) => c.id === reportDraft.caratulaId);
    const pieza = car?.piezas.find((p) => p.id === reportDraft.piezaId);
    const rd = pieza?.reportData;
    if (!rd) return null;

    const simulatedTabla = rd.tablaRegistro.map((row, idx) =>
      idx in reportDraft.defectAssignments
        ? { ...row, soldadorCuno: reportDraft.defectAssignments[idx] }
        : row
    );

    const simulatedReport: ReportData = {
      ...rd,
      soldadoresInvolucrados: reportDraft.involvedWelders,
      soldadorCuno: formatSoldadoresLabel(reportDraft.involvedWelders),
      tablaRegistro: simulatedTabla,
      soldadoresUnidadesEditadas: undefined,
    };

    return computeSoldadoresBreakdownForReport(simulatedReport);
  }, [reportDraft, obras]);

  const handleToggleDraftWelder = (label: string) => {
    if (!reportDraft) return;
    const exists = reportDraft.involvedWelders.includes(label);
    const nextWelders = exists
      ? reportDraft.involvedWelders.filter((w) => w !== label)
      : [...reportDraft.involvedWelders, label];

    const nextDefects = { ...reportDraft.defectAssignments };
    if (exists) {
      for (const key of Object.keys(nextDefects)) {
        const idx = Number(key);
        if (nextDefects[idx] === label) {
          nextDefects[idx] = nextWelders.length === 1 ? nextWelders[0] : '';
        }
      }
    } else if (nextWelders.length === 1) {
      for (const key of Object.keys(nextDefects)) {
        const idx = Number(key);
        if (!nextDefects[idx]) nextDefects[idx] = nextWelders[0];
      }
    }

    const nextOverrides = { ...reportDraft.allocOverrides };
    if (exists) {
      delete nextOverrides[label];
    }

    setReportDraft({
      ...reportDraft,
      involvedWelders: nextWelders,
      defectAssignments: nextDefects,
      allocOverrides: nextOverrides,
    });
  };

  const handleSaveReportDraft = () => {
    if (!reportDraft || !draftSimulation) return;
    const targetObra = obras.find((o) => o.id === reportDraft.obraId);
    const targetCar = targetObra?.caratulas.find((c) => c.id === reportDraft.caratulaId);
    const targetPieza = targetCar?.piezas.find((p) => p.id === reportDraft.piezaId);
    const rd = targetPieza?.reportData;
    if (!targetObra || !targetCar || !targetPieza || !rd) return;

    const nextOverrides: Record<string, SoldadorUnitOverride> = {};
    for (const autoAlloc of draftSimulation.allocations) {
      const ov = reportDraft.allocOverrides[autoAlloc.soldadorLabel];
      if (!ov) continue;
      const parsedAprob = parseFloat((ov.aprobadas || '0').replace(',', '.'));
      const parsedRech = parseFloat((ov.rechazadas || '0').replace(',', '.'));
      const aprobVal = isNaN(parsedAprob) || parsedAprob < 0 ? 0 : roundWeldUnits(parsedAprob);
      const rechVal = isNaN(parsedRech) || parsedRech < 0 ? 0 : roundWeldUnits(parsedRech);
      const fechaChanged =
        Boolean(ov.fecha.trim()) && ov.fecha.trim() !== autoAlloc.fecha.trim();
      const notesPresent = Boolean(ov.notas.trim());
      if (
        ov.isEdited ||
        aprobVal !== autoAlloc.aprobadasAuto ||
        rechVal !== autoAlloc.rechazadasAuto ||
        fechaChanged ||
        notesPresent
      ) {
        nextOverrides[autoAlloc.soldadorLabel] = {
          aprobadas: aprobVal,
          rechazadas: rechVal,
          ...(ov.fecha.trim() ? { fecha: ov.fecha.trim() } : {}),
          ...(ov.notas.trim() ? { notas: ov.notas.trim() } : {}),
        };
      }
    }

    const soldadorLabelStr = formatSoldadoresLabel(reportDraft.involvedWelders);
    const nextTabla = rd.tablaRegistro.map((row, idx) =>
      idx in reportDraft.defectAssignments
        ? { ...row, soldadorCuno: reportDraft.defectAssignments[idx] || '' }
        : row
    );

    const updatedReport: ReportData = {
      ...rd,
      soldadoresInvolucrados: reportDraft.involvedWelders,
      soldadorCuno: soldadorLabelStr,
      tablaRegistro: nextTabla,
      soldadoresUnidadesEditadas:
        Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
    };

    const nextObras = obras.map((o) =>
      o.id !== reportDraft.obraId
        ? o
        : {
            ...o,
            caratulas: o.caratulas.map((c) =>
              c.id !== reportDraft.caratulaId
                ? c
                : {
                    ...c,
                    piezas: c.piezas.map((p) =>
                      p.id !== reportDraft.piezaId
                        ? p
                        : {
                            ...p,
                            soldadorCuno: soldadorLabelStr || undefined,
                            reportData: updatedReport,
                          }
                    ),
                  }
            ),
          }
    );

    onChangeObras(nextObras);
    setReportDraft(null);
    onNotify(`Registro de soldadores actualizado para ${targetPieza.identificacion}`);
  };

  // Manual records handlers
  const openNewManualModal = (prefillSoldador?: string, prefillObra?: string) => {
    setEditingManualId(null);
    setManualForm({
      soldadorLabel: prefillSoldador || allWeldersRoster[0]?.label || '',
      fecha: todayShortDate(),
      obraNombre:
        prefillObra || (selectedObraFilter !== 'TODAS' ? selectedObraFilter : ''),
      caratulaLetra: '',
      identificacionPieza: '',
      ensayoNumero: '',
      aprobadas: '1',
      rechazadas: '0',
      notas: '',
    });
    setIsManualModalOpen(true);
  };

  const openEditManualModal = (rec: SoldadorManualRecord) => {
    setEditingManualId(rec.id);
    setManualForm({
      soldadorLabel: rec.soldadorLabel,
      fecha: rec.fecha,
      obraNombre: rec.obraNombre,
      caratulaLetra: rec.caratulaLetra || '',
      identificacionPieza: rec.identificacionPieza,
      ensayoNumero: rec.ensayoNumero || '',
      aprobadas: String(rec.aprobadas),
      rechazadas: String(rec.rechazadas),
      notas: rec.notas || '',
    });
    setIsManualModalOpen(true);
  };

  const handleSaveManualRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.soldadorLabel.trim()) {
      onNotify('Seleccioná o ingresá un soldador');
      return;
    }
    const aprobVal = Math.max(
      0,
      roundWeldUnits(parseFloat(manualForm.aprobadas.replace(',', '.')) || 0)
    );
    const rechVal = Math.max(
      0,
      roundWeldUnits(parseFloat(manualForm.rechazadas.replace(',', '.')) || 0)
    );

    const record: SoldadorManualRecord = {
      id:
        editingManualId ||
        `sold-rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      soldadorLabel: manualForm.soldadorLabel.trim(),
      fecha: manualForm.fecha.trim() || todayShortDate(),
      obraNombre: manualForm.obraNombre.trim() || '-',
      caratulaLetra: manualForm.caratulaLetra.trim().toUpperCase() || undefined,
      identificacionPieza: manualForm.identificacionPieza.trim() || '-',
      ensayoNumero: manualForm.ensayoNumero.trim() || undefined,
      longitudEvaluadaMm: 0,
      aprobadas: aprobVal,
      rechazadas: rechVal,
      notas: manualForm.notas.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    const nextRecords = editingManualId
      ? manualRecords.map((r) => (r.id === editingManualId ? record : r))
      : [record, ...manualRecords];

    onChangeManualRecords(nextRecords);
    setIsManualModalOpen(false);
    onNotify(
      editingManualId
        ? 'Registro manual actualizado'
        : 'Registro manual agregado al historial de soldadores'
    );
  };

  const handleDeleteManualRecord = (id: string) => {
    onChangeManualRecords(manualRecords.filter((r) => r.id !== id));
    onNotify('Registro manual eliminado');
  };

  // Welder Roster Add & Delete (works for BOTH base & custom welders)
  const removeWelderFromRoster = (label: string) => {
    if (customSoldadores.some((s) => s.label === label)) {
      onChangeCustomSoldadores(customSoldadores.filter((s) => s.label !== label));
    }
    if (SOLDADORES_CALIFICADOS.some((s) => s.label === label)) {
      if (!removedSoldadores.includes(label)) {
        onChangeRemovedSoldadores([...removedSoldadores, label]);
      }
    }
    if (selectedSoldadorFilter === label) {
      setSelectedSoldadorFilter('TODOS');
    }
  };

  const handleAddCustomSoldador = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = newSoldadorNombre.trim();
    const cuno = newSoldadorCuno.trim();
    if (!nombre) return;
    const option = createSoldadorOption(nombre, cuno);

    const matchingBase = SOLDADORES_CALIFICADOS.find(
      (b) => b.label.toLowerCase() === option.label.toLowerCase()
    );
    const matchingCustom = customSoldadores.find(
      (c) => c.label.toLowerCase() === option.label.toLowerCase()
    );

    if (allWeldersRoster.some((w) => w.label.toLowerCase() === option.label.toLowerCase())) {
      onNotify(`El soldador ${option.label} ya existe en la lista`);
      return;
    }

    // Restore if it was a previously removed base welder
    if (removedSoldadores.some((l) => l.toLowerCase() === option.label.toLowerCase())) {
      onChangeRemovedSoldadores(
        removedSoldadores.filter((l) => l.toLowerCase() !== option.label.toLowerCase())
      );
    }

    if (!matchingBase && !matchingCustom) {
      onChangeCustomSoldadores([...customSoldadores, option]);
    }

    setNewSoldadorNombre('');
    setNewSoldadorCuno('');
    onNotify(`Soldador agregado: ${option.label}`);
  };

  const handleRequestDeleteWelder = (label: string) => {
    const manualCount = manualRecords.filter((r) => r.soldadorLabel === label).length;
    let reportCount = 0;
    for (const o of obras) {
      for (const c of o.caratulas) {
        for (const p of c.piezas) {
          if (p.reportData && getReportSoldadores(p.reportData).includes(label)) {
            reportCount += 1;
          }
        }
      }
    }

    if (manualCount === 0 && reportCount === 0) {
      removeWelderFromRoster(label);
      onNotify(`Soldador eliminado: ${label}`);
      return;
    }

    setDeleteAlsoRecords(true);
    setDeleteFromRoster(true);
    setDeleteWelderTarget({
      label,
      nombre: extractSoldadorDisplayName(label),
      manualCount,
      reportCount,
    });
  };

  const handleConfirmDeleteWelder = () => {
    if (!deleteWelderTarget) return;
    const targetLabel = deleteWelderTarget.label;

    if (deleteFromRoster) {
      removeWelderFromRoster(targetLabel);
    }

    if (deleteAlsoRecords) {
      if (deleteWelderTarget.manualCount > 0) {
        onChangeManualRecords(
          manualRecords.filter((r) => r.soldadorLabel !== targetLabel)
        );
      }

      if (deleteWelderTarget.reportCount > 0) {
        const nextObras = obras.map((o) => ({
          ...o,
          caratulas: o.caratulas.map((c) => ({
            ...c,
            piezas: c.piezas.map((p) => {
              const rd = p.reportData;
              if (!rd) {
                return p.soldadorCuno === targetLabel ? { ...p, soldadorCuno: undefined } : p;
              }
              const current = getReportSoldadores(rd);
              if (!current.includes(targetLabel) && p.soldadorCuno !== targetLabel) {
                return p;
              }
              const nextList = current.filter((w) => w !== targetLabel);
              const nextLabelStr = formatSoldadoresLabel(nextList);
              const nextOverrides = rd.soldadoresUnidadesEditadas
                ? { ...rd.soldadoresUnidadesEditadas }
                : undefined;
              if (nextOverrides) {
                delete nextOverrides[targetLabel];
              }
              const nextTabla = rd.tablaRegistro.map((row) =>
                row.soldadorCuno === targetLabel
                  ? { ...row, soldadorCuno: nextList.length === 1 ? nextList[0] : '' }
                  : row
              );
              return {
                ...p,
                soldadorCuno: nextLabelStr || undefined,
                reportData: {
                  ...rd,
                  soldadoresInvolucrados: nextList,
                  soldadorCuno: nextLabelStr,
                  tablaRegistro: nextTabla,
                  soldadoresUnidadesEditadas:
                    nextOverrides && Object.keys(nextOverrides).length > 0
                      ? nextOverrides
                      : undefined,
                },
              };
            }),
          })),
        }));
        onChangeObras(nextObras);
      }
    }

    if (selectedSoldadorFilter === targetLabel) {
      setSelectedSoldadorFilter('TODOS');
    }
    setDeleteWelderTarget(null);
    onNotify(`Soldador eliminado: ${targetLabel}`);
  };

  const openRosterModal = (focusAddInput = false) => {
    setIsRosterModalOpen(true);
    if (focusAddInput) {
      setTimeout(() => {
        newSoldadorInputRef.current?.focus();
      }, 60);
    }
  };

  // Excel Export (clean, without Long. Evaluada)
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const resumenData = welderSummaryRows.map((row) => ({
      Cuño: row.cuno || '-',
      Soldador: row.nombre,
      Registros: row.registrosCount,
      'Unid. Aprobadas': row.aprobadas,
      'Unid. Rechazadas': row.rechazadas,
      'Total Unidades': row.totalUnidades,
      '% Rechazo': `${row.porcentajeRechazo}%`,
      'Última Fecha': row.ultimaFecha || '-',
    }));
    const wsResumen = XLSX.utils.json_to_sheet(resumenData);
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen por Soldador');

    const porObraData = obraGroupedSummary.flatMap((group) =>
      group.welders.map((row) => ({
        Obra: group.obraNombre,
        Cuño: row.cuno || '-',
        Soldador: row.nombre,
        Registros: row.registrosCount,
        'Unid. Aprobadas': row.aprobadas,
        'Unid. Rechazadas': row.rechazadas,
        'Total Unidades': row.totalUnidades,
        '% Rechazo': `${row.porcentajeRechazo}%`,
        'Última Fecha': row.ultimaFecha || '-',
      }))
    );
    const wsPorObra = XLSX.utils.json_to_sheet(porObraData);
    XLSX.utils.book_append_sheet(wb, wsPorObra, 'Por Obra y Soldador');

    const detalleData = filteredEntries.map((e) => ({
      Fecha: e.fecha || '-',
      Cuño: e.cuno || '-',
      Soldador: e.nombre,
      Obra: e.obraNombre,
      Carátula: e.caratulaLetra || '-',
      Pieza: e.identificacionPieza,
      'UT Nº': e.ensayoNumero || '-',
      Dictamen: e.dictamen || (e.source === 'manual' ? 'MANUAL' : '-'),
      'Soldadores en Pieza': e.welderCountInPieza,
      'Unid. Aprobadas': e.aprobadas,
      'Unid. Rechazadas': e.rechazadas,
      Origen:
        e.source === 'manual'
          ? 'Manual'
          : e.isEdited
          ? 'Informe (Editado)'
          : 'Informe UT',
      Notas: e.notas || '',
    }));
    const wsDetalle = XLSX.utils.json_to_sheet(detalleData);
    XLSX.utils.book_append_sheet(wb, wsDetalle, 'Registro por Fecha');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `CINTER_Soldadores_${dateStamp}.xlsx`);
    onNotify('Planilla Excel de Soldadores exportada');
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string | number): string => {
      const str = String(val ?? '');
      if (/[;"\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const toCsvContent = (headers: string[], rows: Array<Array<string | number>>) => {
      const lines = [
        headers.map(escapeCsv).join(';'),
        ...rows.map((r) => r.map(escapeCsv).join(';')),
      ];
      return '\ufeff' + lines.join('\r\n');
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    let csv = '';
    let filename = `CINTER_Soldadores_${dateStamp}.csv`;

    if (activeTab === 'resumen') {
      const headers = [
        'Cuño',
        'Soldador',
        'Registros',
        'Unid. Aprobadas',
        'Unid. Rechazadas',
        'Total Unidades',
        '% Rechazo',
        'Última Fecha',
      ];
      const rows = welderSummaryRows.map((row) => [
        row.cuno || '-',
        row.nombre,
        row.registrosCount,
        row.aprobadas,
        row.rechazadas,
        row.totalUnidades,
        `${row.porcentajeRechazo}%`,
        row.ultimaFecha || '-',
      ]);
      csv = toCsvContent(headers, rows);
      filename = `CINTER_Soldadores_Totales_${dateStamp}.csv`;
    } else if (activeTab === 'por_obra') {
      const headers = [
        'Obra',
        'Cuño',
        'Soldador',
        'Registros',
        'Unid. Aprobadas',
        'Unid. Rechazadas',
        'Total Unidades',
        '% Rechazo',
        'Última Fecha',
      ];
      const rows = obraGroupedSummary.flatMap((group) =>
        group.welders.map((row) => [
          group.obraNombre,
          row.cuno || '-',
          row.nombre,
          row.registrosCount,
          row.aprobadas,
          row.rechazadas,
          row.totalUnidades,
          `${row.porcentajeRechazo}%`,
          row.ultimaFecha || '-',
        ])
      );
      csv = toCsvContent(headers, rows);
      filename = `CINTER_Soldadores_PorObra_${dateStamp}.csv`;
    } else {
      const headers = [
        'Fecha',
        'Cuño',
        'Soldador',
        'Obra',
        'Carátula',
        'Pieza',
        'UT Nº',
        'Dictamen',
        'Soldadores en Pieza',
        'Unid. Aprobadas',
        'Unid. Rechazadas',
        'Origen',
        'Notas',
      ];
      const rows = filteredEntries.map((e) => [
        e.fecha || '-',
        e.cuno || '-',
        e.nombre,
        e.obraNombre,
        e.caratulaLetra || '-',
        e.identificacionPieza,
        e.ensayoNumero || '-',
        e.dictamen || (e.source === 'manual' ? 'MANUAL' : '-'),
        e.welderCountInPieza,
        e.aprobadas,
        e.rechazadas,
        e.source === 'manual'
          ? 'Manual'
          : e.isEdited
          ? 'Informe (Editado)'
          : 'Informe UT',
        e.notas || '',
      ]);
      csv = toCsvContent(headers, rows);
      filename = `CINTER_Soldadores_PorFecha_${dateStamp}.csv`;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Archivo CSV de Soldadores exportado');
  };

  const handlePrintPdf = () => {
    const prevTitle = document.title;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const viewSlug =
      summaryViewMode === 'tarjetas'
        ? 'Tarjetas'
        : summaryViewMode === 'grafico'
        ? 'Grafico'
        : 'Lista';
    const sectionSlug =
      activeTab === 'resumen'
        ? `Totales_${viewSlug}`
        : activeTab === 'por_obra'
        ? `PorObra_${viewSlug}`
        : `PorFecha_${viewSlug}`;
    const obraSlug =
      selectedObraFilter !== 'TODAS'
        ? `_${selectedObraFilter.replace(/[^a-zA-Z0-9_-]+/g, '_')}`
        : '';

    document.title = `CINTER_Soldadores_${sectionSlug}${obraSlug}_${dateStamp}`;
    const restore = () => {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 4000);
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedObraFilter !== 'TODAS' ||
    selectedSoldadorFilter !== 'TODOS' ||
    dateFromIso !== '' ||
    dateToIso !== '';

  const canPrintCurrentView =
    activeTab === 'resumen'
      ? welderSummaryRows.length > 0
      : activeTab === 'por_obra'
      ? obraGroupedSummary.length > 0
      : filteredEntries.length > 0;

  const viewDisplayLabel =
    summaryViewMode === 'tarjetas'
      ? 'Tarjetas'
      : summaryViewMode === 'grafico'
      ? 'Gráfico'
      : 'Lista';

  const printSectionTitle =
    activeTab === 'resumen'
      ? `Totales por Soldador · Vista ${viewDisplayLabel}`
      : activeTab === 'por_obra'
      ? `Discriminado por Obra · Vista ${viewDisplayLabel}`
      : `Registro Detallado por Fecha · Vista ${viewDisplayLabel}`;

  const printFilterParts: string[] = [];
  if (selectedObraFilter !== 'TODAS') {
    printFilterParts.push(`Obra: ${selectedObraFilter}`);
  } else {
    printFilterParts.push('Obra: Todas');
  }
  if (selectedSoldadorFilter !== 'TODOS') {
    printFilterParts.push(`Soldador: ${selectedSoldadorFilter}`);
  } else {
    printFilterParts.push('Soldadores: Todos');
  }
  if (dateFromIso || dateToIso) {
    printFilterParts.push(
      `Período: ${dateFromIso ? formatIsoToShortDate(dateFromIso) : '...'} al ${
        dateToIso ? formatIsoToShortDate(dateToIso) : '...'
      }`
    );
  }
  if (searchTerm.trim()) {
    printFilterParts.push(`Búsqueda: "${searchTerm.trim()}"`);
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-5 pb-12 print:max-w-none print:pb-0 print:space-y-3">
      {/* Dedicated Print Header (only visible when printing / saving as PDF) */}
      <div className="hidden print:flex items-center justify-between gap-4 border border-slate-300 rounded-lg px-4 py-3 bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <CinterLogo className="w-14 h-auto shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-slate-900 tracking-tight leading-tight">
              CINTER • Control de Soldadores
            </h1>
            <p className="text-xs font-bold text-blue-800 mt-0.5">{printSectionTitle}</p>
            <p className="text-[10px] text-slate-600 mt-0.5">
              {printFilterParts.join(' · ')}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0 text-[10px] text-slate-600 tabular-nums">
          <div className="font-bold text-slate-800">Resumen PDF</div>
          <div>
            Emitido:{' '}
            {new Date().toLocaleDateString('es-AR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}{' '}
            {new Date().toLocaleTimeString('es-AR', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="print:hidden bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Control de Soldadores
            </h2>
            <p className="text-xs text-slate-500">
              Unidades aprobadas y rechazadas por soldador · División equitativa y asignación individual de fallas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => openRosterModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5 text-blue-600" />
            <span>Agregar soldador</span>
          </button>

          <button
            type="button"
            onClick={() => openRosterModal(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 text-slate-500" />
            <span>Padrón ({allWeldersRoster.length})</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredEntries.length === 0 && welderSummaryRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed text-slate-700 font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Exportar Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!canPrintCurrentView}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed text-slate-700 font-semibold whitespace-nowrap"
            title="Descargar la tabla actual filtrada en formato CSV"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={!canPrintCurrentView}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold shadow-xs whitespace-nowrap transition-colors"
            title="Imprimir o guardar en PDF la sección y vista actual"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir / PDF</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openNewManualModal(
                selectedSoldadorFilter !== 'TODOS' ? selectedSoldadorFilter : undefined
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar carga manual</span>
          </button>
        </div>
      </div>

      {/* Pending Welder / Error Assignment Alert */}
      {attentionReports.length > 0 && (
        <div className="print:hidden bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {attentionReports.length} informe
                {attentionReports.length === 1 ? '' : 's'} completado
                {attentionReports.length === 1 ? '' : 's'} requiere
                {attentionReports.length === 1 ? '' : 'n'} asignación de soldador o unidades
              </span>
            </div>
            <span className="text-[11px] text-amber-800">
              Asigná el soldador o defecto directamente desde aquí para contabilizar sus unidades
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {attentionReports.slice(0, 6).map((item) => {
              const reasonLabel =
                item.reason === 'sin_soldador'
                  ? 'Sin soldador'
                  : item.reason === 'error_sin_asignar'
                  ? `${item.defectCount} error(es) sin asignar`
                  : 'Sin unidades (0)';
              return (
                <button
                  key={`${item.obra.id}-${item.pieza.id}`}
                  type="button"
                  onClick={() =>
                    openReportEditor({
                      obraId: item.obra.id,
                      caratulaId: item.caratula.id,
                      piezaId: item.pieza.id,
                    })
                  }
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-slate-800 font-semibold transition-colors"
                >
                  <span>
                    {item.obra.nombre} · {item.pieza.identificacion} (UT{' '}
                    {item.pieza.ensayoNumero || '-'})
                  </span>
                  <span className="text-amber-700 font-bold">· {reasonLabel}</span>
                  <Edit3 className="w-3 h-3 text-amber-700" />
                </button>
              );
            })}
            {attentionReports.length > 6 && (
              <span className="inline-flex items-center px-2 py-1 text-[11px] font-semibold text-amber-800">
                +{attentionReports.length - 6} más
              </span>
            )}
          </div>
        </div>
      )}

      {/* 4-KPI Summary Strip */}
      <div className="print:hidden grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">
            Soldadores con registros
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {kpiTotals.activeWeldersCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {allWeldersRoster.length} en padrón activo
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-slate-500">
            Total unidades evaluadas
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {formatWeldUnits(kpiTotals.totalUnidades)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {filteredEntries.length} registro{filteredEntries.length === 1 ? '' : 's'} en período
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-emerald-700">
            Unidades aprobadas
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatWeldUnits(kpiTotals.aprobadas)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {kpiTotals.totalUnidades > 0
              ? `${Math.round((kpiTotals.aprobadas / kpiTotals.totalUnidades) * 1000) / 10}% de aprobación`
              : 'Sin unidades aún'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-semibold text-red-700">
            Unidades rechazadas
          </div>
          <div className="mt-1 text-2xl font-bold text-red-700 tabular-nums">
            {formatWeldUnits(kpiTotals.rechazadas)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            Tasa de rechazo: {kpiTotals.pctRechazo}%
          </div>
        </div>
      </div>

      {/* Filters & Sub-View Bar */}
      <div className="print:hidden bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left Controls: Display Mode (Lista/Tarjetas) + View Tabs */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
              role="group"
              aria-label="Formato de visualización"
            >
              <button
                type="button"
                onClick={() => setSummaryViewMode('lista')}
                title="Ver resumen en tabla"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-all whitespace-nowrap ${
                  summaryViewMode === 'lista'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
              <button
                type="button"
                onClick={() => setSummaryViewMode('tarjetas')}
                title="Ver resumen en tarjetas"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-all whitespace-nowrap ${
                  summaryViewMode === 'tarjetas'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Tarjetas</span>
              </button>
              <button
                type="button"
                onClick={() => setSummaryViewMode('grafico')}
                title="Ver gráfico de desempeño por soldador"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md font-semibold transition-all whitespace-nowrap ${
                  summaryViewMode === 'grafico'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Gráfico</span>
              </button>
            </div>

            <div className="h-5 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />

            {/* Segmented View Switcher */}
            <div
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
              role="tablist"
              aria-label="Vista de datos de soldadores"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'resumen'}
                onClick={() => setActiveTab('resumen')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all whitespace-nowrap ${
                  activeTab === 'resumen'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Totales por Soldador</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'por_obra'}
                onClick={() => setActiveTab('por_obra')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all whitespace-nowrap ${
                  activeTab === 'por_obra'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Por Obra ({obraGroupedSummary.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'detalle'}
                onClick={() => setActiveTab('detalle')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all whitespace-nowrap ${
                  activeTab === 'detalle'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Por Fecha ({filteredEntries.length})</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'resumen' && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
                <input
                  type="checkbox"
                  checked={showAllRosterInSummary}
                  onChange={(e) => setShowAllRosterInSummary(e.target.checked)}
                />
                <span>Incluir soldadores sin registros</span>
              </label>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedObraFilter('TODAS');
                  setSelectedSoldadorFilter('TODOS');
                  setDateFromIso('');
                  setDateToIso('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Inputs Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100">
          <div className="lg:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar soldador, cuño, pieza o UT Nº..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg bg-white text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2 flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={selectedObraFilter}
              onChange={(e) => setSelectedObraFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="TODAS">Todas las obras</option>
              {obraOptions.map((o) => (
                <option key={o} value={o}>
                  Obra {o}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectedSoldadorFilter}
              onChange={(e) => setSelectedSoldadorFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="TODOS">Todos los soldadores</option>
              {allWeldersRoster.map((s) => (
                <option key={s.label} value={s.label}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="date"
              value={dateFromIso}
              onChange={(e) => setDateFromIso(e.target.value)}
              title="Fecha desde"
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-slate-700 text-[11px] tabular-nums"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={dateToIso}
              onChange={(e) => setDateToIso(e.target.value)}
              title="Fecha hasta"
              className="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-slate-700 text-[11px] tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: RESUMEN POR SOLDADOR */}
      {activeTab === 'resumen' && (
        <>
          {welderSummaryRows.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2.5">
              <p className="text-sm font-bold text-slate-800">
                No hay unidades registradas para soldadores con los filtros actuales
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Cuando completes un informe en Obras y Control con soldadores tildados, sus unidades se sumarán automáticamente aquí; también podés cargar registros manuales o agregar un soldador.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openRosterModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Agregar soldador</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewManualModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar carga manual</span>
                </button>
              </div>
            </div>
          ) : summaryViewMode === 'grafico' ? (
            <WelderTotalsChartView
              rows={welderSummaryRows}
              kpiTotals={kpiTotals}
              filteredCount={filteredEntries.length}
              onSelectWelder={(label) => {
                setSelectedSoldadorFilter(label);
                setActiveTab('detalle');
              }}
            />
          ) : summaryViewMode === 'lista' ? (
            <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg overflow-hidden print:overflow-visible">
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left border-collapse text-xs print:text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 w-20">Cuño</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2">Soldador</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right">Informes</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-emerald-700">Unid. Aprobadas</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-red-700">Unid. Rechazadas</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right">Total Unid.</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right">% Rechazo</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2">Última Fecha</th>
                      <th className="py-2.5 px-4 text-right print:hidden">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {welderSummaryRows.map((row) => (
                      <tr
                        key={row.soldadorLabel}
                        className="hover:bg-slate-50 transition-colors print:break-inside-avoid"
                      >
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-mono font-bold text-slate-700 tabular-nums">
                          {row.cuno || '-'}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <span>{row.nombre}</span>
                            {row.hasUnassignedErrors && (
                              <span className="text-[10.5px] font-semibold text-amber-700">
                                · Error pendiente de asignar
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-slate-700 tabular-nums">
                          {row.registrosCount}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-bold text-emerald-700 font-mono tabular-nums">
                          {formatWeldUnits(row.aprobadas)}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-bold text-red-700 font-mono tabular-nums">
                          {formatWeldUnits(row.rechazadas)}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-extrabold text-slate-900 font-mono tabular-nums">
                          {formatWeldUnits(row.totalUnidades)}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-mono tabular-nums">
                          <span
                            className={
                              row.porcentajeRechazo > 0
                                ? 'font-bold text-red-700'
                                : 'text-slate-500'
                            }
                          >
                            {row.porcentajeRechazo}%
                          </span>
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-slate-600 tabular-nums whitespace-nowrap">
                          {row.ultimaFecha || '-'}
                        </td>
                        <td className="py-2.5 px-4 print:hidden">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSoldadorFilter(row.soldadorLabel);
                                setActiveTab('detalle');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                            >
                              <span>Ver fechas</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteWelder(row.soldadorLabel)}
                              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-red-50 hover:border-red-300 text-red-600 transition-colors"
                              title={`Eliminar soldador ${row.nombre}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2" colSpan={2}>
                        Totales ({welderSummaryRows.length} soldadores)
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right tabular-nums">
                        {filteredEntries.length}
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-emerald-700 font-mono tabular-nums">
                        {formatWeldUnits(kpiTotals.aprobadas)}
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-red-700 font-mono tabular-nums">
                        {formatWeldUnits(kpiTotals.rechazadas)}
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-mono tabular-nums">
                        {formatWeldUnits(kpiTotals.totalUnidades)}
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-mono tabular-nums">
                        {kpiTotals.pctRechazo}%
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2"></td>
                      <td className="print:hidden"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            /* TARJETAS VIEW */
            <div className="space-y-4 print:space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 gap-4 print:gap-3">
                {welderSummaryRows.map((row) => {
                  const aprobPct =
                    row.totalUnidades > 0
                      ? Math.min(100, Math.max(0, (row.aprobadas / row.totalUnidades) * 100))
                      : 0;
                  const rechPct =
                    row.totalUnidades > 0
                      ? Math.min(100 - aprobPct, Math.max(0, (row.rechazadas / row.totalUnidades) * 100))
                      : 0;

                  return (
                    <div
                      key={row.soldadorLabel}
                      className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-5 print:p-3.5 flex flex-col justify-between gap-4 print:gap-2.5 hover:border-slate-300 transition-colors print:break-inside-avoid"
                    >
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-300 flex flex-col items-center justify-center shrink-0">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 leading-none">
                              Cuño
                            </span>
                            <span className="mt-0.5 text-lg font-extrabold font-mono text-slate-900 leading-none tabular-nums">
                              {row.cuno || '-'}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-bold text-slate-900 truncate">
                              {row.nombre}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                              {row.registrosCount} reg. ·{' '}
                              {row.ultimaFecha ? `Últ. ${row.ultimaFecha}` : 'Sin fecha'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteWelder(row.soldadorLabel)}
                          className="print:hidden p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                          title={`Eliminar soldador ${row.nombre}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Units Grid */}
                      <div className="pt-3 print:pt-2 border-t border-slate-100 grid grid-cols-3 gap-3">
                        <div>
                          <div className="text-[11px] font-semibold text-emerald-700">
                            Aprobadas
                          </div>
                          <div className="mt-0.5 text-xl font-bold text-emerald-700 font-mono tabular-nums">
                            {formatWeldUnits(row.aprobadas)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-red-700">
                            Rechazadas
                          </div>
                          <div
                            className={`mt-0.5 text-xl font-bold font-mono tabular-nums ${
                              row.rechazadas > 0 ? 'text-red-700' : 'text-slate-500'
                            }`}
                          >
                            {formatWeldUnits(row.rechazadas)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            Total unid.
                          </div>
                          <div className="mt-0.5 text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                            {formatWeldUnits(row.totalUnidades)}
                          </div>
                        </div>
                      </div>

                      {/* Ratio Bar + Explicit Text Percentages */}
                      <div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                          {aprobPct > 0 && (
                            <div
                              className="h-full bg-emerald-600"
                              style={{ width: `${aprobPct}%` }}
                            />
                          )}
                          {rechPct > 0 && (
                            <div
                              className="h-full bg-red-600"
                              style={{ width: `${rechPct}%` }}
                            />
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-slate-500">
                            {row.totalUnidades > 0
                              ? `${row.porcentajeAprobacion}% aprobación`
                              : 'Sin unidades registradas'}
                          </span>
                          <span
                            className={
                              row.porcentajeRechazo > 0
                                ? 'font-bold text-red-700'
                                : 'text-slate-500'
                            }
                          >
                            Rechazo: {row.porcentajeRechazo}%
                          </span>
                        </div>
                        {row.hasUnassignedErrors && (
                          <div className="mt-1.5 text-[11px] font-semibold text-amber-700">
                            Atención: error pendiente de asignar
                          </div>
                        )}
                      </div>

                      {/* Footer Actions */}
                      <div className="print:hidden pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => openNewManualModal(row.soldadorLabel)}
                          className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-blue-700 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Carga manual</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSoldadorFilter(row.soldadorLabel);
                            setActiveTab('detalle');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                        >
                          <span>Ver fechas</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Compact Totals Strip below cards */}
              <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-5 py-3 print:px-3.5 print:py-2 flex flex-wrap items-center justify-between gap-3 text-xs print:break-inside-avoid">
                <span className="font-bold text-slate-900">
                  Totales ({welderSummaryRows.length} soldadores · {filteredEntries.length} registros)
                </span>
                <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
                  <span className="text-emerald-700 font-bold">
                    Aprobadas: {formatWeldUnits(kpiTotals.aprobadas)}
                  </span>
                  <span className="text-red-700 font-bold">
                    Rechazadas: {formatWeldUnits(kpiTotals.rechazadas)}
                  </span>
                  <span className="text-slate-900 font-extrabold">
                    Total: {formatWeldUnits(kpiTotals.totalUnidades)}
                  </span>
                  <span className="text-slate-600 font-semibold">
                    Rechazo: {kpiTotals.pctRechazo}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 1.5: DISCRIMINADO POR OBRA Y SOLDADOR */}
      {activeTab === 'por_obra' && (
        <>
          {obraGroupedSummary.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2.5">
              <p className="text-sm font-bold text-slate-800">
                No hay registros agrupados por obra con los filtros actuales
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Cuando completes informes en Obras y Control con soldadores tildados o registres cargas manuales, aquí verás el detalle discriminado por cada obra.
              </p>
            </div>
          ) : summaryViewMode === 'grafico' ? (
            <WelderObraChartsView
              groups={obraGroupedSummary}
              kpiTotals={kpiTotals}
              filteredCount={filteredEntries.length}
              onSelectObraWelder={(obraNombre, label) => {
                setSelectedObraFilter(obraNombre);
                setSelectedSoldadorFilter(label);
                setActiveTab('detalle');
              }}
            />
          ) : (
            <div className="space-y-4 print:space-y-3">
              {obraGroupedSummary.map((group) => (
                <div
                  key={group.obraNombre}
                  className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg overflow-hidden print:overflow-visible"
                >
                  {/* Obra Header Strip */}
                  <div className="px-5 py-3.5 print:px-3.5 print:py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 print:break-after-avoid">
                    <div className="flex items-center gap-3 min-w-0">
                      {group.clienteLogo ? (
                        <div className="h-10 max-w-[116px] min-w-[44px] px-2 py-1 rounded-lg border border-slate-200 bg-white keep-light flex items-center justify-center shrink-0">
                          <img
                            src={group.clienteLogo}
                            alt={`Logo ${group.cliente || group.obraNombre}`}
                            className="max-h-8 max-w-[100px] object-contain"
                          />
                        </div>
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                          <FolderKanban className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          Obra {group.obraNombre}
                        </h3>
                        <p className="text-[11px] text-slate-500 tabular-nums truncate">
                          {group.cliente ? `${group.cliente} · ` : ''}
                          {group.welders.length} soldador
                          {group.welders.length === 1 ? '' : 'es'} · {group.registrosCount}{' '}
                          registro{group.registrosCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                      <span className="text-emerald-700 font-bold">
                        Aprobadas: {formatWeldUnits(group.aprobadas)}
                      </span>
                      <span className="text-red-700 font-bold">
                        Rechazadas: {formatWeldUnits(group.rechazadas)}
                      </span>
                      <span className="text-slate-900 font-extrabold">
                        Total: {formatWeldUnits(group.totalUnidades)}
                      </span>
                      <span
                        className={
                          group.porcentajeRechazo > 0
                            ? 'font-bold text-red-700'
                            : 'text-slate-600 font-semibold'
                        }
                      >
                        Rechazo: {group.porcentajeRechazo}%
                      </span>
                    </div>
                  </div>

                  {summaryViewMode === 'lista' ? (
                    <div className="overflow-x-auto print:overflow-visible">
                      <table className="w-full text-left border-collapse text-xs print:text-[10.5px]">
                        <thead>
                          <tr className="bg-white border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2 w-20">Cuño</th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2">Soldador</th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right">Informes</th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-emerald-700">
                              Unid. Aprobadas
                            </th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-red-700">
                              Unid. Rechazadas
                            </th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right">Total Unid.</th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right">% Rechazo</th>
                            <th className="py-2.5 px-4 print:py-1.5 print:px-2">Última Fecha</th>
                            <th className="py-2.5 px-4 text-right print:hidden">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {group.welders.map((row) => (
                            <tr
                              key={`${group.obraNombre}-${row.soldadorLabel}`}
                              className="hover:bg-slate-50 transition-colors print:break-inside-avoid"
                            >
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-mono font-bold text-slate-800 tabular-nums">
                                {row.cuno || '-'}
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-bold text-slate-900">
                                <div className="flex items-center gap-2">
                                  <span>{row.nombre}</span>
                                  {row.hasUnassignedErrors && (
                                    <span className="text-[10.5px] font-semibold text-amber-700">
                                      · Error pendiente de asignar
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-slate-700 tabular-nums">
                                {row.registrosCount}
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-bold text-emerald-700 font-mono tabular-nums">
                                {formatWeldUnits(row.aprobadas)}
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-bold text-red-700 font-mono tabular-nums">
                                {formatWeldUnits(row.rechazadas)}
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-extrabold text-slate-900 font-mono tabular-nums">
                                {formatWeldUnits(row.totalUnidades)}
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-mono tabular-nums">
                                <span
                                  className={
                                    row.porcentajeRechazo > 0
                                      ? 'font-bold text-red-700'
                                      : 'text-slate-500'
                                  }
                                >
                                  {row.porcentajeRechazo}%
                                </span>
                              </td>
                              <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-slate-600 tabular-nums whitespace-nowrap">
                                {row.ultimaFecha || '-'}
                              </td>
                              <td className="py-2.5 px-4 text-right print:hidden">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedObraFilter(group.obraNombre);
                                    setSelectedSoldadorFilter(row.soldadorLabel);
                                    setActiveTab('detalle');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                                >
                                  <span>Ver fechas</span>
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-4 print:p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 gap-4 print:gap-3">
                      {group.welders.map((row) => {
                        const aprobPct =
                          row.totalUnidades > 0
                            ? Math.min(
                                100,
                                Math.max(0, (row.aprobadas / row.totalUnidades) * 100)
                              )
                            : 0;
                        const rechPct =
                          row.totalUnidades > 0
                            ? Math.min(
                                100 - aprobPct,
                                Math.max(0, (row.rechazadas / row.totalUnidades) * 100)
                              )
                            : 0;

                        return (
                          <div
                            key={`${group.obraNombre}-${row.soldadorLabel}`}
                            className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-4 print:p-3.5 flex flex-col justify-between gap-3.5 print:gap-2.5 hover:border-slate-300 transition-colors print:break-inside-avoid"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-300 flex flex-col items-center justify-center shrink-0">
                                  <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 leading-none">
                                    Cuño
                                  </span>
                                  <span className="mt-0.5 text-lg font-extrabold font-mono text-slate-900 leading-none tabular-nums">
                                    {row.cuno || '-'}
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-sm font-bold text-slate-900 truncate">
                                    {row.nombre}
                                  </h4>
                                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                    {row.registrosCount} reg. ·{' '}
                                    {row.ultimaFecha ? `Últ. ${row.ultimaFecha}` : 'Sin fecha'}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="pt-2.5 print:pt-2 border-t border-slate-100 grid grid-cols-3 gap-3">
                              <div>
                                <div className="text-[11px] font-semibold text-emerald-700">
                                  Aprobadas
                                </div>
                                <div className="mt-0.5 text-lg font-bold text-emerald-700 font-mono tabular-nums">
                                  {formatWeldUnits(row.aprobadas)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] font-semibold text-red-700">
                                  Rechazadas
                                </div>
                                <div
                                  className={`mt-0.5 text-lg font-bold font-mono tabular-nums ${
                                    row.rechazadas > 0 ? 'text-red-700' : 'text-slate-500'
                                  }`}
                                >
                                  {formatWeldUnits(row.rechazadas)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] font-semibold text-slate-500">
                                  Total unid.
                                </div>
                                <div className="mt-0.5 text-lg font-extrabold text-slate-900 font-mono tabular-nums">
                                  {formatWeldUnits(row.totalUnidades)}
                                </div>
                              </div>
                            </div>

                            <div>
                              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                                {aprobPct > 0 && (
                                  <div
                                    className="h-full bg-emerald-600"
                                    style={{ width: `${aprobPct}%` }}
                                  />
                                )}
                                {rechPct > 0 && (
                                  <div
                                    className="h-full bg-red-600"
                                    style={{ width: `${rechPct}%` }}
                                  />
                                )}
                              </div>
                              <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                                <span className="text-slate-500">
                                  {row.porcentajeAprobacion}% aprobación
                                </span>
                                <span
                                  className={
                                    row.porcentajeRechazo > 0
                                      ? 'font-bold text-red-700'
                                      : 'text-slate-500'
                                  }
                                >
                                  Rechazo: {row.porcentajeRechazo}%
                                </span>
                              </div>
                            </div>

                            <div className="print:hidden pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  openNewManualModal(row.soldadorLabel, group.obraNombre)
                                }
                                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-blue-700 whitespace-nowrap"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Carga manual</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedObraFilter(group.obraNombre);
                                  setSelectedSoldadorFilter(row.soldadorLabel);
                                  setActiveTab('detalle');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                              >
                                <span>Ver fechas</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {/* Compact Grand Totals Strip */}
              <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-5 py-3 print:px-3.5 print:py-2 flex flex-wrap items-center justify-between gap-3 text-xs print:break-inside-avoid">
                <span className="font-bold text-slate-900">
                  Totales generales ({obraGroupedSummary.length} obra
                  {obraGroupedSummary.length === 1 ? '' : 's'} · {filteredEntries.length}{' '}
                  registros)
                </span>
                <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
                  <span className="text-emerald-700 font-bold">
                    Aprobadas: {formatWeldUnits(kpiTotals.aprobadas)}
                  </span>
                  <span className="text-red-700 font-bold">
                    Rechazadas: {formatWeldUnits(kpiTotals.rechazadas)}
                  </span>
                  <span className="text-slate-900 font-extrabold">
                    Total: {formatWeldUnits(kpiTotals.totalUnidades)}
                  </span>
                  <span className="text-slate-600 font-semibold">
                    Rechazo: {kpiTotals.pctRechazo}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: REGISTRO DETALLADO POR FECHA */}
      {activeTab === 'detalle' && (
        <>
          {filteredEntries.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2.5">
              <p className="text-sm font-bold text-slate-800">
                No hay registros detallados que coincidan con el filtro
              </p>
              <p className="text-xs text-slate-500">
                Probá cambiando el filtro de fechas, obra o soldador, o agregá una carga manual.
              </p>
            </div>
          ) : summaryViewMode === 'grafico' ? (
            <WelderTimelineChartView
              entries={filteredEntries}
              welderRows={welderSummaryRows}
              kpiTotals={kpiTotals}
              onSelectWelder={(label) => {
                setSelectedSoldadorFilter(label);
                setSummaryViewMode('lista');
              }}
            />
          ) : summaryViewMode === 'lista' ? (
            <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg overflow-hidden print:overflow-visible">
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left border-collapse text-xs print:text-[10px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2">Fecha</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2">Soldador</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2">Obra · Pieza (UT)</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-center">División</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-emerald-700">Aprobadas</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-red-700">Rechazadas</th>
                      <th className="py-2.5 px-4 print:py-1.5 print:px-2">Origen</th>
                      <th className="py-2.5 px-4 text-right print:hidden">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEntries.map((entry) => (
                      <tr key={entry.key} className="hover:bg-slate-50 transition-colors print:break-inside-avoid">
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                          {entry.fecha || '-'}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-bold text-slate-900">
                          <div>{entry.nombre}</div>
                          {entry.cuno && (
                            <div className="text-[11px] print:text-[9.5px] font-normal text-slate-500 font-mono tabular-nums">
                              Cuño {entry.cuno}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2">
                          <div className="font-semibold text-slate-800">
                            {entry.obraNombre}
                            {entry.caratulaLetra ? ` · Car. ${entry.caratulaLetra}` : ''} ·{' '}
                            <span className="font-bold">{entry.identificacionPieza}</span>
                          </div>
                          <div className="text-[11px] print:text-[9.5px] text-slate-500">
                            {entry.ensayoNumero ? `UT Nº ${entry.ensayoNumero}` : 'Sin UT'}
                            {entry.dictamen ? ` · ${entry.dictamen}` : ''}
                            {entry.notas ? ` · ${entry.notas}` : ''}
                          </div>
                          {entry.hasUnassignedErrors && (
                            <div className="text-[10.5px] font-bold text-amber-700 mt-0.5">
                              Atención: hay defectos sin soldador asignado en este informe
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-center text-slate-600 tabular-nums whitespace-nowrap">
                          {entry.welderCountInPieza > 1
                            ? `1/${entry.welderCountInPieza} sold.`
                            : '1/1'}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {formatWeldUnits(entry.aprobadas)}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right font-mono font-bold text-red-700 tabular-nums">
                          {formatWeldUnits(entry.rechazadas)}
                        </td>
                        <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-[11px] print:text-[9.5px] text-slate-600 whitespace-nowrap">
                          {entry.source === 'manual' ? (
                            <span>Carga manual</span>
                          ) : (
                            <div className="flex items-center gap-1">
                              <span>
                                {entry.isEdited ? 'Informe (Editado)' : 'Informe UT'}
                              </span>
                              {entry.isLockedReport && (
                                <span title="Planilla aprobada bloqueada">
                                  <Lock className="w-3 h-3 text-emerald-700" />
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 print:hidden">
                          <div className="flex items-center justify-end gap-1.5">
                            {entry.source === 'report' &&
                              entry.obraId &&
                              entry.caratulaId &&
                              entry.piezaId && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openReportEditor({
                                        obraId: entry.obraId!,
                                        caratulaId: entry.caratulaId!,
                                        piezaId: entry.piezaId!,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 font-semibold whitespace-nowrap"
                                    title="Editar soldadores, división de unidades y asignación de errores"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>Editar</span>
                                  </button>
                                  {entry.obraRef && entry.caratulaRef && entry.piezaRef && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenPieza(
                                          entry.obraRef!,
                                          entry.caratulaRef!,
                                          entry.piezaRef!,
                                          'cards'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                                      title="Abrir planilla del informe"
                                    >
                                      <ArrowUpRight className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                            {entry.source === 'manual' && entry.manualRecord && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditManualModal(entry.manualRecord!)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 text-slate-700 font-semibold whitespace-nowrap"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteManualRecord(entry.manualRecord!.id)
                                  }
                                  className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-red-50 hover:border-red-300 text-red-600"
                                  title="Eliminar registro manual"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2" colSpan={4}>
                        Totales ({filteredEntries.length} registro{filteredEntries.length === 1 ? '' : 's'})
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-emerald-700 font-mono tabular-nums">
                        {formatWeldUnits(kpiTotals.aprobadas)}
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 text-right text-red-700 font-mono tabular-nums">
                        {formatWeldUnits(kpiTotals.rechazadas)}
                      </td>
                      <td className="py-2.5 px-4 print:py-1.5 print:px-2 font-mono tabular-nums whitespace-nowrap">
                        Total: {formatWeldUnits(kpiTotals.totalUnidades)} ({kpiTotals.pctRechazo}% rech.)
                      </td>
                      <td className="print:hidden"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            /* POR FECHA - TARJETAS VIEW */
            <div className="space-y-4 print:space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 gap-4 print:gap-3">
                {filteredEntries.map((entry) => {
                  const totalEntry = roundWeldUnits(entry.aprobadas + entry.rechazadas);
                  return (
                    <div
                      key={entry.key}
                      className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-4 print:p-3.5 flex flex-col justify-between gap-3 print:gap-2 hover:border-slate-300 transition-colors print:break-inside-avoid"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-300 flex flex-col items-center justify-center shrink-0">
                            <span className="text-[8.5px] font-bold uppercase tracking-wider text-amber-700 leading-none">
                              Cuño
                            </span>
                            <span className="mt-0.5 text-base font-extrabold font-mono text-slate-900 leading-none tabular-nums">
                              {entry.cuno || '-'}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-slate-900 truncate">
                              {entry.nombre}
                            </h4>
                            <p className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                              {entry.fecha || 'Sin fecha'} ·{' '}
                              {entry.welderCountInPieza > 1
                                ? `1/${entry.welderCountInPieza} sold.`
                                : '1/1'}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                          {entry.source === 'manual'
                            ? 'Manual'
                            : entry.isEdited
                            ? 'Editado'
                            : 'Informe UT'}
                        </span>
                      </div>

                      <div className="text-xs space-y-0.5">
                        <div className="font-semibold text-slate-800 truncate">
                          {entry.obraNombre}
                          {entry.caratulaLetra ? ` · Car. ${entry.caratulaLetra}` : ''} ·{' '}
                          <span className="font-bold">{entry.identificacionPieza}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {entry.ensayoNumero ? `UT Nº ${entry.ensayoNumero}` : 'Sin UT'}
                          {entry.dictamen ? ` · ${entry.dictamen}` : ''}
                          {entry.notas ? ` · ${entry.notas}` : ''}
                        </div>
                        {entry.hasUnassignedErrors && (
                          <div className="text-[10.5px] font-bold text-amber-700">
                            Atención: defectos sin soldador asignado
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 print:pt-2 border-t border-slate-100 grid grid-cols-3 gap-3">
                        <div>
                          <div className="text-[11px] font-semibold text-emerald-700">
                            Aprobadas
                          </div>
                          <div className="mt-0.5 text-lg font-bold text-emerald-700 font-mono tabular-nums">
                            {formatWeldUnits(entry.aprobadas)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-red-700">
                            Rechazadas
                          </div>
                          <div
                            className={`mt-0.5 text-lg font-bold font-mono tabular-nums ${
                              entry.rechazadas > 0 ? 'text-red-700' : 'text-slate-500'
                            }`}
                          >
                            {formatWeldUnits(entry.rechazadas)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            Total unid.
                          </div>
                          <div className="mt-0.5 text-lg font-extrabold text-slate-900 font-mono tabular-nums">
                            {formatWeldUnits(totalEntry)}
                          </div>
                        </div>
                      </div>

                      <div className="print:hidden pt-2 border-t border-slate-100 flex items-center justify-end gap-1.5 text-xs">
                        {entry.source === 'report' &&
                          entry.obraId &&
                          entry.caratulaId &&
                          entry.piezaId && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openReportEditor({
                                    obraId: entry.obraId!,
                                    caratulaId: entry.caratulaId!,
                                    piezaId: entry.piezaId!,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 text-slate-700 font-semibold"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                              {entry.obraRef && entry.caratulaRef && entry.piezaRef && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenPieza(
                                      entry.obraRef!,
                                      entry.caratulaRef!,
                                      entry.piezaRef!,
                                      'cards'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
                                  title="Abrir planilla del informe"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        {entry.source === 'manual' && entry.manualRecord && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditManualModal(entry.manualRecord!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 text-slate-700 font-semibold"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteManualRecord(entry.manualRecord!.id)}
                              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-red-50 text-red-600"
                              title="Eliminar registro manual"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Compact Totals Strip below Por Fecha cards */}
              <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-5 py-3 print:px-3.5 print:py-2 flex flex-wrap items-center justify-between gap-3 text-xs print:break-inside-avoid">
                <span className="font-bold text-slate-900">
                  Totales ({filteredEntries.length} registro{filteredEntries.length === 1 ? '' : 's'})
                </span>
                <div className="flex flex-wrap items-center gap-5 font-mono tabular-nums">
                  <span className="text-emerald-700 font-bold">
                    Aprobadas: {formatWeldUnits(kpiTotals.aprobadas)}
                  </span>
                  <span className="text-red-700 font-bold">
                    Rechazadas: {formatWeldUnits(kpiTotals.rechazadas)}
                  </span>
                  <span className="text-slate-900 font-extrabold">
                    Total: {formatWeldUnits(kpiTotals.totalUnidades)}
                  </span>
                  <span className="text-slate-600 font-semibold">
                    Rechazo: {kpiTotals.pctRechazo}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL 1: EDITAR INFORME / ASIGNAR SOLDADORES Y ERRORES */}
      {reportDraft && draftSimulation && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Editar Soldadores y Unidades · {reportDraft.obraNombre} ·{' '}
                  {reportDraft.identificacionPieza} (UT Nº {reportDraft.ensayoNumero})
                </h3>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  Dictamen: {reportDraft.dictamen || '-'} · Total automático del informe:{' '}
                  <strong className="text-slate-800">
                    {draftSimulation.totalUnidades} unid.
                  </strong>
                  {reportDraft.involvedWelders.length > 0 && (
                    <span>
                      {' '}
                      (
                      {(() => {
                        const shares = draftSimulation.allocations.map((a) => a.shareUnidades);
                        const allEqual = shares.every((v) => v === shares[0]);
                        if (allEqual && shares.length > 0) {
                          return `${shares[0]} c/u`;
                        }
                        return `reparto auto: ${shares.join(' + ')}`;
                      })()}
                      )
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportDraft(null)}
                className="p-1 rounded hover:bg-slate-200 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {reportDraft.isLocked && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 text-[11px]">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Esta planilla está aprobada y protegida; los cambios que guardes aquí actualizarán el cómputo de soldadores en este informe.
                  </span>
                </div>
              )}

              {/* Multi-welder checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700">
                    Soldadores involucrados ({reportDraft.involvedWelders.length})
                  </label>
                  <input
                    type="text"
                    value={draftWelderSearch}
                    onChange={(e) => setDraftWelderSearch(e.target.value)}
                    placeholder="Filtrar soldador..."
                    className="w-48 border border-slate-300 rounded-lg px-2.5 py-1 text-[11px]"
                  />
                </div>

                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {allWeldersRoster
                    .filter((s) => {
                      const q = draftWelderSearch.trim().toLowerCase();
                      return !q || s.label.toLowerCase().includes(q);
                    })
                    .map((s) => {
                      const checked = reportDraft.involvedWelders.includes(s.label);
                      return (
                        <label
                          key={s.label}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border cursor-pointer ${
                            checked
                              ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleDraftWelder(s.label)}
                          />
                          <span className="truncate">{s.label}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              {/* Error Attribution among involved welders */}
              {draftSimulation.defectRows.length > 0 && (
                <div className="space-y-2 p-3 rounded-lg border border-red-200 bg-red-50/40">
                  <div className="font-bold text-red-900">
                    Asignación de errores registrados ({draftSimulation.defectRows.length})
                  </div>
                  <div className="space-y-1.5">
                    {draftSimulation.defectRows.map(({ index, row }) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white border border-red-200 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="font-medium text-slate-800">
                          Falla Nº {row.numFallas || index + 1}
                          {row.lugarEnsayo ? ` · Detalle ${row.lugarEnsayo}` : ''}
                        </span>
                        <select
                          value={reportDraft.defectAssignments[index] || ''}
                          onChange={(e) =>
                            setReportDraft({
                              ...reportDraft,
                              defectAssignments: {
                                ...reportDraft.defectAssignments,
                                [index]: e.target.value,
                              },
                            })
                          }
                          className="border border-slate-300 rounded px-2 py-1 bg-white font-semibold text-slate-800"
                        >
                          <option value="">-- Sin asignar --</option>
                          {reportDraft.involvedWelders.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Editable units & date per involved welder */}
              {draftSimulation.allocations.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      Unidades por soldador (editable)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setReportDraft({ ...reportDraft, allocOverrides: {} })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Recalcular automático</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {draftSimulation.allocations.map((autoAlloc) => {
                      const ov = reportDraft.allocOverrides[autoAlloc.soldadorLabel];
                      const valAprob =
                        ov !== undefined ? ov.aprobadas : String(autoAlloc.aprobadasAuto);
                      const valRech =
                        ov !== undefined ? ov.rechazadas : String(autoAlloc.rechazadasAuto);
                      const valFecha = ov !== undefined ? ov.fecha : autoAlloc.fecha;
                      const valNotas = ov !== undefined ? ov.notas : '';

                      const updateAllocField = (
                        patch: Partial<WelderDraftAllocation>
                      ) => {
                        setReportDraft({
                          ...reportDraft,
                          allocOverrides: {
                            ...reportDraft.allocOverrides,
                            [autoAlloc.soldadorLabel]: {
                              aprobadas: valAprob,
                              rechazadas: valRech,
                              fecha: valFecha,
                              notas: valNotas,
                              isEdited: true,
                              ...patch,
                            },
                          },
                        });
                      };

                      return (
                        <div
                          key={autoAlloc.soldadorLabel}
                          className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {autoAlloc.soldadorLabel}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              Cálculo auto: {formatWeldUnits(autoAlloc.aprobadasAuto)} aprob. /{' '}
                              {formatWeldUnits(autoAlloc.rechazadasAuto)} rech.
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-3">
                              <label className="block text-[10.5px] font-semibold text-emerald-700 mb-0.5">
                                Aprobadas
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={valAprob}
                                onChange={(e) =>
                                  updateAllocField({ aprobadas: e.target.value })
                                }
                                className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono font-bold text-emerald-800 tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[10.5px] font-semibold text-red-700 mb-0.5">
                                Rechazadas
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={valRech}
                                onChange={(e) =>
                                  updateAllocField({ rechazadas: e.target.value })
                                }
                                className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono font-bold text-red-800 tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                                Fecha
                              </label>
                              <input
                                type="text"
                                value={valFecha}
                                onChange={(e) =>
                                  updateAllocField({ fecha: e.target.value })
                                }
                                placeholder="DD/MM/AA"
                                className="w-full border border-slate-300 rounded px-2 py-1 bg-white font-mono text-slate-800 tabular-nums"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                                Nota
                              </label>
                              <input
                                type="text"
                                value={valNotas}
                                onChange={(e) =>
                                  updateAllocField({ notas: e.target.value })
                                }
                                placeholder="Opcional"
                                className="w-full border border-slate-300 rounded px-2 py-1 bg-white text-slate-800"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportDraft(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveReportDraft}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 font-bold text-white"
              >
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: REGISTRO MANUAL */}
      {isManualModalOpen && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleSaveManualRecord}
            className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                {editingManualId
                  ? 'Editar Registro de Soldador'
                  : 'Nuevo Registro Manual de Soldador'}
              </h3>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="p-1 rounded hover:bg-slate-200 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Soldador</label>
                  <select
                    value={manualForm.soldadorLabel}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, soldadorLabel: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-semibold text-slate-800"
                    required
                  >
                    <option value="">-- Seleccionar --</option>
                    {allWeldersRoster.map((s) => (
                      <option key={s.label} value={s.label}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fecha</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={manualForm.fecha}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, fecha: e.target.value })
                      }
                      placeholder="DD/MM/AA"
                      className="flex-1 border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-800"
                      required
                    />
                    <input
                      type="date"
                      value={parseDateToIso(manualForm.fecha)}
                      onChange={(e) =>
                        setManualForm({
                          ...manualForm,
                          fecha: formatIsoToShortDate(e.target.value),
                        })
                      }
                      className="w-10 border border-slate-300 rounded-lg px-1 bg-white"
                      title="Elegir en calendario"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Obra</label>
                  <input
                    type="text"
                    value={manualForm.obraNombre}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, obraNombre: e.target.value })
                    }
                    placeholder="Ej. VMC"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pieza</label>
                  <input
                    type="text"
                    value={manualForm.identificacionPieza}
                    onChange={(e) =>
                      setManualForm({
                        ...manualForm,
                        identificacionPieza: e.target.value,
                      })
                    }
                    placeholder="Ej. V101"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">UT Nº</label>
                  <input
                    type="text"
                    value={manualForm.ensayoNumero}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, ensayoNumero: e.target.value })
                    }
                    placeholder="Opcional"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-emerald-700 mb-1">
                    Unid. Aprobadas
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={manualForm.aprobadas}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, aprobadas: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-emerald-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-red-700 mb-1">
                    Unid. Rechazadas
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={manualForm.rechazadas}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, rechazadas: e.target.value })
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-red-800 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Observaciones / Motivo
                </label>
                <input
                  type="text"
                  value={manualForm.notas}
                  onChange={(e) => setManualForm({ ...manualForm, notas: e.target.value })}
                  placeholder="Opcional"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 font-bold text-white"
              >
                {editingManualId ? 'Guardar cambios' : 'Agregar registro'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 3: PADRÓN DE SOLDADORES (AGREGAR Y ELIMINAR CUALQUIER SOLDADOR) */}
      {isRosterModalOpen && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">
                  Padrón de Soldadores ({allWeldersRoster.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Agregá o eliminá soldadores disponibles en todas las planillas e informes
                </p>
              </div>
              <div className="flex items-center gap-2">
                {removedSoldadores.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeRemovedSoldadores([]);
                      onNotify('Se restauraron los soldadores base');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restaurar base ({removedSoldadores.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsRosterModalOpen(false)}
                  className="p-1 rounded hover:bg-slate-200 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <form
                onSubmit={handleAddCustomSoldador}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2"
              >
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                  <span>Agregar nuevo soldador al padrón</span>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    ref={newSoldadorInputRef}
                    type="text"
                    value={newSoldadorNombre}
                    onChange={(e) => setNewSoldadorNombre(e.target.value)}
                    placeholder="Nombre y apellido"
                    className="col-span-6 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                    required
                  />
                  <input
                    type="text"
                    value={newSoldadorCuno}
                    onChange={(e) => setNewSoldadorCuno(e.target.value)}
                    placeholder="Cuño"
                    className="col-span-3 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-mono text-center text-slate-800"
                  />
                  <button
                    type="submit"
                    className="col-span-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg px-2.5 py-1.5"
                  >
                    Agregar
                  </button>
                </div>
              </form>

              {allWeldersRoster.length === 0 ? (
                <div className="p-6 text-center text-slate-500 border border-slate-200 rounded-lg">
                  No hay soldadores en el padrón activo. Agregá uno arriba o restaurá la lista base.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {allWeldersRoster.map((s) => (
                    <div
                      key={s.label}
                      className="px-3 py-2 flex items-center justify-between bg-white hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono font-bold text-slate-600 w-10 tabular-nums shrink-0">
                          {s.cuno || '-'}
                        </span>
                        <span className="font-semibold text-slate-900 truncate">
                          {s.nombre}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRequestDeleteWelder(s.label)}
                        className="text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50 transition-colors shrink-0"
                        title={`Eliminar a ${s.nombre}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsRosterModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 font-semibold text-white"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: CONFIRMAR ELIMINACIÓN DE SOLDADOR CON REGISTROS */}
      {deleteWelderTarget && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">
                Eliminar soldador
              </h3>
              <button
                type="button"
                onClick={() => setDeleteWelderTarget(null)}
                className="p-1 rounded hover:bg-slate-200 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-slate-700 leading-relaxed">
                El soldador <strong className="text-slate-900">{deleteWelderTarget.label}</strong>{' '}
                tiene registros asociados (
                {deleteWelderTarget.reportCount > 0 &&
                  `${deleteWelderTarget.reportCount} informe${
                    deleteWelderTarget.reportCount === 1 ? '' : 's'
                  }`}
                {deleteWelderTarget.reportCount > 0 && deleteWelderTarget.manualCount > 0
                  ? ' y '
                  : ''}
                {deleteWelderTarget.manualCount > 0 &&
                  `${deleteWelderTarget.manualCount} carga${
                    deleteWelderTarget.manualCount === 1 ? '' : 's'
                  } manual${deleteWelderTarget.manualCount === 1 ? '' : 'es'}`}
                ).
              </p>

              <div className="space-y-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                <label className="flex items-start gap-2 cursor-pointer text-slate-800 font-medium">
                  <input
                    type="checkbox"
                    checked={deleteFromRoster}
                    onChange={(e) => setDeleteFromRoster(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Quitar del padrón de soldadores</span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer text-slate-800 font-medium">
                  <input
                    type="checkbox"
                    checked={deleteAlsoRecords}
                    onChange={(e) => setDeleteAlsoRecords(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Eliminar sus cargas manuales y desvincularlo de los informes para quitarlo del resumen
                  </span>
                </label>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteWelderTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!deleteFromRoster && !deleteAlsoRecords}
                onClick={handleConfirmDeleteWelder}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-45 font-bold text-white"
              >
                Eliminar soldador
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
