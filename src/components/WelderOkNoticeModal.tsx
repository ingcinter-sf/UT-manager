import React, { useEffect, useMemo, useState } from 'react';
import { ReportData, SoldadorOption, SoldadorUnitOverride } from '../types';
import {
  computeSoldadoresBreakdownForReport,
  createSoldadorOption,
  extractSoldadorCuno,
  extractSoldadorDisplayName,
  formatSoldadoresLabel,
  formatWelderAssignmentNotice,
  formatWeldUnits,
  getReportSoldadores,
  roundWeldUnits,
} from '../utils';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  RotateCcw,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

interface WelderOkNoticeModalProps {
  isOpen: boolean;
  report: ReportData;
  allSoldadorOptions: SoldadorOption[];
  onConfirm: (updatedPatch: Partial<ReportData>, summaryText: string) => void;
  onClose: () => void;
  onAddCustomSoldador?: (s: SoldadorOption) => void;
}

interface DraftRow {
  aprobadas: string;
  rechazadas: string;
  fecha: string;
  isEdited: boolean;
}

export const WelderOkNoticeModal: React.FC<WelderOkNoticeModalProps> = ({
  isOpen,
  report,
  allSoldadorOptions,
  onConfirm,
  onClose,
  onAddCustomSoldador,
}) => {
  const [involvedWelders, setInvolvedWelders] = useState<string[]>([]);
  const [defectAssignments, setDefectAssignments] = useState<Record<number, string>>({});
  const [allocDrafts, setAllocDrafts] = useState<Record<string, DraftRow>>({});
  const [showWelderPicker, setShowWelderPicker] = useState(false);
  const [welderSearch, setWelderSearch] = useState('');
  const [showNewWelder, setShowNewWelder] = useState(false);
  const [newNombre, setNewNombre] = useState('');
  const [newCuno, setNewCuno] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const involved = getReportSoldadores(report);
    const breakdown = computeSoldadoresBreakdownForReport(report);

    const defects: Record<number, string> = {};
    for (const { index, row } of breakdown.defectRows) {
      defects[index] = row.soldadorCuno || (involved.length === 1 ? involved[0] : '');
    }

    const drafts: Record<string, DraftRow> = {};
    for (const alloc of breakdown.allocations) {
      drafts[alloc.soldadorLabel] = {
        aprobadas: String(alloc.aprobadas),
        rechazadas: String(alloc.rechazadas),
        fecha: alloc.fecha,
        isEdited: alloc.isEdited,
      };
    }

    setInvolvedWelders(involved);
    setDefectAssignments(defects);
    setAllocDrafts(drafts);
    setShowWelderPicker(involved.length === 0);
    setWelderSearch('');
    setShowNewWelder(false);
    setNewNombre('');
    setNewCuno('');
  }, [isOpen, report]);

  const mergedOptions = useMemo(() => {
    const map = new Map<string, SoldadorOption>();
    for (const s of allSoldadorOptions) {
      map.set(s.label, s);
    }
    for (const w of involvedWelders) {
      if (!map.has(w)) {
        map.set(w, {
          nombre: extractSoldadorDisplayName(w),
          cuno: extractSoldadorCuno(w),
          label: w,
        });
      }
    }
    return Array.from(map.values());
  }, [allSoldadorOptions, involvedWelders]);

  const autoBreakdown = useMemo(() => {
    const simulatedTabla = Array.isArray(report.tablaRegistro)
      ? report.tablaRegistro.map((row, idx) =>
          idx in defectAssignments
            ? { ...row, soldadorCuno: defectAssignments[idx] }
            : row
        )
      : [];

    const simulated: ReportData = {
      ...report,
      soldadoresInvolucrados: involvedWelders,
      soldadorCuno: formatSoldadoresLabel(involvedWelders),
      tablaRegistro: simulatedTabla,
      soldadoresUnidadesEditadas: undefined,
    };

    return computeSoldadoresBreakdownForReport(simulated);
  }, [report, involvedWelders, defectAssignments]);

  const effectiveRows = useMemo(() => {
    return autoBreakdown.allocations.map((autoAlloc) => {
      const d = allocDrafts[autoAlloc.soldadorLabel];
      const parsedAprob = d ? parseFloat(d.aprobadas.replace(',', '.')) : autoAlloc.aprobadasAuto;
      const parsedRech = d ? parseFloat(d.rechazadas.replace(',', '.')) : autoAlloc.rechazadasAuto;
      const aprobadas =
        isNaN(parsedAprob) || parsedAprob < 0 ? 0 : roundWeldUnits(parsedAprob);
      const rechazadas =
        isNaN(parsedRech) || parsedRech < 0 ? 0 : roundWeldUnits(parsedRech);
      return {
        autoAlloc,
        aprobadasStr: d ? d.aprobadas : String(autoAlloc.aprobadasAuto),
        rechazadasStr: d ? d.rechazadas : String(autoAlloc.rechazadasAuto),
        fechaStr: d ? d.fecha : autoAlloc.fecha,
        isEdited: Boolean(d?.isEdited),
        aprobadas,
        rechazadas,
      };
    });
  }, [autoBreakdown.allocations, allocDrafts]);

  const noticeText = useMemo(
    () =>
      formatWelderAssignmentNotice(
        effectiveRows.map((r) => ({
          soldadorLabel: r.autoAlloc.soldadorLabel,
          aprobadas: r.aprobadas,
          rechazadas: r.rechazadas,
        }))
      ),
    [effectiveRows]
  );

  const totalAssigned = useMemo(
    () =>
      roundWeldUnits(
        effectiveRows.reduce((sum, r) => sum + r.aprobadas + r.rechazadas, 0)
      ),
    [effectiveRows]
  );

  if (!isOpen) return null;

  const handleToggleWelder = (label: string) => {
    const exists = involvedWelders.includes(label);
    const nextWelders = exists
      ? involvedWelders.filter((w) => w !== label)
      : [...involvedWelders, label];

    const nextDefects = { ...defectAssignments };
    if (exists) {
      for (const k of Object.keys(nextDefects)) {
        const idx = Number(k);
        if (nextDefects[idx] === label) {
          nextDefects[idx] = nextWelders.length === 1 ? nextWelders[0] : '';
        }
      }
    } else if (nextWelders.length === 1) {
      for (const k of Object.keys(nextDefects)) {
        const idx = Number(k);
        if (!nextDefects[idx]) nextDefects[idx] = nextWelders[0];
      }
    }

    // When changing involved welders in this modal, reset non-edited drafts so split updates evenly
    const nextDrafts: Record<string, DraftRow> = {};
    for (const w of nextWelders) {
      if (allocDrafts[w]?.isEdited) {
        nextDrafts[w] = allocDrafts[w];
      }
    }

    setInvolvedWelders(nextWelders);
    setDefectAssignments(nextDefects);
    setAllocDrafts(nextDrafts);
  };

  const handleAddInlineWelder = () => {
    const nombre = newNombre.trim();
    const cuno = newCuno.trim();
    if (!nombre) return;
    const option = createSoldadorOption(nombre, cuno);
    onAddCustomSoldador?.(option);
    if (!involvedWelders.includes(option.label)) {
      handleToggleWelder(option.label);
    }
    setNewNombre('');
    setNewCuno('');
    setShowNewWelder(false);
  };

  const handleUpdateField = (
    label: string,
    patch: Partial<DraftRow>,
    fallbackAuto: { aprobadasAuto: number; rechazadasAuto: number; fecha: string }
  ) => {
    const current = allocDrafts[label] || {
      aprobadas: String(fallbackAuto.aprobadasAuto),
      rechazadas: String(fallbackAuto.rechazadasAuto),
      fecha: fallbackAuto.fecha,
      isEdited: false,
    };
    setAllocDrafts({
      ...allocDrafts,
      [label]: {
        ...current,
        ...patch,
        isEdited: true,
      },
    });
  };

  const handleResetEvenSplit = () => {
    setAllocDrafts({});
  };

  const handleConfirm = () => {
    const nextOverrides: Record<string, SoldadorUnitOverride> = {};
    for (const row of effectiveRows) {
      const { autoAlloc, aprobadas, rechazadas, fechaStr, isEdited } = row;
      const existingNote = report.soldadoresUnidadesEditadas?.[autoAlloc.soldadorLabel]?.notas;
      const fechaChanged =
        Boolean(fechaStr.trim()) && fechaStr.trim() !== autoAlloc.fecha.trim();

      if (
        isEdited ||
        aprobadas !== autoAlloc.aprobadasAuto ||
        rechazadas !== autoAlloc.rechazadasAuto ||
        fechaChanged ||
        existingNote
      ) {
        nextOverrides[autoAlloc.soldadorLabel] = {
          aprobadas,
          rechazadas,
          ...(fechaStr.trim() ? { fecha: fechaStr.trim() } : {}),
          ...(existingNote ? { notas: existingNote } : {}),
        };
      }
    }

    const nextTabla = Array.isArray(report.tablaRegistro)
      ? report.tablaRegistro.map((row, idx) =>
          idx in defectAssignments
            ? { ...row, soldadorCuno: defectAssignments[idx] || '' }
            : row
        )
      : report.tablaRegistro;

    onConfirm(
      {
        soldadoresInvolucrados: involvedWelders,
        soldadorCuno: formatSoldadoresLabel(involvedWelders),
        tablaRegistro: nextTabla,
        soldadoresUnidadesEditadas:
          Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
      },
      noticeText
    );
  };

  const hasAnyManualChange =
    Object.keys(allocDrafts).some((k) => allocDrafts[k]?.isEdited) ||
    effectiveRows.some(
      (r) =>
        r.aprobadas !== r.autoAlloc.aprobadasAuto ||
        r.rechazadas !== r.autoAlloc.rechazadasAuto
    );

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 truncate">
                Asignación de Unidades a Soldadores · Informe OK
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {report.obra ? `${report.obra} · ` : ''}
                {report.identificacionPieza || 'Pieza'}
                {report.ensayoNumero ? ` · UT Nº ${report.ensayoNumero}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-200 text-slate-500 shrink-0"
            title="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Primary Notice Card Banner */}
          <div
            className={`p-3.5 rounded-xl border ${
              involvedWelders.length > 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {involvedWelders.length > 0 ? (
                <Flame className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
              )}
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                  Aviso de asignación
                </div>
                <p className="text-sm font-bold leading-snug">{noticeText}</p>
                <p className="text-[11px] opacity-80 tabular-nums">
                  {autoBreakdown.longitudMm > 0 && involvedWelders.length > 1 ? (
                    <>
                      {autoBreakdown.longitudMm} mm ÷ {involvedWelders.length} ={' '}
                      {Math.round((autoBreakdown.longitudMm / involvedWelders.length) * 10) / 10}{' '}
                      mm c/u ·{' '}
                    </>
                  ) : null}
                  Total calculado:{' '}
                  <strong>{autoBreakdown.totalUnidades} unid.</strong>
                  {involvedWelders.length > 0 && (
                    <>
                      {' '}
                      · Suma actual asignada:{' '}
                      <strong>{formatWeldUnits(totalAssigned)} unid.</strong>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          {involvedWelders.length >= 2 &&
            autoBreakdown.totalUnidades > 0 &&
            Math.abs(totalAssigned - autoBreakdown.totalUnidades) > 0.01 && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium tabular-nums">
                Distribución personalizada: la suma asignada ({formatWeldUnits(totalAssigned)}{' '}
                unid.) difiere del total calculado ({autoBreakdown.totalUnidades} unid.).
              </div>
            )}

          {/* Editable Allocation Rows */}
          {effectiveRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800">
                  Unidades por soldador (editable)
                </span>
                {hasAnyManualChange && (
                  <button
                    type="button"
                    onClick={handleResetEvenSplit}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Dividir equitativamente</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {effectiveRows.map((row) => {
                  const cuno = extractSoldadorCuno(row.autoAlloc.soldadorLabel);
                  const nombre = extractSoldadorDisplayName(row.autoAlloc.soldadorLabel);
                  return (
                    <div
                      key={row.autoAlloc.soldadorLabel}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          {cuno ? `Cuño ${cuno} · ` : ''}
                          {nombre}
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          División auto: {formatWeldUnits(row.autoAlloc.aprobadasAuto)} aprob.
                          {row.autoAlloc.rechazadasAuto > 0
                            ? ` / ${formatWeldUnits(row.autoAlloc.rechazadasAuto)} rech.`
                            : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-4">
                          <label className="block text-[10.5px] font-semibold text-emerald-700 mb-0.5">
                            Unid. Aprobadas
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.aprobadasStr}
                            onChange={(e) =>
                              handleUpdateField(
                                row.autoAlloc.soldadorLabel,
                                { aprobadas: e.target.value },
                                row.autoAlloc
                              )
                            }
                            onBlur={() => {
                              if (row.isEdited && row.aprobadasStr !== String(row.aprobadas)) {
                                handleUpdateField(
                                  row.autoAlloc.soldadorLabel,
                                  { aprobadas: String(row.aprobadas) },
                                  row.autoAlloc
                                );
                              }
                            }}
                            className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold text-emerald-800 tabular-nums"
                          />
                        </div>
                        <div className="col-span-4">
                          <label className="block text-[10.5px] font-semibold text-red-700 mb-0.5">
                            Unid. Rechazadas
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.rechazadasStr}
                            onChange={(e) =>
                              handleUpdateField(
                                row.autoAlloc.soldadorLabel,
                                { rechazadas: e.target.value },
                                row.autoAlloc
                              )
                            }
                            onBlur={() => {
                              if (row.isEdited && row.rechazadasStr !== String(row.rechazadas)) {
                                handleUpdateField(
                                  row.autoAlloc.soldadorLabel,
                                  { rechazadas: String(row.rechazadas) },
                                  row.autoAlloc
                                );
                              }
                            }}
                            className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold text-red-800 tabular-nums"
                          />
                        </div>
                        <div className="col-span-4">
                          <label className="block text-[10.5px] font-semibold text-slate-600 mb-0.5">
                            Fecha
                          </label>
                          <input
                            type="text"
                            value={row.fechaStr}
                            onChange={(e) =>
                              handleUpdateField(
                                row.autoAlloc.soldadorLabel,
                                { fecha: e.target.value },
                                row.autoAlloc
                              )
                            }
                            placeholder="DD/MM/AA"
                            className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono text-slate-800 tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Defect assignment if any defect rows exist (e.g. repaired piece approved) */}
          {autoBreakdown.defectRows.length > 0 && involvedWelders.length > 0 && (
            <div className="space-y-2 p-3 rounded-lg border border-amber-200 bg-amber-50/50">
              <div className="font-bold text-amber-900">
                Fallas registradas en la tabla ({autoBreakdown.defectRows.length})
              </div>
              <div className="space-y-1.5">
                {autoBreakdown.defectRows.map(({ index, row }) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-800">
                      Falla Nº {row.numFallas || index + 1}
                      {row.lugarEnsayo ? ` · Detalle ${row.lugarEnsayo}` : ''}
                    </span>
                    <select
                      value={defectAssignments[index] || ''}
                      onChange={(e) =>
                        setDefectAssignments({
                          ...defectAssignments,
                          [index]: e.target.value,
                        })
                      }
                      className="border border-slate-300 rounded px-2 py-1 bg-white font-semibold text-slate-800"
                    >
                      <option value="">-- Sin asignar --</option>
                      {involvedWelders.map((w) => (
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

          {/* Welder Selector Toggle / Checklist */}
          <div className="border-t border-slate-200 pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowWelderPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-blue-700"
              >
                <Users className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {showWelderPicker
                    ? `Ocultar selección de soldadores (${involvedWelders.length})`
                    : `Cambiar soldadores tildados (${involvedWelders.length})`}
                </span>
              </button>

              {onAddCustomSoldador && (
                <button
                  type="button"
                  onClick={() => {
                    setShowWelderPicker(true);
                    setShowNewWelder((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>{showNewWelder ? 'Cerrar alta' : '+ Nuevo soldador'}</span>
                </button>
              )}
            </div>

            {showNewWelder && (
              <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-lg grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newNombre}
                  onChange={(e) => setNewNombre(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="col-span-6 border border-slate-300 rounded-lg px-2 py-1 bg-white text-slate-800"
                />
                <input
                  type="text"
                  value={newCuno}
                  onChange={(e) => setNewCuno(e.target.value)}
                  placeholder="Cuño"
                  className="col-span-3 border border-slate-300 rounded-lg px-2 py-1 bg-white font-mono text-center text-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddInlineWelder}
                  className="col-span-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg px-2 py-1"
                >
                  Sumar
                </button>
              </div>
            )}

            {showWelderPicker && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={welderSearch}
                    onChange={(e) => setWelderSearch(e.target.value)}
                    placeholder="Buscar por nombre o cuño..."
                    className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-[11px] text-slate-800"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-1.5 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {mergedOptions
                    .filter((s) => {
                      const q = welderSearch.trim().toLowerCase();
                      return !q || s.label.toLowerCase().includes(q);
                    })
                    .map((s) => {
                      const checked = involvedWelders.includes(s.label);
                      return (
                        <label
                          key={s.label}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                            checked
                              ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleWelder(s.label)}
                          />
                          <span className="truncate flex-1">{s.nombre}</span>
                          {s.cuno && (
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                              {s.cuno}
                            </span>
                          )}
                        </label>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700"
          >
            Omitir aviso
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-bold text-white"
          >
            Confirmar asignación
          </button>
        </div>
      </div>
    </div>
  );
};
