import React, { useMemo, useState } from 'react';
import { FolderKanban, ArrowUpRight } from 'lucide-react';
import { formatWeldUnits, roundWeldUnits, SoldadorLedgerEntry } from '../utils';

export interface WelderSummaryRow {
  soldadorLabel: string;
  cuno: string;
  nombre: string;
  registrosCount: number;
  aprobadas: number;
  rechazadas: number;
  totalUnidades: number;
  porcentajeRechazo: number;
  porcentajeAprobacion: number;
  ultimaFecha: string;
  ultimaFechaIso: string;
  hasUnassignedErrors: boolean;
}

export interface ObraWelderGroup {
  obraNombre: string;
  cliente?: string;
  clienteLogo?: string | null;
  registrosCount: number;
  aprobadas: number;
  rechazadas: number;
  totalUnidades: number;
  porcentajeRechazo: number;
  porcentajeAprobacion: number;
  welders: WelderSummaryRow[];
}

export interface KpiTotalsSummary {
  activeWeldersCount: number;
  aprobadas: number;
  rechazadas: number;
  totalUnidades: number;
  pctRechazo: number;
}

type ChartScaleMode = 'cantidad' | 'calidad';
type ChartSortMode = 'total' | 'rechazo' | 'aprobacion' | 'cuno';

const sortWelderRows = (rows: WelderSummaryRow[], sortMode: ChartSortMode): WelderSummaryRow[] => {
  const copy = [...rows];
  copy.sort((a, b) => {
    if (sortMode === 'rechazo') {
      if (b.porcentajeRechazo !== a.porcentajeRechazo) {
        return b.porcentajeRechazo - a.porcentajeRechazo;
      }
      if (b.rechazadas !== a.rechazadas) return b.rechazadas - a.rechazadas;
      return b.totalUnidades - a.totalUnidades;
    }
    if (sortMode === 'aprobacion') {
      if (b.porcentajeAprobacion !== a.porcentajeAprobacion) {
        return b.porcentajeAprobacion - a.porcentajeAprobacion;
      }
      return b.aprobadas - a.aprobadas;
    }
    if (sortMode === 'cuno') {
      const ca = parseInt(a.cuno || '999999', 10);
      const cb = parseInt(b.cuno || '999999', 10);
      if (!isNaN(ca) && !isNaN(cb) && ca !== cb) return ca - cb;
      if (a.cuno !== b.cuno) return (a.cuno || '').localeCompare(b.cuno || '');
      return a.nombre.localeCompare(b.nombre);
    }
    if (b.totalUnidades !== a.totalUnidades) {
      return b.totalUnidades - a.totalUnidades;
    }
    return a.nombre.localeCompare(b.nombre);
  });
  return copy;
};

const ChartLegend: React.FC = () => (
  <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
    <div className="inline-flex items-center gap-1.5 text-emerald-800">
      <span className="w-3 h-3 rounded-xs bg-emerald-600 inline-block shrink-0" />
      <span>Unid. Aprobadas</span>
    </div>
    <div className="inline-flex items-center gap-1.5 text-red-800">
      <span className="w-3 h-3 rounded-xs bg-red-600 inline-block shrink-0" />
      <span>Unid. Rechazadas</span>
    </div>
  </div>
);

interface StackedWelderBarsProps {
  rows: WelderSummaryRow[];
  scaleMode: ChartScaleMode;
  onSelectWelder?: (soldadorLabel: string) => void;
}

const StackedWelderBars: React.FC<StackedWelderBarsProps> = ({
  rows,
  scaleMode,
  onSelectWelder,
}) => {
  const maxUnits = useMemo(
    () => Math.max(1, ...rows.map((r) => r.totalUnidades)),
    [rows]
  );

  return (
    <div className="space-y-2">
      {/* Subtle Scale Reference Header */}
      <div className="hidden sm:flex items-center gap-3 text-[10px] font-mono text-slate-400 tabular-nums pb-1 border-b border-slate-100">
        <div className="w-44 md:w-52 shrink-0 text-slate-500 font-sans font-semibold">
          Cuño · Soldador
        </div>
        <div className="flex-1 flex items-center justify-between">
          <span>0</span>
          {scaleMode === 'cantidad' ? (
            <>
              <span>{Math.round(maxUnits * 0.25)}</span>
              <span>{Math.round(maxUnits * 0.5)}</span>
              <span>{Math.round(maxUnits * 0.75)}</span>
              <span>{formatWeldUnits(maxUnits)} unid.</span>
            </>
          ) : (
            <>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </>
          )}
        </div>
        <div className="w-44 md:w-48 shrink-0 text-right text-slate-500 font-sans font-semibold">
          Aprob. / Rech. · Total (%)
        </div>
      </div>

      {/* Bars */}
      <div className="divide-y divide-slate-100">
        {rows.map((row) => {
          const aprobPct =
            scaleMode === 'cantidad'
              ? (row.aprobadas / maxUnits) * 100
              : row.totalUnidades > 0
              ? (row.aprobadas / row.totalUnidades) * 100
              : 0;
          const rechPct =
            scaleMode === 'cantidad'
              ? (row.rechazadas / maxUnits) * 100
              : row.totalUnidades > 0
              ? (row.rechazadas / row.totalUnidades) * 100
              : 0;

          return (
            <div
              key={row.soldadorLabel}
              className="py-2 print:py-1.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 print:break-inside-avoid"
            >
              {/* Welder Label */}
              <div className="sm:w-44 md:w-52 shrink-0 flex items-center justify-between sm:justify-start gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-9 text-center py-0.5 rounded bg-amber-50 border border-amber-300 font-mono text-[11px] font-extrabold text-slate-900 tabular-nums shrink-0">
                    {row.cuno || '-'}
                  </span>
                  {onSelectWelder ? (
                    <button
                      type="button"
                      onClick={() => onSelectWelder(row.soldadorLabel)}
                      title={`Ver registros de ${row.nombre}`}
                      className="text-xs font-bold text-slate-900 hover:text-blue-700 truncate text-left inline-flex items-center gap-1 group"
                    >
                      <span className="truncate">{row.nombre}</span>
                      <ArrowUpRight className="w-3 h-3 text-slate-400 group-hover:text-blue-600 opacity-0 group-hover:opacity-100 shrink-0 print:hidden" />
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {row.nombre}
                    </span>
                  )}
                </div>
                <span className="sm:hidden text-[11px] font-mono font-bold text-slate-700 tabular-nums">
                  {formatWeldUnits(row.totalUnidades)} u.
                </span>
              </div>

              {/* Bar Track */}
              <div className="flex-1 min-w-0">
                <div
                  className="relative h-6 bg-slate-100 rounded-md overflow-hidden flex items-stretch border border-slate-200/80"
                  title={`${row.nombre}: ${formatWeldUnits(row.aprobadas)} aprobadas, ${formatWeldUnits(row.rechazadas)} rechazadas (${row.porcentajeAprobacion}% aprob.)`}
                >
                  {/* Subtle vertical grid guides */}
                  <div className="absolute inset-y-0 left-1/4 w-px bg-slate-200/70 pointer-events-none" />
                  <div className="absolute inset-y-0 left-1/2 w-px bg-slate-200/70 pointer-events-none" />
                  <div className="absolute inset-y-0 left-3/4 w-px bg-slate-200/70 pointer-events-none" />

                  {aprobPct > 0 && (
                    <div
                      className="relative z-10 h-full bg-emerald-600 flex items-center justify-end pr-1.5 transition-all duration-300"
                      style={{ width: `${Math.max(aprobPct, row.aprobadas > 0 ? 1.5 : 0)}%` }}
                    >
                      {aprobPct >= 14 && (
                        <span className="text-[10px] font-mono font-bold text-white tabular-nums leading-none">
                          {formatWeldUnits(row.aprobadas)}
                        </span>
                      )}
                    </div>
                  )}
                  {rechPct > 0 && (
                    <div
                      className="relative z-10 h-full bg-red-600 flex items-center justify-center px-1 transition-all duration-300"
                      style={{ width: `${Math.max(rechPct, row.rechazadas > 0 ? 1.5 : 0)}%` }}
                    >
                      {rechPct >= 10 && (
                        <span className="text-[10px] font-mono font-bold text-white tabular-nums leading-none">
                          {formatWeldUnits(row.rechazadas)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Numeric Readout */}
              <div className="sm:w-44 md:w-48 shrink-0 flex items-center sm:justify-end justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span>
                  <span className="font-bold text-emerald-700">
                    {formatWeldUnits(row.aprobadas)}
                  </span>
                  <span className="text-slate-400"> / </span>
                  <span
                    className={
                      row.rechazadas > 0 ? 'font-bold text-red-700' : 'text-slate-500'
                    }
                  >
                    {formatWeldUnits(row.rechazadas)}
                  </span>
                </span>
                <span className="font-extrabold text-slate-900">
                  Total {formatWeldUnits(row.totalUnidades)}
                </span>
                <span
                  className={
                    row.porcentajeRechazo > 0
                      ? 'font-bold text-red-700'
                      : 'text-emerald-700 font-semibold'
                  }
                >
                  ({row.porcentajeAprobacion}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface WelderTotalsChartViewProps {
  rows: WelderSummaryRow[];
  kpiTotals: KpiTotalsSummary;
  filteredCount: number;
  onSelectWelder: (soldadorLabel: string) => void;
}

export const WelderTotalsChartView: React.FC<WelderTotalsChartViewProps> = ({
  rows,
  kpiTotals,
  filteredCount,
  onSelectWelder,
}) => {
  const [scaleMode, setScaleMode] = useState<ChartScaleMode>('cantidad');
  const [sortMode, setSortMode] = useState<ChartSortMode>('total');

  const sortedRows = useMemo(() => sortWelderRows(rows, sortMode), [rows, sortMode]);

  const weldersWithRejections = useMemo(
    () =>
      [...rows]
        .filter((r) => r.rechazadas > 0)
        .sort((a, b) => {
          if (b.porcentajeRechazo !== a.porcentajeRechazo) {
            return b.porcentajeRechazo - a.porcentajeRechazo;
          }
          return b.rechazadas - a.rechazadas;
        }),
    [rows]
  );

  const topApproved = useMemo(
    () =>
      [...rows]
        .filter((r) => r.totalUnidades > 0)
        .sort((a, b) => b.aprobadas - a.aprobadas)
        .slice(0, 4),
    [rows]
  );

  // Donut Ring SVG math
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const total = kpiTotals.totalUnidades;
  const aprobRatio = total > 0 ? kpiTotals.aprobadas / total : 0;
  const rechRatio = total > 0 ? kpiTotals.rechazadas / total : 0;
  const aprobLen = circumference * aprobRatio;
  const rechLen = circumference * rechRatio;
  const pctAprob =
    total > 0 ? Math.round((kpiTotals.aprobadas / total) * 1000) / 10 : 0;

  return (
    <div className="space-y-4 print:space-y-3">
      {/* Chart Controls & Legend Strip */}
      <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="print:hidden flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
            role="group"
            aria-label="Escala del gráfico"
          >
            <button
              type="button"
              onClick={() => setScaleMode('cantidad')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all whitespace-nowrap ${
                scaleMode === 'cantidad'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unidades (Cantidad)
            </button>
            <button
              type="button"
              onClick={() => setScaleMode('calidad')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all whitespace-nowrap ${
                scaleMode === 'calidad'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              % Calidad (100%)
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-semibold">Orden:</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as ChartSortMode)}
              className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="total">Mayor volumen total</option>
              <option value="rechazo">Mayor % de rechazo</option>
              <option value="aprobacion">Mayor % de aprobación</option>
              <option value="cuno">Número de cuño</option>
            </select>
          </div>
        </div>

        <div className="hidden print:block font-bold text-slate-800">
          Gráfico de Desempeño por Soldador ({scaleMode === 'calidad' ? 'Escala % Calidad' : 'Escala Unidades'})
        </div>

        <ChartLegend />
      </div>

      {/* Main Chart Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 print:grid-cols-12 gap-4 print:gap-3 items-start">
        {/* Horizontal Stacked Bar Chart */}
        <div className="xl:col-span-8 print:col-span-8 bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-5 print:p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Desempeño comparativo por soldador
              </h3>
              <p className="text-[11px] text-slate-500">
                {scaleMode === 'cantidad'
                  ? 'Proporción de unidades aprobadas y rechazadas según volumen evaluado'
                  : 'Comparativa normalizada al 100% de tasa de aprobación vs. rechazo'}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {sortedRows.length} soldador{sortedRows.length === 1 ? '' : 'es'}
            </span>
          </div>

          <StackedWelderBars
            rows={sortedRows}
            scaleMode={scaleMode}
            onSelectWelder={onSelectWelder}
          />
        </div>

        {/* Right Summary Panel: Global Donut + Quality Highlights */}
        <div className="xl:col-span-4 print:col-span-4 bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-5 print:p-3.5 space-y-4 print:break-inside-avoid">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Balance global del período</h3>
            <p className="text-[11px] text-slate-500">
              Distribución total sobre {formatWeldUnits(total)} unidades
            </p>
          </div>

          {/* SVG Donut */}
          <div className="flex items-center justify-center gap-5 py-1">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="18"
                  className="text-slate-100"
                />
                {aprobLen > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="18"
                    strokeDasharray={`${aprobLen} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {rechLen > 0 && (
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#dc2626"
                    strokeWidth="18"
                    strokeDasharray={`${rechLen} ${circumference}`}
                    strokeDashoffset={-aprobLen}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-extrabold font-mono text-slate-900 tabular-nums leading-none">
                  {pctAprob}%
                </span>
                <span className="mt-0.5 text-[10px] font-semibold text-slate-500">
                  Aprobación
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[11px] font-sans font-semibold text-emerald-700">
                  Aprobadas
                </div>
                <div className="text-base font-bold text-emerald-700">
                  {formatWeldUnits(kpiTotals.aprobadas)} ({pctAprob}%)
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans font-semibold text-red-700">
                  Rechazadas
                </div>
                <div className="text-base font-bold text-red-700">
                  {formatWeldUnits(kpiTotals.rechazadas)} ({kpiTotals.pctRechazo}%)
                </div>
              </div>
            </div>
          </div>

          {/* Quality Alerts / Top Performers */}
          <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
            <div>
              <div className="text-[11px] font-bold text-slate-700 mb-1.5">
                Soldadores con rechazos ({weldersWithRejections.length})
              </div>
              {weldersWithRejections.length === 0 ? (
                <p className="text-[11px] text-emerald-700 font-semibold">
                  Sin rechazos registrados en este filtro.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {weldersWithRejections.slice(0, 5).map((r) => (
                    <div
                      key={r.soldadorLabel}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate font-semibold text-slate-800">
                        <span className="font-mono text-slate-500 mr-1">
                          [{r.cuno || '-'}]
                        </span>
                        {r.nombre}
                      </span>
                      <span className="font-mono font-bold text-red-700 tabular-nums shrink-0">
                        {formatWeldUnits(r.rechazadas)}/{formatWeldUnits(r.totalUnidades)} ({r.porcentajeRechazo}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {topApproved.length > 0 && (
              <div className="pt-2.5 border-t border-slate-100">
                <div className="text-[11px] font-bold text-slate-700 mb-1.5">
                  Mayor volumen aprobado
                </div>
                <div className="space-y-1.5">
                  {topApproved.map((r) => (
                    <div
                      key={r.soldadorLabel}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate font-semibold text-slate-800">
                        <span className="font-mono text-slate-500 mr-1">
                          [{r.cuno || '-'}]
                        </span>
                        {r.nombre}
                      </span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums shrink-0">
                        {formatWeldUnits(r.aprobadas)} aprob. ({r.porcentajeAprobacion}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact Totals Strip */}
      <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-5 py-3 print:px-3.5 print:py-2 flex flex-wrap items-center justify-between gap-3 text-xs print:break-inside-avoid">
        <span className="font-bold text-slate-900">
          Totales ({rows.length} soldadores · {filteredCount} registros)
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
  );
};

interface WelderObraChartsViewProps {
  groups: ObraWelderGroup[];
  kpiTotals: KpiTotalsSummary;
  filteredCount: number;
  onSelectObraWelder: (obraNombre: string, soldadorLabel: string) => void;
}

export const WelderObraChartsView: React.FC<WelderObraChartsViewProps> = ({
  groups,
  kpiTotals,
  filteredCount,
  onSelectObraWelder,
}) => {
  const [scaleMode, setScaleMode] = useState<ChartScaleMode>('cantidad');

  return (
    <div className="space-y-4 print:space-y-3">
      {/* Controls & Legend Strip */}
      <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="print:hidden flex items-center gap-2">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
            role="group"
            aria-label="Escala del gráfico por obra"
          >
            <button
              type="button"
              onClick={() => setScaleMode('cantidad')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all whitespace-nowrap ${
                scaleMode === 'cantidad'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unidades (Cantidad)
            </button>
            <button
              type="button"
              onClick={() => setScaleMode('calidad')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all whitespace-nowrap ${
                scaleMode === 'calidad'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              % Calidad (100%)
            </button>
          </div>
        </div>
        <div className="hidden print:block font-bold text-slate-800">
          Gráfico por Obra y Soldador ({scaleMode === 'calidad' ? 'Escala % Calidad' : 'Escala Unidades'})
        </div>
        <ChartLegend />
      </div>

      {groups.map((group) => (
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

          <div className="p-5 print:p-3.5">
            <StackedWelderBars
              rows={group.welders}
              scaleMode={scaleMode}
              onSelectWelder={(label) => onSelectObraWelder(group.obraNombre, label)}
            />
          </div>
        </div>
      ))}

      {/* Compact Grand Totals Strip */}
      <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-5 py-3 print:px-3.5 print:py-2 flex flex-wrap items-center justify-between gap-3 text-xs print:break-inside-avoid">
        <span className="font-bold text-slate-900">
          Totales generales ({groups.length} obra{groups.length === 1 ? '' : 's'} ·{' '}
          {filteredCount} registros)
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
  );
};

interface WelderTimelineChartViewProps {
  entries: SoldadorLedgerEntry[];
  welderRows: WelderSummaryRow[];
  kpiTotals: KpiTotalsSummary;
  onSelectWelder: (soldadorLabel: string) => void;
}

interface DailyAggregate {
  key: string;
  fecha: string;
  fechaIso: string;
  aprobadas: number;
  rechazadas: number;
  total: number;
  registrosCount: number;
  weldersCount: number;
}

export const WelderTimelineChartView: React.FC<WelderTimelineChartViewProps> = ({
  entries,
  welderRows,
  kpiTotals,
  onSelectWelder,
}) => {
  const [hoveredDateKey, setHoveredDateKey] = useState<string | null>(null);

  const dailyData = useMemo((): DailyAggregate[] => {
    const byDay = new Map<
      string,
      {
        fecha: string;
        fechaIso: string;
        aprobadas: number;
        rechazadas: number;
        registrosCount: number;
        welders: Set<string>;
      }
    >();

    for (const e of entries) {
      const key = e.fechaIso || e.fecha || 'sin-fecha';
      let day = byDay.get(key);
      if (!day) {
        day = {
          fecha: e.fecha || 'Sin fecha',
          fechaIso: e.fechaIso || '',
          aprobadas: 0,
          rechazadas: 0,
          registrosCount: 0,
          welders: new Set<string>(),
        };
        byDay.set(key, day);
      }
      day.aprobadas = roundWeldUnits(day.aprobadas + e.aprobadas);
      day.rechazadas = roundWeldUnits(day.rechazadas + e.rechazadas);
      day.registrosCount += 1;
      day.welders.add(e.soldadorLabel);
    }

    return Array.from(byDay.entries())
      .map(([key, d]) => ({
        key,
        fecha: d.fecha,
        fechaIso: d.fechaIso,
        aprobadas: d.aprobadas,
        rechazadas: d.rechazadas,
        total: roundWeldUnits(d.aprobadas + d.rechazadas),
        registrosCount: d.registrosCount,
        weldersCount: d.welders.size,
      }))
      .sort((a, b) => {
        if (a.fechaIso && b.fechaIso && a.fechaIso !== b.fechaIso) {
          return a.fechaIso.localeCompare(b.fechaIso);
        }
        return a.fecha.localeCompare(b.fecha);
      });
  }, [entries]);

  const maxDailyTotal = useMemo(
    () => Math.max(1, ...dailyData.map((d) => d.total)),
    [dailyData]
  );

  const inspectedDay =
    dailyData.find((d) => d.key === hoveredDateKey) ||
    dailyData[dailyData.length - 1] ||
    null;

  return (
    <div className="space-y-4 print:space-y-3">
      {/* Daily Stacked Column Chart */}
      <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-5 print:p-3.5 space-y-4 print:break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Evolución diaria de unidades evaluadas
            </h3>
            <p className="text-[11px] text-slate-500">
              {dailyData.length} jornada{dailyData.length === 1 ? '' : 's'} con registros · Orden cronológico
            </p>
          </div>
          <ChartLegend />
        </div>

        {/* Interactive Day Summary Readout */}
        {inspectedDay && (
          <div className="print:hidden px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="font-semibold text-slate-800">
              Fecha <span className="font-mono font-bold text-slate-900">{inspectedDay.fecha}</span>
              <span className="text-slate-400 mx-2">·</span>
              <span className="text-slate-600">
                {inspectedDay.registrosCount} reg. ({inspectedDay.weldersCount} sold.)
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span className="text-emerald-700 font-bold">
                Aprobadas: {formatWeldUnits(inspectedDay.aprobadas)}
              </span>
              <span className="text-red-700 font-bold">
                Rechazadas: {formatWeldUnits(inspectedDay.rechazadas)}
              </span>
              <span className="font-extrabold text-slate-900">
                Total: {formatWeldUnits(inspectedDay.total)}
              </span>
            </div>
          </div>
        )}

        {/* Vertical Columns Chart */}
        <div className="overflow-x-auto print:overflow-visible pb-1">
          <div className="min-w-[460px] print:min-w-0">
            <div className="relative h-56 print:h-44 flex items-end gap-2 sm:gap-3 pt-6 pb-1 px-2 border-b border-slate-300">
              {/* Horizontal Reference Lines */}
              <div className="absolute inset-x-0 top-6 border-t border-dashed border-slate-200 pointer-events-none">
                <span className="text-[9.5px] font-mono text-slate-400 bg-white pr-1 -mt-2 inline-block tabular-nums">
                  {formatWeldUnits(maxDailyTotal)}
                </span>
              </div>
              <div className="absolute inset-x-0 top-[53%] border-t border-dashed border-slate-200 pointer-events-none">
                <span className="text-[9.5px] font-mono text-slate-400 bg-white pr-1 -mt-2 inline-block tabular-nums">
                  {Math.round(maxDailyTotal / 2)}
                </span>
              </div>

              {dailyData.map((day) => {
                const aprobH = (day.aprobadas / maxDailyTotal) * 100;
                const rechH = (day.rechazadas / maxDailyTotal) * 100;
                const isActive = hoveredDateKey === day.key;

                return (
                  <div
                    key={day.key}
                    onMouseEnter={() => setHoveredDateKey(day.key)}
                    className="flex-1 min-w-[34px] max-w-[72px] h-full flex flex-col justify-end items-center group cursor-pointer"
                  >
                    <div className="text-[10px] font-mono font-bold text-slate-700 tabular-nums mb-1">
                      {formatWeldUnits(day.total)}
                    </div>
                    <div
                      className={`w-full max-w-[36px] flex flex-col justify-end rounded-t-md overflow-hidden transition-transform ${
                        isActive ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                      }`}
                      style={{ height: `${Math.max(aprobH + rechH, day.total > 0 ? 4 : 0)}%` }}
                    >
                      {day.rechazadas > 0 && (
                        <div
                          className="w-full bg-red-600"
                          style={{
                            height: `${
                              day.total > 0 ? (day.rechazadas / day.total) * 100 : 0
                            }%`,
                          }}
                        />
                      )}
                      {day.aprobadas > 0 && (
                        <div
                          className="w-full bg-emerald-600"
                          style={{
                            height: `${
                              day.total > 0 ? (day.aprobadas / day.total) * 100 : 0
                            }%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* X-axis Dates */}
            <div className="flex items-start gap-2 sm:gap-3 px-2 pt-1.5">
              {dailyData.map((day) => (
                <div
                  key={`${day.key}-label`}
                  className="flex-1 min-w-[34px] max-w-[72px] text-center"
                >
                  <div className="text-[10px] font-mono font-semibold text-slate-700 tabular-nums truncate">
                    {day.fecha}
                  </div>
                  <div className="text-[9px] text-slate-400 tabular-nums">
                    {day.registrosCount} reg.
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Per-Welder Contribution inside Filtered Date Range */}
      {welderRows.length > 0 && (
        <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg p-5 print:p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Desempeño por soldador en las fechas filtradas
              </h3>
              <p className="text-[11px] text-slate-500">
                Consolidado de unidades aprobadas y rechazadas en el período seleccionado
              </p>
            </div>
          </div>
          <StackedWelderBars
            rows={welderRows}
            scaleMode="cantidad"
            onSelectWelder={onSelectWelder}
          />
        </div>
      )}

      {/* Compact Totals Strip */}
      <div className="bg-white border border-slate-200 print:border-slate-300 rounded-xl print:rounded-lg px-5 py-3 print:px-3.5 print:py-2 flex flex-wrap items-center justify-between gap-3 text-xs print:break-inside-avoid">
        <span className="font-bold text-slate-900">
          Totales ({entries.length} registro{entries.length === 1 ? '' : 's'} · {dailyData.length}{' '}
          jornada{dailyData.length === 1 ? '' : 's'})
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
  );
};
