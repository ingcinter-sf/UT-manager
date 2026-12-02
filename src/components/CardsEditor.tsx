import React, { useEffect, useRef, useState } from 'react';
import { DetailStatus, EnsayoRow, ReportData, SoldadorOption } from '../types';
import {
  buildDetailZonePatch,
  calculateGananciaExploracion,
  computeSoldadoresBreakdownForReport,
  createSoldadorOption,
  DetailLetter,
  ESPESOR_RANGO_OPTIONS,
  EXTENDED_DETAIL_LETTERS,
  formatRangoAplicado,
  formatSoldadoresLabel,
  formatWelderAssignmentNotice,
  formatWeldUnits,
  getActiveDetailLetters,
  getActiveSoldadoresRoster,
  getDetailZoneData,
  getNextAvailableZoneLetter,
  getReportSoldadores,
  getSuggestedRangoFromEspesores,
  getThicknessOption,
  hasEnsayoRowData,
  isCoreDetailLetter,
  normalizeCorrelativeFallas,
  readCroquisFileWithMetadata,
  roundWeldUnits,
} from '../utils';
import { blankReport } from '../initialData';
import {
  Building2,
  Cpu,
  Flame,
  CheckSquare2,
  AlertTriangle,
  FileCheck,
  Plus,
  Trash2,
  Eye,
  Printer,
  Calculator,
  PenTool,
  CheckCircle2,
  Wrench,
  ChevronDown,
  ChevronUp,
  Upload,
  Search,
  RotateCcw,
  Copy,
  ArrowRight,
  Info,
} from 'lucide-react';

interface CardsEditorProps {
  data: ReportData;
  onChange: (updated: Partial<ReportData>) => void;
  onOpenSignature: () => void;
  onGoToPreview: () => void;
  onPrint: () => void;
  isLocked?: boolean;
  customSoldadores?: SoldadorOption[];
  removedSoldadores?: string[];
  onAddCustomSoldador?: (s: SoldadorOption) => void;
  caratulaProgress?: {
    evaluated: number;
    total: number;
    approved: number;
    caratulaLetra?: string;
    obraNombre?: string;
  };
  prevPieceCopyInfo?: {
    label: string;
    onCopy: () => void;
  };
  nextPieceInfo?: {
    label: string;
    isPending: boolean;
    onGo: () => void;
  };
}

interface DetailCardControlProps {
  label: string;
  espesor: string;
  longSold: string;
  status: DetailStatus;
  onEspesorChange: (val: string) => void;
  onLongSoldChange: (val: string) => void;
  onStatusChange: (st: DetailStatus) => void;
  onRemove?: () => void;
}

const DetailCardControl: React.FC<DetailCardControlProps> = ({
  label,
  espesor,
  longSold,
  status,
  onEspesorChange,
  onLongSoldChange,
  onStatusChange,
  onRemove,
}) => {
  return (
    <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 flex flex-col justify-between space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-blue-800 text-white font-bold flex items-center justify-center text-xs shrink-0">
            {label}
          </span>
          <span className="font-bold text-slate-800 text-xs">Detalle {label}</span>
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              title={`Eliminar zona ${label} de este informe`}
              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1 font-medium text-[11px]">
          <span className="text-slate-600">e =</span>
          <input
            type="text"
            inputMode="decimal"
            value={espesor}
            onChange={(e) => onEspesorChange(e.target.value)}
            placeholder="mm"
            className="w-16 text-center border border-slate-300 rounded-lg px-1.5 py-1 font-bold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs"
          />
          <select
            value={
              ESPESOR_RANGO_OPTIONS.some((opt) => opt.thickness === espesor)
                ? espesor
                : ''
            }
            onChange={(e) => {
              if (e.target.value) onEspesorChange(e.target.value);
            }}
            title="Seleccionar espesor estándar de tabla"
            className="w-6 border border-slate-300 rounded-lg px-0.5 py-1 font-bold text-slate-600 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs cursor-pointer"
          >
            <option value="">Tabla...</option>
            {ESPESOR_RANGO_OPTIONS.map((opt) => (
              <option key={opt.thickness} value={opt.thickness}>
                {opt.thickness} mm ({opt.inches})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5 font-medium text-[11px]">
          <span className="text-slate-600 whitespace-nowrap">Long. sold:</span>
          <input
            type="text"
            inputMode="decimal"
            value={longSold}
            onChange={(e) => onLongSoldChange(e.target.value)}
            placeholder="0"
            disabled={status === 'NA'}
            className="w-20 text-center border border-slate-300 rounded-lg px-2 py-1 font-bold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs disabled:bg-slate-100 disabled:text-slate-400"
          />
          <span className="text-slate-500">mm</span>
        </div>

        <button
          type="button"
          onClick={() => onStatusChange(status === 'NA' ? 'VACIO' : 'NA')}
          className={`py-1.5 px-4 rounded-lg border text-center font-bold text-[10.5px] transition-all ${
            status === 'NA'
              ? 'bg-slate-700 text-white border-slate-800 shadow-sm'
              : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
          }`}
        >
          N/A
        </button>
      </div>
    </div>
  );
};

export const CardsEditor: React.FC<CardsEditorProps> = ({
  data,
  onChange,
  onOpenSignature,
  onGoToPreview,
  onPrint,
  isLocked = false,
  customSoldadores = [],
  removedSoldadores = [],
  onAddCustomSoldador,
  caratulaProgress,
  prevPieceCopyInfo,
  nextPieceInfo,
}) => {
  const handleGainChange = (
    field: 'gananciaReferencia' | 'correccionTransferencia' | 'gananciaBarrido',
    value: string
  ) => {
    if (isLocked) return;
    const updatedValues = {
      gananciaReferencia: field === 'gananciaReferencia' ? value : data.gananciaReferencia,
      correccionTransferencia:
        field === 'correccionTransferencia' ? value : data.correccionTransferencia,
      gananciaBarrido: field === 'gananciaBarrido' ? value : data.gananciaBarrido,
    };
    const autoExpl = calculateGananciaExploracion(
      updatedValues.gananciaReferencia,
      updatedValues.correccionTransferencia,
      updatedValues.gananciaBarrido
    );
    onChange({
      [field]: value,
      gananciaExploracion: autoExpl,
    });
  };

  const handleDetailStatusChange = (letter: string, status: DetailStatus) => {
    if (isLocked) return;
    const updates: Partial<ReportData> = buildDetailZonePatch(data, letter, { status });
    if (status === 'REPARAR') {
      if (data.resultadoEnsayo === 'APROBADO' || data.resultadoEnsayo === '') {
        updates.resultadoEnsayo = 'CONDICIONAL';
      }
    }
    onChange(updates);
  };

  const [minVisibleRows, setMinVisibleRows] = useState(0);
  const [soldadorSearch, setSoldadorSearch] = useState('');
  const [showAddCustomSoldador, setShowAddCustomSoldador] = useState(false);
  const [customSoldadorNombre, setCustomSoldadorNombre] = useState('');
  const [customSoldadorCuno, setCustomSoldadorCuno] = useState('');
  const [isHeaderExpanded, setIsHeaderExpanded] = useState(
    () => !(data.obra.trim() && data.identificacionPieza.trim())
  );
  const croquisFileInputRef = useRef<HTMLInputElement>(null);

  const involvedWelders = getReportSoldadores(data);
  const welderBreakdown = computeSoldadoresBreakdownForReport(data);

  const allSoldadorOptions: SoldadorOption[] = (() => {
    const map = new Map<string, SoldadorOption>();
    for (const s of getActiveSoldadoresRoster(customSoldadores, removedSoldadores)) {
      map.set(s.label, s);
    }
    for (const w of involvedWelders) {
      if (!map.has(w)) {
        map.set(w, { nombre: w, cuno: '', label: w });
      }
    }
    return Array.from(map.values());
  })();

  const handleToggleSoldador = (label: string) => {
    if (isLocked) return;
    const exists = involvedWelders.includes(label);
    const nextList = exists
      ? involvedWelders.filter((w) => w !== label)
      : [...involvedWelders, label];

    const updates: Partial<ReportData> = {
      soldadoresInvolucrados: nextList,
      soldadorCuno: formatSoldadoresLabel(nextList),
    };

    if (data.soldadoresUnidadesEditadas) {
      const nextOverrides = { ...data.soldadoresUnidadesEditadas };
      if (exists) {
        delete nextOverrides[label];
      }
      updates.soldadoresUnidadesEditadas =
        Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined;
    }

    if (exists && Array.isArray(data.tablaRegistro)) {
      updates.tablaRegistro = data.tablaRegistro.map((r) =>
        r.soldadorCuno === label
          ? { ...r, soldadorCuno: nextList.length === 1 ? nextList[0] : '' }
          : r
      );
    } else if (!exists && nextList.length === 1 && Array.isArray(data.tablaRegistro)) {
      updates.tablaRegistro = data.tablaRegistro.map((r) =>
        hasEnsayoRowData(r) && !r.soldadorCuno ? { ...r, soldadorCuno: nextList[0] } : r
      );
    }

    onChange(updates);
  };

  const handleAddInlineCustomSoldador = () => {
    if (isLocked) return;
    const nombre = customSoldadorNombre.trim();
    const cuno = customSoldadorCuno.trim();
    if (!nombre) return;
    const option = createSoldadorOption(nombre, cuno);
    onAddCustomSoldador?.(option);
    if (!involvedWelders.includes(option.label)) {
      handleToggleSoldador(option.label);
    }
    setCustomSoldadorNombre('');
    setCustomSoldadorCuno('');
    setShowAddCustomSoldador(false);
  };

  const handleEditWelderAllocation = (
    welderLabel: string,
    field: 'aprobadas' | 'rechazadas',
    rawVal: string
  ) => {
    if (isLocked) return;
    const parsed = parseFloat(rawVal.replace(',', '.'));
    const numeric = isNaN(parsed) || parsed < 0 ? 0 : roundWeldUnits(parsed);
    const currentAlloc = welderBreakdown.allocations.find(
      (a) => a.soldadorLabel === welderLabel
    );
    const prevOverride = data.soldadoresUnidadesEditadas?.[welderLabel];
    const nextAprobadas =
      field === 'aprobadas'
        ? numeric
        : prevOverride?.aprobadas ?? currentAlloc?.aprobadasAuto ?? 0;
    const nextRechazadas =
      field === 'rechazadas'
        ? numeric
        : prevOverride?.rechazadas ?? currentAlloc?.rechazadasAuto ?? 0;

    onChange({
      soldadoresUnidadesEditadas: {
        ...(data.soldadoresUnidadesEditadas || {}),
        [welderLabel]: {
          ...(prevOverride || {}),
          aprobadas: nextAprobadas,
          rechazadas: nextRechazadas,
        },
      },
    });
  };

  const handleResetWelderAllocations = () => {
    if (isLocked) return;
    onChange({ soldadoresUnidadesEditadas: undefined });
  };

  const handlePieceCroquisUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isLocked) {
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { imageDataUrl, metadataPatch, suggestedDescripcion } =
        await readCroquisFileWithMetadata(file, blankReport);
      if (imageDataUrl) {
        const shouldApplyDesc =
          Boolean(suggestedDescripcion) &&
          (!data.descripcionPieza?.trim() ||
            data.descripcionPieza === 'Columna Laminada' ||
            data.descripcionPieza.startsWith('Alcance Carátula'));
        onChange({
          ...metadataPatch,
          croquisCustomImage: imageDataUrl,
          croquisPiezaTipo: 'custom',
          croquisTransform: { x: 0, y: 0, scale: 1 },
          ...(shouldApplyDesc ? { descripcionPieza: suggestedDescripcion } : {}),
        });
      }
    } catch (err) {
      console.error('Error cargando croquis PDF/imagen', err);
    } finally {
      e.target.value = '';
    }
  };

  useEffect(() => {
    setMinVisibleRows(0);
    setSoldadorSearch('');
    setShowAddCustomSoldador(false);
  }, [data.identificacionPieza, data.ensayoNumero]);

  const missingChecklist: Array<{ id: string; label: string; expandHeader?: boolean }> = [];
  if (!data.ensayoNumero.trim()) {
    missingChecklist.push({ id: 'card-header', label: 'UT Nº', expandHeader: true });
  }
  if (!data.instrumento) {
    missingChecklist.push({ id: 'card-instrumento', label: 'Equipo (USM100 / USM36)' });
  }
  if (involvedWelders.length === 0) {
    missingChecklist.push({ id: 'card-soldador', label: 'Soldador (cuño)' });
  }
  if (!data.resultadoEnsayo) {
    missingChecklist.push({ id: 'card-dictamen', label: 'Resultado del Ensayo' });
  }
  if (!data.fechaEvaluacion.trim()) {
    missingChecklist.push({ id: 'card-dictamen', label: 'Fecha de Evaluación' });
  }

  const jumpToCard = (id: string, expandHeader?: boolean) => {
    if (expandHeader) setIsHeaderExpanded(true);
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  const lugarOptions = getActiveDetailLetters(data);
  const nextZoneLetter = getNextAvailableZoneLetter(lugarOptions);
  const maxActiveZoneIdx = lugarOptions.reduce((acc, l) => {
    const idx = (EXTENDED_DETAIL_LETTERS as readonly string[]).indexOf(l);
    return Math.max(acc, idx);
  }, -1);
  const removedZoneLetters = EXTENDED_DETAIL_LETTERS.filter(
    (l, idx) => !lugarOptions.includes(l) && (idx < 4 || idx < maxActiveZoneIdx)
  );

  const handleSetZoneCount = (count: number) => {
    if (isLocked) return;
    const nextLetters = EXTENDED_DETAIL_LETTERS.slice(0, count);
    onChange({
      numeroDetalles: nextLetters.length,
      detallesActivos: nextLetters,
    });
  };

  const handleRemoveZone = (letter: DetailLetter) => {
    if (isLocked || lugarOptions.length <= 1) return;
    const nextLetters = lugarOptions.filter((l) => l !== letter);
    const resetPatch = buildDetailZonePatch(data, letter, {
      espesor: '',
      status: 'VACIO',
      longSold: '',
    });
    onChange({
      ...resetPatch,
      detallesActivos: nextLetters,
      numeroDetalles: nextLetters.length,
    });
  };

  const handleAddZone = (letter: DetailLetter) => {
    if (isLocked || lugarOptions.includes(letter)) return;
    const nextLetters = EXTENDED_DETAIL_LETTERS.filter(
      (l) => lugarOptions.includes(l) || l === letter
    );
    onChange({
      detallesActivos: nextLetters,
      numeroDetalles: nextLetters.length,
    });
  };

  const handleAddOneZone = () => {
    if (isLocked || !nextZoneLetter) return;
    handleAddZone(nextZoneLetter);
  };

  const activeFlawRows = data.tablaRegistro.filter((r) => hasEnsayoRowData(r));
  const hasAnyFlaws = activeFlawRows.length > 0;
  const allActiveNonNaAreOk =
    lugarOptions.some((sec) => getDetailZoneData(data, sec).status !== 'NA') &&
    lugarOptions.every((sec) => {
      const st = getDetailZoneData(data, sec).status;
      return st === 'OK' || st === 'NA';
    });
  const isOkGeneralActive = !hasAnyFlaws && allActiveNonNaAreOk && data.showOkStampTabla1;

  const handleOkGeneral = () => {
    if (isLocked || hasAnyFlaws) return;
    const updates: Partial<ReportData> = {};
    let nextExtra = data.detallesExtra ? { ...data.detallesExtra } : undefined;
    const targetStatus: DetailStatus = isOkGeneralActive ? 'VACIO' : 'OK';

    for (const sec of lugarOptions) {
      const current = getDetailZoneData(data, sec);
      if (current.status === 'NA') continue;
      const patch = buildDetailZonePatch(
        { ...data, detallesExtra: nextExtra },
        sec,
        { status: targetStatus }
      );
      if (patch.detallesExtra) {
        nextExtra = patch.detallesExtra;
      } else {
        Object.assign(updates, patch);
      }
    }
    if (nextExtra) {
      updates.detallesExtra = nextExtra;
    }

    if (isOkGeneralActive) {
      updates.showOkStampTabla1 = false;
      if (data.resultadoEnsayo === 'APROBADO') {
        updates.resultadoEnsayo = '';
      }
    } else {
      updates.showOkStampTabla1 = true;
      updates.resultadoEnsayo = 'APROBADO';
      setMinVisibleRows(0);
    }
    onChange(updates);
  };

  const handleDetailZonaOk = (sector: string) => {
    if (isLocked) return;
    const currentStatus = getDetailZoneData(data, sector).status;
    if (currentStatus === 'NA') return;

    const sectorHasFlaws = data.tablaRegistro.some(
      (r) => hasEnsayoRowData(r) && r.lugarEnsayo.trim().toUpperCase() === sector
    );

    if (sectorHasFlaws) {
      const cleanedRows = data.tablaRegistro.map((r) =>
        r.lugarEnsayo.trim().toUpperCase() === sector
          ? {
              ...r,
              lugarEnsayo: '',
              numFallas: '',
              profundidad: '',
              longitudAprox: '',
              gradoFallas: '',
              confirmada: false,
              reparacionConfirmada: false,
            }
          : r
      );
      onChange({
        tablaRegistro: normalizeCorrelativeFallas(cleanedRows),
        ...buildDetailZonePatch(data, sector, { status: 'OK' }),
      });
      return;
    }

    const nextStatus: DetailStatus = currentStatus === 'OK' ? 'VACIO' : 'OK';
    onChange({
      ...buildDetailZonePatch(data, sector, { status: nextStatus }),
      ...(nextStatus === 'VACIO' && data.resultadoEnsayo === 'APROBADO' && !hasAnyFlaws
        ? { resultadoEnsayo: '' }
        : {}),
    });
  };

  const handleDetailFallaConfirmada = (sector: string) => {
    if (isLocked) return;
    if (getDetailZoneData(data, sector).status === 'NA') return;

    const existingIndices = data.tablaRegistro
      .map((r, i) => (r.lugarEnsayo.trim().toUpperCase() === sector && hasEnsayoRowData(r) ? i : -1))
      .filter((i) => i !== -1);

    let rawUpdated: EnsayoRow[];
    if (existingIndices.length > 0) {
      rawUpdated = data.tablaRegistro.map((r, i) =>
        existingIndices.includes(i)
          ? { ...r, confirmada: true, reparacionConfirmada: false }
          : r
      );
    } else {
      const firstEmptyIdx = data.tablaRegistro.findIndex(
        (r) => !hasEnsayoRowData(r) && !r.numFallas
      );
      if (firstEmptyIdx === -1) return;
      setMinVisibleRows((prev) => Math.max(prev, firstEmptyIdx + 1));
      const defaultWelder = involvedWelders.length === 1 ? involvedWelders[0] : '';
      rawUpdated = data.tablaRegistro.map((r, i) =>
        i === firstEmptyIdx
          ? {
              ...r,
              lugarEnsayo: sector,
              confirmada: true,
              reparacionConfirmada: false,
              ...(defaultWelder ? { soldadorCuno: defaultWelder } : {}),
            }
          : r
      );
    }

    onChange({
      tablaRegistro: normalizeCorrelativeFallas(rawUpdated),
      indicacionesNoRelevantes: 'NO',
      ...(data.resultadoEnsayo === 'APROBADO' || data.resultadoEnsayo === ''
        ? { resultadoEnsayo: 'CONDICIONAL' }
        : {}),
    });
  };

  const handleDetailReparacionOk = (sector: string) => {
    if (isLocked) return;
    if (getDetailZoneData(data, sector).status === 'NA') return;

    const hasSectorFlaw = data.tablaRegistro.some(
      (r) => r.lugarEnsayo.trim().toUpperCase() === sector && hasEnsayoRowData(r)
    );
    if (!hasSectorFlaw) return;

    const rawUpdated = data.tablaRegistro.map((r) =>
      r.lugarEnsayo.trim().toUpperCase() === sector && hasEnsayoRowData(r)
        ? { ...r, confirmada: true, reparacionConfirmada: true }
        : r
    );
    onChange({
      tablaRegistro: normalizeCorrelativeFallas(rawUpdated),
    });
  };

  const handleRowFieldChange = (
    idx: number,
    field: keyof Pick<
      EnsayoRow,
      'lugarEnsayo' | 'profundidad' | 'longitudAprox' | 'gradoFallas' | 'soldadorCuno'
    >,
    value: string
  ) => {
    if (isLocked) return;
    const updated = data.tablaRegistro.map((r, i) =>
      i === idx ? { ...r, [field]: value } : r
    );
    onChange({ tablaRegistro: normalizeCorrelativeFallas(updated) });
  };

  const lastPopulatedIndex = data.tablaRegistro.reduce(
    (acc, r, i) => (hasEnsayoRowData(r) || r.numFallas ? i : acc),
    -1
  );
  const visibleRowCount = Math.min(
    data.tablaRegistro.length,
    Math.max(minVisibleRows, lastPopulatedIndex + 1)
  );

  const handleAddFalla = () => {
    if (isLocked) return;
    const nextIdx = visibleRowCount;
    if (nextIdx >= data.tablaRegistro.length) return;
    setMinVisibleRows(nextIdx + 1);
    const existingCount = data.tablaRegistro.filter(
      (r) => hasEnsayoRowData(r) || Boolean(r.numFallas)
    ).length;
    const defaultWelder = involvedWelders.length === 1 ? involvedWelders[0] : '';
    const updated = data.tablaRegistro.map((r, i) =>
      i === nextIdx
        ? {
            ...r,
            numFallas: (existingCount + 1).toString(),
            ...(defaultWelder ? { soldadorCuno: defaultWelder } : {}),
          }
        : r
    );
    onChange({ tablaRegistro: updated });
  };

  const handleConfirmarFalla = (idx: number) => {
    if (isLocked) return;
    const current = data.tablaRegistro[idx];
    const nextConfirmada = !current.confirmada;
    const rawUpdated = data.tablaRegistro.map((r, i) =>
      i === idx
        ? {
            ...r,
            confirmada: nextConfirmada,
            reparacionConfirmada: nextConfirmada ? r.reparacionConfirmada : false,
          }
        : r
    );
    const normalized = normalizeCorrelativeFallas(rawUpdated);
    const updates: Partial<ReportData> = { tablaRegistro: normalized };

    if (nextConfirmada) {
      updates.indicacionesNoRelevantes = 'NO';
      if (data.resultadoEnsayo === 'APROBADO' || data.resultadoEnsayo === '') {
        updates.resultadoEnsayo = 'CONDICIONAL';
      }
    }
    onChange(updates);
  };

  const handleConfirmarReparacion = (idx: number) => {
    if (isLocked) return;
    const current = data.tablaRegistro[idx];
    const nextReparada = !current.reparacionConfirmada;
    const rawUpdated = data.tablaRegistro.map((r, i) =>
      i === idx
        ? {
            ...r,
            confirmada: nextReparada ? true : r.confirmada,
            reparacionConfirmada: nextReparada,
          }
        : r
    );
    const normalized = normalizeCorrelativeFallas(rawUpdated);
    onChange({ tablaRegistro: normalized });
  };

  const handleClearFallaRow = (idx: number) => {
    if (isLocked) return;
    const rawUpdated = data.tablaRegistro.map((r, i) =>
      i === idx
        ? {
            ...r,
            lugarEnsayo: '',
            numFallas: '',
            profundidad: '',
            longitudAprox: '',
            gradoFallas: '',
            confirmada: false,
            reparacionConfirmada: false,
          }
        : r
    );
    const normalized = normalizeCorrelativeFallas(rawUpdated);
    setMinVisibleRows((prev) => Math.max(0, prev - 1));
    onChange({ tablaRegistro: normalized });
  };

  type CardTrafficStatus = 'ok' | 'warn' | 'alert';

  const hasHeaderComplete =
    Boolean(data.obra.trim()) &&
    Boolean(data.caratula.trim()) &&
    Boolean(data.ensayoNumero.trim()) &&
    Boolean(data.identificacionPieza.trim());

  const hasInstrumentComplete =
    Boolean(data.instrumento) && Boolean(data.gananciaReferencia.trim());

  const hasSoldadorComplete = involvedWelders.length > 0;

  const hasRepairZone = lugarOptions.some(
    (l) => getDetailZoneData(data, l).status === 'REPARAR'
  );
  const hasAnyOkZone = lugarOptions.some(
    (l) => getDetailZoneData(data, l).status === 'OK'
  );
  const zonasStatus: CardTrafficStatus = hasRepairZone
    ? 'alert'
    : hasAnyOkZone
    ? 'ok'
    : 'warn';

  const hasUnrepairedFlaw = activeFlawRows.some((r) => !r.reparacionConfirmada);
  const fallasStatus: CardTrafficStatus = hasUnrepairedFlaw
    ? 'alert'
    : isOkGeneralActive ||
      allActiveNonNaAreOk ||
      (hasAnyFlaws && activeFlawRows.every((r) => r.reparacionConfirmada))
    ? 'ok'
    : 'warn';

  const approvalWarnings: string[] = [];
  if (data.resultadoEnsayo === 'APROBADO') {
    if (hasUnrepairedFlaw) {
      approvalWarnings.push(
        'Hay defectos registrados en la Tabla de Fallas sin "Reparación OK" confirmada.'
      );
    }
    if (hasRepairZone) {
      approvalWarnings.push(
        'Existen zonas del croquis todavía marcadas como "REPARAR".'
      );
    }
    if (involvedWelders.length === 0) {
      approvalWarnings.push('No hay ningún soldador asignado en la Tarjeta 3.');
    } else if (
      welderBreakdown.allocations.some((a) => a.aprobadas + a.rechazadas <= 0)
    ) {
      approvalWarnings.push(
        'Hay al menos un soldador asignado con 0 unidades computadas.'
      );
    }
    if (
      !data.fechaEvaluacion.trim() ||
      !data.fechaAprobacion.trim() ||
      !data.showResponsableStamp
    ) {
      approvalWarnings.push(
        'Falta completar Fecha de Evaluación, Fecha de Aprobación o activar el Sello en Planilla.'
      );
    }
  }

  const dictamenStatus: CardTrafficStatus =
    data.resultadoEnsayo === 'RECHAZADO' || approvalWarnings.length > 0
      ? 'alert'
      : Boolean(data.resultadoEnsayo) && Boolean(data.fechaEvaluacion.trim())
      ? 'ok'
      : 'warn';

  const cardStatusMeta: Array<{
    id: string;
    shortLabel: string;
    status: CardTrafficStatus;
    expandHeader?: boolean;
  }> = [
    {
      id: 'card-header',
      shortLabel: '1. Obra',
      status: hasHeaderComplete ? 'ok' : 'warn',
      expandHeader: true,
    },
    {
      id: 'card-instrumento',
      shortLabel: '2. Equipo',
      status: hasInstrumentComplete ? 'ok' : 'warn',
    },
    {
      id: 'card-soldador',
      shortLabel: '3. Soldador',
      status: hasSoldadorComplete ? 'ok' : 'warn',
    },
    {
      id: 'card-zonas',
      shortLabel: '4. Zonas',
      status: zonasStatus,
    },
    {
      id: 'card-fallas',
      shortLabel: '5. Fallas',
      status: fallasStatus,
    },
    {
      id: 'card-dictamen',
      shortLabel: '6. Dictamen',
      status: dictamenStatus,
    },
  ];

  const getStatusBadge = (
    status: CardTrafficStatus,
    labels: { ok: string; warn: string; alert?: string }
  ) => {
    const cls =
      status === 'ok'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : status === 'alert'
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-amber-50 text-amber-800 border-amber-200';
    const dotCls =
      status === 'ok'
        ? 'bg-emerald-500'
        : status === 'alert'
        ? 'bg-red-500'
        : 'bg-amber-400';
    const text =
      status === 'ok'
        ? labels.ok
        : status === 'alert'
        ? labels.alert || labels.warn
        : labels.warn;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10.5px] font-bold whitespace-nowrap ${cls}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} aria-hidden="true" />
        <span>{text}</span>
      </span>
    );
  };

  const getCardBorderAccent = (status: CardTrafficStatus) =>
    status === 'ok'
      ? 'border-l-4 border-l-emerald-500'
      : status === 'alert'
      ? 'border-l-4 border-l-red-500'
      : 'border-l-4 border-l-amber-400';

  const progressTotal = caratulaProgress?.total ?? 0;
  const progressEval = caratulaProgress?.evaluated ?? 0;
  const progressPct =
    progressTotal > 0 ? Math.round((progressEval / progressTotal) * 100) : 0;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4 sm:space-y-5 pb-12">
      {/* Compact Carátula Progress, Copy-Previous & Quick-Jump Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 card-relief space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
              {data.codigoDoc || 'RFA-09-52'}
            </span>
            {caratulaProgress && progressTotal > 0 ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-[11px] font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                  Carátula {caratulaProgress.caratulaLetra || data.caratula}:{' '}
                  <strong className="text-slate-900">
                    {progressEval}/{progressTotal}
                  </strong>{' '}
                  evaluadas ({progressPct}%)
                </span>
                <div className="hidden sm:block w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <span className="text-[11px] font-medium text-slate-500">
                Carga por tarjetas · Revisá los indicadores de cada bloque
              </span>
            )}
          </div>

          {prevPieceCopyInfo && !isLocked && (
            <button
              type="button"
              onClick={prevPieceCopyInfo.onCopy}
              title={`Copiar equipo, soldadores y espesores de ${prevPieceCopyInfo.label}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar config. de {prevPieceCopyInfo.label}</span>
            </button>
          )}
        </div>

        {/* 6-Card Traffic-Light Quick Navigation (scrolls horizontally on mobile) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-2 border-t border-slate-100">
          {cardStatusMeta.map((item) => {
            const dotCls =
              item.status === 'ok'
                ? 'bg-emerald-500'
                : item.status === 'alert'
                ? 'bg-red-500'
                : 'bg-amber-400';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToCard(item.id, item.expandHeader)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 font-semibold text-[11px] whitespace-nowrap shrink-0 transition-colors"
              >
                <span className={`w-2 h-2 rounded-full ${dotCls} shrink-0`} aria-hidden="true" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid of Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* TARJETA 1: OBRA, PIEZA Y DOCUMENTO (Colapsable cuando ya está cargada) */}
        <div
          id="card-header"
          className={`bg-white rounded-2xl border border-slate-200 ${getCardBorderAccent(
            cardStatusMeta[0].status
          )} card-relief overflow-hidden flex flex-col md:col-span-2`}
        >
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-slate-900">
                    1. Obra, Pieza y Encabezado
                  </h3>
                  <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    UT Nº {data.ensayoNumero || '-'}
                  </span>
                </div>
                {!isHeaderExpanded && (
                  <p className="text-xs text-slate-600 truncate mt-0.5">
                    <span className="font-bold text-slate-800">{data.obra || 'Sin obra'}</span>
                    {' · '}Carátula <span className="font-bold">{data.caratula || '-'}</span>
                    {data.lote ? ` · Lote ${data.lote}` : ''}
                    {' · '}
                    <span className="font-bold text-slate-800">
                      {data.identificacionPieza || 'Sin pieza'}
                    </span>
                    {data.descripcionPieza ? ` (${data.descripcionPieza})` : ''}
                    {' · '}
                    <span className="font-mono text-[11px] text-slate-500">{data.codigoDoc}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {getStatusBadge(cardStatusMeta[0].status, {
                ok: 'Completa',
                warn: 'Faltan datos',
              })}
              <button
                type="button"
                onClick={() => setIsHeaderExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shrink-0"
              >
                {isHeaderExpanded ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Compactar</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {isHeaderExpanded && (
            <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0">
              <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">Nombre de Obra</label>
                  <input
                    type="text"
                    value={data.obra}
                    onChange={(e) => onChange({ obra: e.target.value })}
                    placeholder="Ej. PAE"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-800 uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Carátula</label>
                  <input
                    type="text"
                    value={data.caratula}
                    onChange={(e) => onChange({ caratula: e.target.value })}
                    placeholder="Ej. A"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-800 uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Nº Lote</label>
                  <input
                    type="text"
                    value={data.lote || ''}
                    onChange={(e) => onChange({ lote: e.target.value })}
                    placeholder="Opcional"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Ensayo Nº</label>
                  <input
                    type="text"
                    value={data.ensayoNumero}
                    onChange={(e) => onChange({ ensayoNumero: e.target.value })}
                    placeholder="1"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-extrabold text-blue-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Identificación de Pieza
                  </label>
                  <input
                    type="text"
                    value={data.identificacionPieza}
                    onChange={(e) => onChange({ identificacionPieza: e.target.value })}
                    placeholder="Ej. C41000/1"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
                <div className="md:col-span-6">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Descripción de Pieza
                  </label>
                  <input
                    type="text"
                    value={data.descripcionPieza}
                    onChange={(e) => onChange({ descripcionPieza: e.target.value })}
                    placeholder="Ej. Columna Laminada"
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 font-medium text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold text-slate-600 mb-1">Código Planilla</label>
                  <input
                    type="text"
                    value={data.codigoDoc}
                    onChange={(e) => onChange({ codigoDoc: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-xs text-slate-700"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-semibold text-slate-600 mb-1">
                    Fecha Formato Planilla
                  </label>
                  <input
                    type="text"
                    value={data.fechaFormatoPlanilla}
                    onChange={(e) => onChange({ fechaFormatoPlanilla: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700"
                  />
                </div>
              </div>
            </div>
            </fieldset>
          )}
        </div>

        {/* TARJETA 2: INSTRUMENTO Y GANANCIAS CON CÁLCULO AUTOMÁTICO */}
        <div
          id="card-instrumento"
          className={`bg-white rounded-2xl border border-slate-200 ${getCardBorderAccent(
            cardStatusMeta[1].status
          )} card-relief overflow-hidden flex flex-col`}
        >
          <div className="bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-slate-900">2. Instrumento y Ganancias</h3>
                <p className="text-[11px] text-slate-500">Cálculo automático de ganancia de exploración</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {getStatusBadge(cardStatusMeta[1].status, {
                ok: 'Completa',
                warn: 'Faltan datos',
              })}
              <div className="hidden sm:flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <Calculator className="w-3 h-3" />
                <span>Auto</span>
              </div>
            </div>
          </div>

          <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0 flex-1">
            <div className="p-5 space-y-4 flex-1 text-xs">
            {/* Instrument selector */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">Equipo de Ultrasonido</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ instrumento: data.instrumento === 'USM100' ? '' : 'USM100' })}
                  className={`py-2 px-3 rounded-xl border text-center font-bold transition-all ${
                    data.instrumento === 'USM100'
                      ? 'bg-blue-50 border-blue-600 text-blue-700 ring-1 ring-blue-500 shadow-sm'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Krautkramer USM100
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ instrumento: data.instrumento === 'USM36' ? '' : 'USM36' })}
                  className={`py-2 px-3 rounded-xl border text-center font-bold transition-all ${
                    data.instrumento === 'USM36'
                      ? 'bg-blue-50 border-blue-600 text-blue-700 ring-1 ring-blue-500 shadow-sm'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Krautkramer USM36 DAC
                </button>
              </div>
            </div>

            {/* Gains Grid with formula */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
              <div className="text-[11px] text-slate-600 font-semibold flex items-center justify-between">
                <span>Parámetros de Ganancia (dB):</span>
                <span className="text-[10px] text-blue-700 font-mono bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  G.Expl = G.Ref + Corr + Barrido
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 mb-1">
                    G. Referencia
                  </label>
                  <div className="flex items-center">
                    <input
                      type="text"
                      value={data.gananciaReferencia}
                      onChange={(e) => handleGainChange('gananciaReferencia', e.target.value)}
                      placeholder="52"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-center text-slate-800 bg-white focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="ml-1 text-slate-500 font-semibold text-[11px]">dB</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 mb-1">
                    Corrección Transf.
                  </label>
                  <div className="flex items-center">
                    <input
                      type="text"
                      value={data.correccionTransferencia}
                      onChange={(e) => handleGainChange('correccionTransferencia', e.target.value)}
                      placeholder="2"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-center text-slate-800 bg-white focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="ml-1 text-slate-500 font-semibold text-[11px]">dB</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 mb-1">
                    Barrido Adic.
                  </label>
                  <div className="flex items-center">
                    <input
                      type="text"
                      value={data.gananciaBarrido}
                      onChange={(e) => handleGainChange('gananciaBarrido', e.target.value)}
                      placeholder="4"
                      className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-bold text-center text-slate-800 bg-white focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="ml-1 text-slate-500 font-semibold text-[11px]">dB</span>
                  </div>
                </div>
              </div>

              {/* Exploration Gain Result Box */}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 text-xs">Ganancia de Exploración:</span>
                  <div className="text-[10px] text-emerald-700 font-medium">
                    {data.gananciaReferencia || '0'} + {data.correccionTransferencia || '0'} + {data.gananciaBarrido || '0'} = {data.gananciaExploracion || '0'} dB
                  </div>
                </div>
                <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 rounded-lg px-3 py-1 text-emerald-800">
                  <span className="text-base font-black">{data.gananciaExploracion || '0'}</span>
                  <span className="text-xs font-bold">dB</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Espesores evaluados (mm)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={data.espesoresEvaluados}
                    onChange={(e) => onChange({ espesoresEvaluados: e.target.value })}
                    placeholder="ej. 10.7 o 9.5 / 12.7"
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs"
                  />
                  <select
                    value={
                      ESPESOR_RANGO_OPTIONS.some(
                        (opt) => opt.thickness === data.espesoresEvaluados
                      )
                        ? data.espesoresEvaluados
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) onChange({ espesoresEvaluados: e.target.value });
                    }}
                    title="Seleccionar espesor estándar de tabla"
                    className="w-7 shrink-0 border border-slate-300 rounded-lg px-1 py-2 font-bold text-slate-600 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs cursor-pointer"
                  >
                    <option value="">Tabla...</option>
                    {ESPESOR_RANGO_OPTIONS.map((opt) => (
                      <option key={opt.thickness} value={opt.thickness}>
                        {opt.thickness} mm ({opt.inches})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Rango Aplicado (mm)
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={data.rangoAplicado}
                    onChange={(e) => onChange({ rangoAplicado: e.target.value })}
                    onBlur={(e) => {
                      const formatted = formatRangoAplicado(e.target.value);
                      if (formatted !== e.target.value) {
                        onChange({ rangoAplicado: formatted });
                      }
                    }}
                    placeholder="0 - 200"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-blue-900 bg-blue-50/30 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <span className="ml-1.5 text-slate-500 font-semibold">mm</span>
                </div>
                {(() => {
                  const opt = getThicknessOption(data.espesoresEvaluados);
                  if (opt && opt.altRange) {
                    return (
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <span className="text-[10px] text-slate-500">Sugerido:</span>
                        <button
                          type="button"
                          onClick={() => onChange({ rangoAplicado: opt.range })}
                          className={`text-[10px] px-2 py-0.5 rounded border font-bold ${
                            data.rangoAplicado === opt.range
                              ? 'bg-blue-600 text-white border-blue-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {opt.range} mm
                        </button>
                        <button
                          type="button"
                          onClick={() => onChange({ rangoAplicado: opt.altRange })}
                          className={`text-[10px] px-2 py-0.5 rounded border font-bold ${
                            data.rangoAplicado === opt.altRange
                              ? 'bg-blue-600 text-white border-blue-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          o {opt.altRange} mm
                        </button>
                      </div>
                    );
                  }
                  const computed = !opt
                    ? getSuggestedRangoFromEspesores(data.espesoresEvaluados)
                    : null;
                  if (computed && data.rangoAplicado !== computed) {
                    return (
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <span className="text-[10px] text-slate-500">Calculado:</span>
                        <button
                          type="button"
                          onClick={() => onChange({ rangoAplicado: computed })}
                          className="text-[10px] px-2 py-0.5 rounded border font-bold bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                        >
                          {computed} mm
                        </button>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>
            </div>
          </div>
          </fieldset>
        </div>

        {/* TARJETA 3: SOLDADOR Y PROCESO DE SOLDADURA (al lado de Equipo/Ganancias) */}
        <div
          id="card-soldador"
          className={`bg-white rounded-2xl border border-slate-200 ${getCardBorderAccent(
            cardStatusMeta[2].status
          )} card-relief overflow-hidden flex flex-col`}
        >
          <div className="bg-slate-50 border-b border-slate-200 p-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center font-bold shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-slate-900">3. Soldador y Condiciones</h3>
                <p className="text-[11px] text-slate-500">Datos de trazabilidad del cordón</p>
              </div>
            </div>
            {getStatusBadge(cardStatusMeta[2].status, {
              ok: 'Completa',
              warn: 'Falta soldador',
            })}
          </div>

          <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0 flex-1">
            <div className="p-5 space-y-4 flex-1 text-xs">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="block font-semibold text-slate-700">
                  Soldadores involucrados (tildar 1 o más)
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddCustomSoldador((v) => !v)}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
                >
                  {showAddCustomSoldador ? 'Cerrar alta' : '+ Nuevo soldador'}
                </button>
              </div>

              {showAddCustomSoldador && (
                <div className="mb-2.5 p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={customSoldadorNombre}
                      onChange={(e) => setCustomSoldadorNombre(e.target.value)}
                      placeholder="Nombre y apellido"
                      className="col-span-7 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <input
                      type="text"
                      value={customSoldadorCuno}
                      onChange={(e) => setCustomSoldadorCuno(e.target.value)}
                      placeholder="Cuño"
                      className="col-span-3 border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-slate-800 font-mono text-center focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddInlineCustomSoldador}
                      className="col-span-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg px-2 py-1.5 text-[11px]"
                    >
                      Sumar
                    </button>
                  </div>
                </div>
              )}

              {involvedWelders.length > 0 && (
                <div className="mb-2 p-2 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-slate-800">
                    Seleccionados ({involvedWelders.length}):{' '}
                    <span className="text-blue-700 font-bold">
                      {formatSoldadoresLabel(involvedWelders)}
                    </span>
                  </div>
                </div>
              )}

              <div className="relative mb-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={soldadorSearch}
                  onChange={(e) => setSoldadorSearch(e.target.value)}
                  placeholder="Filtrar por nombre o cuño..."
                  className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px] text-slate-800 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl bg-slate-50/70 p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                {allSoldadorOptions
                  .filter((s) => {
                    const q = soldadorSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.nombre.toLowerCase().includes(q) ||
                      s.cuno.toLowerCase().includes(q) ||
                      s.label.toLowerCase().includes(q)
                    );
                  })
                  .map((s) => {
                    const checked = involvedWelders.includes(s.label);
                    return (
                      <label
                        key={s.label}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleSoldador(s.label)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                        />
                        <span className="truncate flex-1">{s.nombre}</span>
                        {s.cuno && (
                          <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                            {s.cuno}
                          </span>
                        )}
                      </label>
                    );
                  })}
              </div>

              {/* Live Welding Units Preview & Editable Breakdown */}
              {(involvedWelders.length > 0 || welderBreakdown.longitudMm > 0) && (
                <div className="mt-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-bold text-slate-800">
                      Cómputo Soldadores (300 mm = 1 unid.)
                    </div>
                    <div className="text-[11px] text-slate-600 tabular-nums">
                      {welderBreakdown.longitudMm > 0 ? (
                        <>
                          {welderBreakdown.longitudMm} mm
                          {involvedWelders.length > 1
                            ? ` (÷ ${involvedWelders.length} = ${Math.round((welderBreakdown.longitudMm / involvedWelders.length) * 10) / 10} mm c/u)`
                            : ''}{' '}
                          ·{' '}
                          <strong className="text-slate-900">
                            {welderBreakdown.totalUnidades} unid.
                          </strong>
                          {welderBreakdown.isCompleted
                            ? ' · Registrado'
                            : ' · Pendiente dictamen'}
                        </>
                      ) : (
                        <span>Completá sumatoria de longitud en Tarjeta 4</span>
                      )}
                    </div>
                  </div>

                  {welderBreakdown.unassignedDefectIndices.length > 0 && (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
                      <div className="text-[10.5px] font-bold text-amber-800">
                        Hay defectos sin asignar a un soldador específico:
                      </div>
                      {welderBreakdown.unassignedDefectIndices.map((rowIdx) => {
                        const r = data.tablaRegistro[rowIdx];
                        return (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-amber-900 font-medium">
                              Falla Nº {r.numFallas || rowIdx + 1}{' '}
                              {r.lugarEnsayo ? `(Det. ${r.lugarEnsayo})` : ''}
                            </span>
                            <select
                              value={r.soldadorCuno || ''}
                              onChange={(e) =>
                                handleRowFieldChange(rowIdx, 'soldadorCuno', e.target.value)
                              }
                              className="border border-amber-300 rounded px-2 py-1 bg-white text-[11px] font-semibold text-slate-800"
                            >
                              <option value="">Elegir soldador...</option>
                              {involvedWelders.map((w) => (
                                <option key={w} value={w}>
                                  {w}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {welderBreakdown.allocations.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="px-2.5 py-2 rounded-lg bg-emerald-50/80 border border-emerald-200 text-[11px] font-semibold text-emerald-950 leading-snug">
                        {formatWelderAssignmentNotice(welderBreakdown.allocations)}
                      </div>

                      {welderBreakdown.allocations.map((alloc) => (
                        <div
                          key={alloc.soldadorLabel}
                          className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-800 truncate">
                              {alloc.soldadorLabel}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              Base: {formatWeldUnits(alloc.shareUnidades)} unid. · Errores:{' '}
                              {alloc.assignedErrors}
                              {alloc.isEdited ? ' · Editado manualmente' : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700">
                              <span>Aprob.</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={alloc.aprobadas}
                                onChange={(e) =>
                                  handleEditWelderAllocation(
                                    alloc.soldadorLabel,
                                    'aprobadas',
                                    e.target.value
                                  )
                                }
                                className="w-14 border border-slate-300 rounded px-1.5 py-0.5 text-center font-bold text-emerald-800 bg-white tabular-nums"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-[10.5px] font-semibold text-red-700">
                              <span>Rech.</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={alloc.rechazadas}
                                onChange={(e) =>
                                  handleEditWelderAllocation(
                                    alloc.soldadorLabel,
                                    'rechazadas',
                                    e.target.value
                                  )
                                }
                                className="w-14 border border-slate-300 rounded px-1.5 py-0.5 text-center font-bold text-red-800 bg-white tabular-nums"
                              />
                            </label>
                          </div>
                        </div>
                      ))}

                      {(() => {
                        const assignedSum = roundWeldUnits(
                          welderBreakdown.allocations.reduce(
                            (acc, a) => acc + a.aprobadas + a.rechazadas,
                            0
                          )
                        );
                        const hasCustom =
                          Boolean(data.soldadoresUnidadesEditadas) &&
                          Object.keys(data.soldadoresUnidadesEditadas || {}).length > 0;
                        const showsDiff =
                          welderBreakdown.allocations.length >= 2 &&
                          welderBreakdown.totalUnidades > 0 &&
                          Math.abs(assignedSum - welderBreakdown.totalUnidades) > 0.01;
                        if (!hasCustom && !showsDiff) return null;
                        return (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            {showsDiff ? (
                              <span className="text-[10.5px] font-semibold text-amber-800 tabular-nums">
                                Sumatoria asignada: {formatWeldUnits(assignedSum)} /{' '}
                                {welderBreakdown.totalUnidades} unid.
                              </span>
                            ) : (
                              <span />
                            )}
                            {hasCustom && (
                              <button
                                type="button"
                                onClick={handleResetWelderAllocations}
                                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-600 hover:text-blue-700"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Recalcular automático</span>
                              </button>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Operador máquina soldadora automática de arco sumergido
              </label>
              <input
                type="text"
                value={data.operadorMSRSA}
                onChange={(e) => onChange({ operadorMSRSA: e.target.value })}
                placeholder="no aplicable"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800 block">Cordones de soldadura con PC</span>
                <span className="text-[11px] text-slate-500">Penetración Completa</span>
              </div>
              <button
                type="button"
                onClick={() => onChange({ cordonesSoldaduraPC: !data.cordonesSoldaduraPC })}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                  data.cordonesSoldaduraPC
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {data.cordonesSoldaduraPC ? 'SÍ [ X ]' : 'NO [ ]'}
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800 block">Empalme a tope</span>
                <span className="text-[11px] text-slate-500">Unión a tope evaluada</span>
              </div>
              <button
                type="button"
                onClick={() => onChange({ empalmeATope: !data.empalmeATope })}
                className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                  data.empalmeATope
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {data.empalmeATope ? 'SÍ [ X ]' : 'NO [ ]'}
              </button>
            </div>
          </div>
          </fieldset>
        </div>

        {/* TARJETA 4: RECTANGULITOS DE DETALLES A, B, C, D Y ESPESORES DE PÁG 2 */}
        <div
          id="card-zonas"
          className={`bg-white rounded-2xl border border-indigo-200 ${getCardBorderAccent(
            cardStatusMeta[3].status
          )} card-relief overflow-hidden flex flex-col md:col-span-2`}
        >
          <div className="bg-indigo-50/70 border-b border-indigo-200 p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0">
                <CheckSquare2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-slate-900">
                    4. Croquis y Rectangulitos de Inspección ({lugarOptions.join(', ')})
                  </h3>
                  {getStatusBadge(cardStatusMeta[3].status, {
                    ok: 'Evaluadas',
                    warn: 'Pendiente',
                    alert: 'A reparar',
                  })}
                </div>
                <p className="text-[11px] text-slate-600">
                  Espesores, longitud de soldadura y opción de eliminar zonas no ensayadas (Página 2)
                </p>
              </div>
            </div>
            <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600">Zonas a ensayar:</span>
                <div className="flex bg-white rounded-lg border border-indigo-200 p-0.5 text-[11px]">
                  {(
                    [
                      { count: 1 as const, label: '1 (A)' },
                      { count: 2 as const, label: '2 (A-B)' },
                      { count: 3 as const, label: '3 (A-C)' },
                      { count: 4 as const, label: '4 (A-D)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.count}
                      type="button"
                      onClick={() => handleSetZoneCount(opt.count)}
                      className={`px-2 py-0.5 rounded font-bold transition-colors disabled:opacity-60 ${
                        lugarOptions.length === opt.count &&
                        lugarOptions.every((l, idx) => l === EXTENDED_DETAIL_LETTERS[idx])
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 hover:bg-indigo-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleAddOneZone}
                  disabled={!nextZoneLetter}
                  title={
                    nextZoneLetter
                      ? `Agregar Zona ${nextZoneLetter}`
                      : 'Máximo de zonas alcanzado (A-L)'
                  }
                  className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold text-[11px] shadow-xs transition-colors"
                >
                  <span>+1</span>
                </button>
                {lugarOptions.length > 4 && (
                  <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 border border-indigo-300 font-bold text-[10.5px]">
                    {lugarOptions.length} zonas
                  </span>
                )}
              </div>
            </fieldset>
          </div>

          <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0">
            <div className="p-5 space-y-5 text-xs">
            {/* Selector de tipo de croquis */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700">Esquema / Croquis de Pieza:</span>
                <select
                  value={data.croquisPiezaTipo}
                  onChange={(e) => {
                    const nextTipo = e.target.value as ReportData['croquisPiezaTipo'];
                    onChange({
                      croquisPiezaTipo: nextTipo,
                      croquisTransform: { x: 0, y: 0, scale: 1 },
                      ...(nextTipo !== 'custom' ? { croquisCustomImage: null } : {}),
                    });
                  }}
                  className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800 focus:ring-1 focus:ring-blue-500"
                >
                  <option value="empalme_tope_wah">Empalme a tope WAH</option>
                  <option value="custom">Subir croquis (solo esta pieza)</option>
                </select>
                {data.croquisPiezaTipo === 'custom' && (
                  <>
                    <button
                      type="button"
                      onClick={() => croquisFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 bg-white border border-slate-300 hover:bg-blue-50 hover:border-blue-400 px-2.5 py-1.5 rounded-lg font-semibold text-slate-700 hover:text-blue-700 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        {data.croquisCustomImage ? 'Cambiar croquis' : 'Subir PDF / imagen'}
                      </span>
                    </button>
                    {data.croquisCustomImage && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            croquisCustomImage: null,
                            croquisTransform: { x: 0, y: 0, scale: 1 },
                          })
                        }
                        title="Quitar croquis cargado de esta pieza"
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar</span>
                      </button>
                    )}
                  </>
                )}
                <input
                  ref={croquisFileInputRef}
                  type="file"
                  accept="image/*,.pdf,application/pdf"
                  className="hidden"
                  onChange={handlePieceCroquisUpload}
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">Palpador Normal:</span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      palpadorNormalEvaluacion:
                        data.palpadorNormalEvaluacion === 'aceptable' ? '' : 'aceptable',
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    data.palpadorNormalEvaluacion === 'aceptable'
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  Aceptable {data.palpadorNormalEvaluacion === 'aceptable' ? '[X]' : '[ ]'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      palpadorNormalEvaluacion:
                        data.palpadorNormalEvaluacion === 'no_aceptable' ? '' : 'no_aceptable',
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg border font-semibold ${
                    data.palpadorNormalEvaluacion === 'no_aceptable'
                      ? 'bg-red-50 border-red-600 text-red-800'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  No aceptable {data.palpadorNormalEvaluacion === 'no_aceptable' ? '[X]' : '[ ]'}
                </button>
              </div>
            </div>

            {/* Rectángulos de zonas activas (A..L) con opción para eliminar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {lugarOptions.map((letter) => {
                const zoneData = getDetailZoneData(data, letter);

                return (
                  <DetailCardControl
                    key={letter}
                    label={letter}
                    espesor={zoneData.espesor}
                    longSold={zoneData.longSold}
                    status={zoneData.status}
                    onEspesorChange={(val) =>
                      onChange(buildDetailZonePatch(data, letter, { espesor: val }))
                    }
                    onLongSoldChange={(val) =>
                      onChange(buildDetailZonePatch(data, letter, { longSold: val }))
                    }
                    onStatusChange={(st) => handleDetailStatusChange(letter, st)}
                    onRemove={
                      lugarOptions.length > 1 ? () => handleRemoveZone(letter) : undefined
                    }
                  />
                );
              })}
            </div>

            {removedZoneLetters.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
                <span>Zonas omitidas:</span>
                {removedZoneLetters.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleAddZone(letter)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700 font-semibold text-slate-700 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Zona {letter}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Footer Page 2 Measurements: Espesor Ala, Espesor Placa, Sumatoria */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Espesor Ala (mm)</label>
                <input
                  type="text"
                  value={data.espesorAla}
                  onChange={(e) => onChange({ espesorAla: e.target.value })}
                  placeholder="22.5"
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Espesor Placa (mm)</label>
                <input
                  type="text"
                  value={data.espesorPlaca}
                  onChange={(e) => onChange({ espesorPlaca: e.target.value })}
                  placeholder="22.2"
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Sumatoria Longitud Soldadura (mm)
                </label>
                <input
                  type="text"
                  value={data.sumatoriaLongitudSoldadura}
                  onChange={(e) => onChange({ sumatoriaLongitudSoldadura: e.target.value })}
                  placeholder="1200"
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 font-extrabold text-blue-900"
                />
              </div>
            </div>
            </div>
          </fieldset>
        </div>

        {/* TARJETA 5: TABLA DE FALLAS Y OBSERVACIONES */}
        <div
          id="card-fallas"
          className={`bg-white rounded-2xl border border-slate-200 ${getCardBorderAccent(
            cardStatusMeta[4].status
          )} card-relief overflow-hidden flex flex-col md:col-span-2`}
        >
          <div className="bg-slate-50 border-b border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center font-bold shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-slate-900">5. Tabla Registro de Fallas</h3>
                  {getStatusBadge(cardStatusMeta[4].status, {
                    ok: hasAnyFlaws ? 'Reparadas' : 'Sin fallas (OK)',
                    warn: 'Sin evaluar',
                    alert: 'Con fallas',
                  })}
                </div>
                <p className="text-[11px] text-slate-500">Indicaciones, estado por detalle y OK general</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOkGeneral}
                disabled={isLocked || hasAnyFlaws}
                title={
                  isLocked
                    ? 'Planilla bloqueada por aprobado definitivo'
                    : hasAnyFlaws
                    ? 'Disponible solo cuando no hay fallas registradas en la tabla'
                    : 'Sellar OK en Tabla Registro de Ensayo y en todos los detalles del croquis'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all ${
                  isLocked || hasAnyFlaws
                    ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    : isOkGeneralActive
                    ? 'bg-blue-700 text-white border-blue-800 shadow-sm hover:bg-blue-800'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-sm'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isOkGeneralActive ? 'OK General ✓' : 'OK General'}</span>
              </button>

              <button
                type="button"
                disabled={isLocked}
                onClick={handleAddFalla}
                className="inline-flex items-center gap-1 bg-red-600 hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Registrar defectos</span>
              </button>
            </div>
          </div>

          <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0 flex-1">
            <div className="p-5 space-y-3.5 flex-1 text-xs">
            {/* Control individual por cada detalle (A, B, C, D) */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">
                  Evaluación individual por detalle ({lugarOptions.join(' - ')})
                </span>
                <span className="text-[10px] text-slate-500">
                  Sella automáticamente en el croquis
                </span>
              </div>

              <div className="space-y-1.5">
                {lugarOptions.map((sec) => {
                  const status = getDetailZoneData(data, sec).status;
                  const isNA = status === 'NA';
                  const isZonaOk = status === 'OK';
                  const isFalla = status === 'REPARAR';
                  const isRepOk = status === 'REP_OK';
                  const sectorHasFlaw = activeFlawRows.some(
                    (r) => r.lugarEnsayo.trim().toUpperCase() === sec
                  );

                  return (
                    <div
                      key={sec}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-800 text-white font-bold text-[10.5px] flex items-center justify-center">
                          {sec}
                        </span>
                        <span className="font-bold text-slate-800 text-[11px]">Detalle {sec}</span>
                      </div>

                      {isNA ? (
                        <span className="px-2.5 py-0.5 rounded bg-slate-200 text-slate-600 font-bold text-[10px]">
                          N/A
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDetailZonaOk(sec)}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold transition-all ${
                              isZonaOk
                                ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                                : 'bg-white text-blue-700 border-blue-300 hover:bg-blue-50'
                            }`}
                          >
                            Zona OK
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDetailFallaConfirmada(sec)}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold transition-all ${
                              isFalla
                                ? 'bg-red-600 text-white border-red-700 shadow-xs'
                                : 'bg-white text-red-700 border-red-300 hover:bg-red-50'
                            }`}
                          >
                            Falla Confirmada
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDetailReparacionOk(sec)}
                            disabled={!sectorHasFlaw}
                            title={
                              sectorHasFlaw
                                ? `Confirmar reparación en detalle ${sec}`
                                : 'Primero registre o confirme una falla en este detalle'
                            }
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold transition-all ${
                              !sectorHasFlaw
                                ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                : isRepOk
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                            }`}
                          >
                            Reparación OK
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {visibleRowCount === 0 ? (
              <div className="border border-dashed border-slate-300 bg-slate-50/80 rounded-xl px-4 py-5 text-center space-y-1">
                <div className="text-xs font-bold text-slate-600">Sin fallas registradas</div>
                <div className="text-[11px] text-slate-500">
                  Use <span className="font-semibold text-red-600">+ Registrar defectos</span> si detecta alguna indicación a reportar.
                </div>
              </div>
            ) : (
              <>
                {/* Column labels */}
                <div className="grid grid-cols-12 gap-1.5 px-2 text-[10px] font-bold text-slate-500 uppercase tracking-tight">
                  <div className="col-span-1 text-center">Nº</div>
                  <div className="col-span-2">Lugar</div>
                  <div className="col-span-3 text-center">Prof. (mm)</div>
                  <div className="col-span-3 text-center">Long. (mm)</div>
                  <div className="col-span-2 text-center">Grado</div>
                  <div className="col-span-1"></div>
                </div>

                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
                  {data.tablaRegistro.slice(0, visibleRowCount).map((row, idx) => {
                    const isCustomLugar =
                      Boolean(row.lugarEnsayo) &&
                      !(lugarOptions as readonly string[]).includes(row.lugarEnsayo.trim().toUpperCase());

                    return (
                      <div
                        key={row.id}
                        className={`rounded-xl border p-2 space-y-2 transition-colors ${
                          row.reparacionConfirmada
                            ? 'bg-emerald-50/50 border-emerald-300'
                            : row.confirmada
                            ? 'bg-red-50/40 border-red-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        {/* Inputs Row */}
                        <div className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                          <div
                            className={`col-span-1 h-7 rounded flex items-center justify-center font-mono font-extrabold text-xs ${
                              row.reparacionConfirmada
                                ? 'bg-emerald-600 text-white'
                                : row.confirmada
                                ? 'bg-red-600 text-white'
                                : row.numFallas
                                ? 'bg-slate-700 text-white'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                            title="Número de falla correlativo"
                          >
                            {row.numFallas || '—'}
                          </div>

                          <select
                            value={row.lugarEnsayo}
                            onChange={(e) => handleRowFieldChange(idx, 'lugarEnsayo', e.target.value)}
                            className="col-span-2 h-7 border border-slate-300 rounded px-1 bg-white text-[11px] font-bold text-slate-800 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          >
                            <option value="">--</option>
                            {isCustomLugar && (
                              <option value={row.lugarEnsayo}>{row.lugarEnsayo}</option>
                            )}
                            {lugarOptions.map((lug) => (
                              <option key={lug} value={lug}>
                                {lug}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            value={row.profundidad}
                            placeholder="Prof"
                            onChange={(e) => handleRowFieldChange(idx, 'profundidad', e.target.value)}
                            className="col-span-3 h-7 border border-slate-300 rounded px-1.5 bg-white text-[11px] text-center font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />

                          <input
                            type="text"
                            value={row.longitudAprox}
                            placeholder="Long"
                            onChange={(e) => handleRowFieldChange(idx, 'longitudAprox', e.target.value)}
                            className="col-span-3 h-7 border border-slate-300 rounded px-1.5 bg-white text-[11px] text-center font-medium focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />

                          <input
                            type="text"
                            value={row.gradoFallas}
                            placeholder="A/B/C"
                            onChange={(e) => handleRowFieldChange(idx, 'gradoFallas', e.target.value)}
                            className="col-span-2 h-7 border border-slate-300 rounded px-1 bg-white text-[11px] text-center uppercase font-bold focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          />

                          <div className="col-span-1 text-center">
                            <button
                              type="button"
                              onClick={() => handleClearFallaRow(idx)}
                              title="Eliminar defecto"
                              className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </div>
                        </div>

                        {/* Soldador responsable del defecto (para múltiples soldadores) */}
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <span className="text-[10.5px] font-semibold text-slate-600">
                            Soldador del defecto:
                          </span>
                          <select
                            value={
                              row.soldadorCuno ||
                              (involvedWelders.length === 1 ? involvedWelders[0] : '')
                            }
                            onChange={(e) =>
                              handleRowFieldChange(idx, 'soldadorCuno', e.target.value)
                            }
                            className={`h-7 border rounded px-2 text-[11px] font-semibold bg-white focus:ring-1 focus:ring-blue-500 focus:outline-none ${
                              involvedWelders.length > 1 && !row.soldadorCuno
                                ? 'border-amber-400 text-amber-800'
                                : 'border-slate-300 text-slate-800'
                            }`}
                          >
                            <option value="">
                              {involvedWelders.length > 1
                                ? '-- Asignar soldador involucrado --'
                                : involvedWelders.length === 1
                                ? involvedWelders[0]
                                : '-- Seleccionar soldador --'}
                            </option>
                            {(involvedWelders.length > 0
                              ? involvedWelders
                              : allSoldadorOptions.map((o) => o.label)
                            ).map((w) => (
                              <option key={w} value={w}>
                                {w}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Confirmation Action Buttons Row: Zona OK / Falla Confirmada / Reparación OK */}
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              const sec = row.lugarEnsayo.trim().toUpperCase();
                              if (
                                sec &&
                                (lugarOptions.includes(sec) || isCoreDetailLetter(sec))
                              ) {
                                onChange({
                                  tablaRegistro: normalizeCorrelativeFallas(
                                    data.tablaRegistro.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            lugarEnsayo: '',
                                            numFallas: '',
                                            profundidad: '',
                                            longitudAprox: '',
                                            gradoFallas: '',
                                            confirmada: false,
                                            reparacionConfirmada: false,
                                          }
                                        : r
                                    )
                                  ),
                                  ...buildDetailZonePatch(data, sec, { status: 'OK' }),
                                });
                                setMinVisibleRows((prev) => Math.max(0, prev - 1));
                              } else {
                                handleClearFallaRow(idx);
                              }
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[10px] font-bold transition-all bg-white text-blue-700 border-blue-300 hover:bg-blue-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Zona OK</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleConfirmarFalla(idx)}
                            className={`flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[10px] font-bold transition-all ${
                              row.confirmada && !row.reparacionConfirmada
                                ? 'bg-red-600 text-white border-red-700 shadow-xs'
                                : row.confirmada
                                ? 'bg-red-50 text-red-700 border-red-300'
                                : 'bg-white text-red-700 border-red-300 hover:bg-red-50'
                            }`}
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Falla Confirmada</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleConfirmarReparacion(idx)}
                            className={`flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[10px] font-bold transition-all ${
                              row.reparacionConfirmada
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                            }`}
                          >
                            <Wrench className="w-3 h-3" />
                            <span>Reparación OK</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-slate-200">
              <span className="font-semibold text-slate-700">Indicaciones no relevantes:</span>
              <div className="flex gap-3">
                <label className="flex items-center gap-1 cursor-pointer font-medium">
                  <input
                    type="radio"
                    name="card-indicaciones"
                    checked={data.indicacionesNoRelevantes === 'SI'}
                    onChange={() => onChange({ indicacionesNoRelevantes: 'SI' })}
                  />
                  <span>Sí [X]</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer font-medium">
                  <input
                    type="radio"
                    name="card-indicaciones"
                    checked={data.indicacionesNoRelevantes === 'NO'}
                    onChange={() => onChange({ indicacionesNoRelevantes: 'NO' })}
                  />
                  <span>No [X]</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-600">Sello circular "OK" en tabla:</span>
              <button
                type="button"
                onClick={() => onChange({ showOkStampTabla1: !data.showOkStampTabla1 })}
                className={`px-2 py-0.5 rounded text-xs font-semibold ${
                  data.showOkStampTabla1
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {data.showOkStampTabla1 ? 'Visible' : 'Oculto'}
              </button>
            </div>
            </div>
          </fieldset>
        </div>

        {/* TARJETA 6: DICTAMEN FINAL, FECHAS, REVISIÓN Y RESPONSABLE */}
        <div
          id="card-dictamen"
          className={`bg-white rounded-2xl border border-slate-200 ${getCardBorderAccent(
            cardStatusMeta[5].status
          )} card-relief overflow-hidden flex flex-col md:col-span-2`}
        >
          <div className="bg-slate-50 border-b border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
                <FileCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-slate-900">6. Dictamen Final, Fechas y Responsable</h3>
                <p className="text-[11px] text-slate-500">Aprobación, fechas y sello técnico</p>
              </div>
            </div>
            {getStatusBadge(cardStatusMeta[5].status, {
              ok: data.resultadoEnsayo || 'Completa',
              warn: 'Pendiente',
              alert: approvalWarnings.length > 0 ? 'Revisar consistencia' : 'Rechazado',
            })}
          </div>

          <fieldset disabled={isLocked} className="border-0 p-0 m-0 min-w-0">
            <div className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Resultado del Ensayo</label>
                <select
                  value={data.resultadoEnsayo}
                  onChange={(e) => onChange({ resultadoEnsayo: e.target.value as any })}
                  className={`w-full border rounded-xl px-3 py-2 font-black text-sm uppercase ${
                    data.resultadoEnsayo === 'APROBADO'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : data.resultadoEnsayo === 'RECHAZADO'
                      ? 'bg-red-50 border-red-500 text-red-800'
                      : data.resultadoEnsayo === 'CONDICIONAL'
                      ? 'bg-amber-50 border-amber-500 text-amber-800'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <option value="">-- Sin definir --</option>
                  <option value="APROBADO">APROBADO</option>
                  <option value="RECHAZADO">RECHAZADO</option>
                  <option value="CONDICIONAL">CONDICIONAL</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fecha de Evaluación</label>
                <div className="flex items-stretch border border-slate-300 rounded-xl overflow-hidden bg-white focus-within:ring-2 focus-within:ring-blue-500">
                  <input
                    type="text"
                    value={data.fechaEvaluacion}
                    onChange={(e) => onChange({ fechaEvaluacion: e.target.value })}
                    placeholder="DD/MM/AA"
                    className="flex-1 min-w-0 px-3 py-2 font-bold text-slate-800 focus:outline-none bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const todayStr = new Date().toLocaleDateString('es-AR', {
                        year: '2-digit',
                        month: '2-digit',
                        day: '2-digit',
                      });
                      onChange({ fechaEvaluacion: todayStr });
                    }}
                    title="Completar automáticamente con la fecha de hoy"
                    className="px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border-l border-slate-300 font-bold text-[11px] tracking-wide transition-colors shrink-0"
                  >
                    HOY
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fecha de Aprobación</label>
                <div className="flex items-stretch border border-slate-300 rounded-xl overflow-hidden bg-white focus-within:ring-2 focus-within:ring-blue-500">
                  <input
                    type="text"
                    value={data.fechaAprobacion}
                    onChange={(e) => onChange({ fechaAprobacion: e.target.value })}
                    placeholder="DD/MM/AA"
                    className="flex-1 min-w-0 px-3 py-2 font-bold text-slate-800 focus:outline-none bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const todayStr = new Date().toLocaleDateString('es-AR', {
                        year: '2-digit',
                        month: '2-digit',
                        day: '2-digit',
                      });
                      onChange({ fechaAprobacion: todayStr });
                    }}
                    title="Completar automáticamente con la fecha de hoy"
                    className="px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border-l border-slate-300 font-bold text-[11px] tracking-wide transition-colors shrink-0"
                  >
                    HOY
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fecha de Reparación</label>
                <div className="flex items-stretch border border-slate-300 rounded-xl overflow-hidden bg-white focus-within:ring-2 focus-within:ring-blue-500">
                  <input
                    type="text"
                    value={data.fechaReparacion || ''}
                    onChange={(e) => onChange({ fechaReparacion: e.target.value })}
                    placeholder="Si hubo reparación"
                    className="flex-1 min-w-0 px-3 py-2 font-bold text-slate-800 focus:outline-none bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const todayStr = new Date().toLocaleDateString('es-AR', {
                        year: '2-digit',
                        month: '2-digit',
                        day: '2-digit',
                      });
                      onChange({ fechaReparacion: todayStr });
                    }}
                    title="Completar automáticamente con la fecha de hoy"
                    className="px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border-l border-slate-300 font-bold text-[11px] tracking-wide transition-colors shrink-0"
                  >
                    HOY
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-800 text-sm">{data.responsableNombre}</div>
                <div className="text-xs text-slate-600 font-medium">
                  {data.responsableNivel} • {data.responsableCertificacion}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ showResponsableStamp: !data.showResponsableStamp })}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
                    data.showResponsableStamp
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  {data.showResponsableStamp ? 'Sello en Planilla: Sí' : 'Sello en Planilla: No'}
                </button>
                <button
                  type="button"
                  onClick={onOpenSignature}
                  className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-sm transition-colors"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Configurar Firma y Sello</span>
                </button>
              </div>
            </div>

            {/* Soft Consistency Alerts before closing / approving */}
            {approvalWarnings.length > 0 && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-1.5"
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  <Info className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Avisos de consistencia antes de cerrar como APROBADO:</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-[11px] font-medium">
                  {approvalWarnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            </div>
          </fieldset>

          {/* Direct Next Piece Action at the bottom of Tarjeta 6 */}
          {nextPieceInfo && (
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <span className="text-[11px] text-slate-500 font-medium">
                Flujo continuo de carátula
              </span>
              <button
                type="button"
                onClick={nextPieceInfo.onGo}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-white shadow-xs transition-colors ${
                  nextPieceInfo.isPending
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600'
                }`}
              >
                <span>{nextPieceInfo.label}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Smart Pre-Print Checklist Banner */}
      <div
        className={`rounded-2xl border px-5 py-3.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
          missingChecklist.length === 0
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        {missingChecklist.length === 0 ? (
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Planilla completa: todos los datos clave de ensayo están cargados.</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Campos pendientes antes de cerrar:</span>
            </span>
            {missingChecklist.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => jumpToCard(item.id, item.expandHeader)}
                className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-semibold transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom CTA to see preview and generate PDF */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 card-relief flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-bold text-slate-900 text-sm">¿Listo para emitir el informe?</div>
          <div className="text-xs text-slate-500">
            Los cambios se guardan automáticamente en la hoja resumen de la obra. También podés verificar la vista previa o imprimir PDF.
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoToPreview}
            className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 dark:border dark:border-slate-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow transition-all"
          >
            <Eye className="w-4 h-4 text-blue-400" />
            <span>Ver Vista Previa del Informe</span>
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl font-extrabold text-xs shadow-md transition-all"
          >
            <Printer className="w-4 h-4" />
            <span>Generar / Imprimir PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
