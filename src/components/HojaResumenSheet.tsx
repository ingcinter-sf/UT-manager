import React from 'react';
import { CaratulaConfig, HojaResumenItem, ObraItem, PiezaItem } from '../types';
import { CinterLogo } from './CinterLogo';
import { getEffectiveFechaReparacion, isPiezaLocked, MAX_PIEZAS_PER_HOJA_RESUMEN } from '../utils';
import { ArrowLeft, Printer, ExternalLink } from 'lucide-react';

interface HojaResumenSheetProps {
  obra: ObraItem;
  caratula: CaratulaConfig | undefined;
  hoja: HojaResumenItem;
  onUpdateHoja: (patch: Partial<HojaResumenItem>) => void;
  onUpdateCaratula?: (patch: Partial<CaratulaConfig>) => void;
  onUpdatePieza?: (piezaId: string, fechaReparacion: string) => void;
  onOpenPieza?: (pieza: PiezaItem) => void;
  onClose: () => void;
}

export const HojaResumenSheet: React.FC<HojaResumenSheetProps> = ({
  obra,
  caratula,
  hoja,
  onUpdateHoja,
  onUpdateCaratula,
  onUpdatePieza,
  onOpenPieza,
  onClose,
}) => {
  const isTope = Boolean(caratula?.empalmeATope);
  const isPC = caratula ? caratula.cordonesSoldaduraPC : true;

  // Pieces belonging to this Caratula whose UT falls inside [utDesde, utHasta]
  const matchingPiezas = (caratula?.piezas || [])
    .filter((p) => {
      const n = parseInt(p.ensayoNumero, 10);
      if (isNaN(n)) return false;
      return n >= hoja.utDesde && n <= hoja.utHasta;
    })
    .sort((a, b) => parseInt(a.ensayoNumero, 10) - parseInt(b.ensayoNumero, 10));

  const piezaByUt = new Map<number, PiezaItem>();
  matchingPiezas.forEach((p) => {
    const n = parseInt(p.ensayoNumero, 10);
    if (!isNaN(n) && !piezaByUt.has(n)) {
      piezaByUt.set(n, p);
    }
  });

  const rangeCount = Math.max(0, hoja.utHasta - hoja.utDesde + 1);
  const totalSlots = Math.min(
    MAX_PIEZAS_PER_HOJA_RESUMEN,
    Math.max(25, rangeCount, matchingPiezas.length)
  );
  const compactRows = totalSlots > 28;

  const displayRows = Array.from({ length: totalSlots }, (_, idx) => {
    const utCandidate = hoja.utDesde + idx;
    const withinRange = utCandidate <= hoja.utHasta;
    const pieza = withinRange ? piezaByUt.get(utCandidate) : undefined;
    return {
      index: idx,
      utNumber: withinRange ? String(utCandidate) : '',
      pieza,
    };
  });

  const evaluatedCount = matchingPiezas.filter((p) => Boolean(p.reportData?.resultadoEnsayo)).length;

  return (
    <div className="w-full flex flex-col items-center">
      {/* Top Action Bar (hidden on print) */}
      <div className="no-print w-full max-w-[210mm] mb-4 bg-white p-3 rounded-xl shadow-sm border border-slate-300 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-blue-600" />
            <span>Volver a Control de Obra</span>
          </button>
          <span className="text-xs text-slate-600 font-medium">
            Hoja Resumen Nº <strong className="text-slate-900">{hoja.numeroHoja}</strong> · Carátula{' '}
            <strong className="text-slate-900">{hoja.caratulaLetra}</strong> · UT{' '}
            <span className="font-mono font-bold text-slate-900">
              {hoja.utDesde}–{hoja.utHasta}
            </span>{' '}
            ({evaluatedCount} ensayadas)
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg text-xs shadow transition-colors"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Imprimir / Guardar PDF</span>
        </button>
      </div>

      {/* Printable A4 Hoja Resumen Sheet */}
      <div className="sheet-page bg-white text-black mx-auto border-[1.6px] border-black shadow-xl print:shadow-none flex flex-col justify-start">
        <div className="border-[1.5px] border-black m-2 print:m-1 flex-1 flex flex-col">
          {/* Header Box */}
          <div className="grid grid-cols-12 border-b-[1.5px] border-black min-h-[68px]">
            <div className="col-span-2 border-r-[1.5px] border-black p-1.5 flex items-center justify-center">
              <CinterLogo className="w-16 h-auto" />
            </div>
            <div className="col-span-8 flex items-center px-4 gap-3">
              <span className="font-extrabold text-[19px] tracking-tight">OBRA:</span>
              <span className="font-extrabold text-[19px] tracking-tight uppercase text-blue-950">
                {obra.nombre}
              </span>
            </div>
            <div className="col-span-2 flex flex-col items-center justify-center py-1 px-2">
              <span className="text-[10px] font-bold tracking-tight mb-0.5">Nº DE HOJA</span>
              <div className="w-11 h-11 rounded-full border-[1.4px] border-black flex items-center justify-center">
                <input
                  type="text"
                  value={String(hoja.numeroHoja)}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    if (!isNaN(parsed) && parsed > 0) {
                      onUpdateHoja({ numeroHoja: parsed });
                    }
                  }}
                  className="w-8 text-center font-extrabold text-[15px] bg-transparent focus:bg-yellow-50 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Subheader Metadata Box */}
          <div className="border-b-[1.5px] border-black px-3 py-2 space-y-1.5 text-[11px]">
            {/* Line 1: UT + TOPE + SOLDADURAS CON PC */}
            <div className="flex items-center gap-6">
              <span className="font-extrabold text-[14px] mr-2">UT</span>
              <button
                type="button"
                onClick={() =>
                  caratula && onUpdateCaratula?.({ empalmeATope: !caratula.empalmeATope })
                }
                className="flex items-center gap-2 cursor-pointer"
              >
                <span className="w-6 h-4 border-[1.3px] border-black flex items-center justify-center font-bold text-[11px] bg-white">
                  {isTope ? 'X' : ''}
                </span>
                <span className="font-semibold">TOPE</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  caratula &&
                  onUpdateCaratula?.({ cordonesSoldaduraPC: !caratula.cordonesSoldaduraPC })
                }
                className="flex items-center gap-2 cursor-pointer"
              >
                <span className="w-6 h-4 border-[1.3px] border-black flex items-center justify-center font-bold text-[11px] bg-white">
                  {isPC ? 'X' : ''}
                </span>
                <span className="font-semibold">SOLDADURAS CON PC</span>
              </button>
            </div>

            {/* Line 2: CARATULA | Nº LOTE | TIPO PIEZA */}
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold">CARATULA:</span>
                <input
                  type="text"
                  value={hoja.caratulaLetra}
                  onChange={(e) =>
                    onUpdateHoja({ caratulaLetra: e.target.value.toUpperCase() })
                  }
                  className="w-12 h-5 border-[1.3px] border-black text-center font-bold uppercase focus:bg-yellow-50 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold">Nº LOTE:</span>
                <input
                  type="text"
                  value={hoja.lote}
                  onChange={(e) => onUpdateHoja({ lote: e.target.value })}
                  className="w-14 h-5 border-[1.3px] border-black text-center font-bold focus:bg-yellow-50 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <span className="font-semibold whitespace-nowrap">TIPO PIEZA:</span>
                <input
                  type="text"
                  value={hoja.tipoPieza ?? caratula?.titulo ?? ''}
                  onChange={(e) => onUpdateHoja({ tipoPieza: e.target.value })}
                  className="flex-1 min-w-0 h-5 border-[1.3px] border-black px-1.5 font-semibold focus:bg-yellow-50 focus:outline-none"
                />
              </div>
            </div>

            {/* Line 3: CANTIDAD | CANTIDAD A EVALUAR */}
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold">CANTIDAD:</span>
                <input
                  type="text"
                  value={hoja.cantidad ?? ''}
                  onChange={(e) => onUpdateHoja({ cantidad: e.target.value })}
                  placeholder={rangeCount > 0 ? String(rangeCount) : ''}
                  className="w-16 h-5 border-[1.3px] border-black text-center font-bold focus:bg-yellow-50 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold">CANTIDAD A EVALUAR:</span>
                <input
                  type="text"
                  value={hoja.cantidadEvaluar ?? (rangeCount > 0 ? String(rangeCount) : '')}
                  onChange={(e) => onUpdateHoja({ cantidadEvaluar: e.target.value })}
                  className="w-16 h-5 border-[1.3px] border-black text-center font-bold focus:bg-yellow-50 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 flex flex-col">
            <table className="w-full border-collapse table-fixed">
              <thead>
                <tr className="border-b-[1.4px] border-black text-[10.5px] font-bold text-center bg-slate-50 print:bg-white">
                  <th className="w-[10%] border-r border-black py-1 px-1">UT Nº</th>
                  <th className="w-[26%] border-r border-black py-1 px-1.5">PIEZA</th>
                  <th className="w-[20%] border-r border-black py-1 px-1">RESULTADO</th>
                  <th className="w-[22%] border-r border-black py-1 px-1">FECHA EVALUACION</th>
                  <th className="w-[22%] py-1 px-1">FECHA REPARACION</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map(({ index, utNumber, pieza }) => {
                  const resultado = pieza?.reportData?.resultadoEnsayo || '';
                  const fechaEval = pieza?.reportData?.fechaEvaluacion || '';
                  const fechaRep = pieza ? getEffectiveFechaReparacion(pieza) : '';

                  return (
                    <tr
                      key={index}
                      className={`border-b border-black ${
                        compactRows ? 'h-[19px] text-[9.5px]' : 'h-[24px] text-[10.5px]'
                      } ${pieza ? 'hover:bg-blue-50/40 print:hover:bg-transparent' : ''}`}
                    >
                      <td className="border-r border-black text-center font-mono font-bold px-1">
                        {pieza ? pieza.ensayoNumero || utNumber : utNumber}
                      </td>
                      <td className="border-r border-black px-1.5 font-semibold truncate">
                        {pieza ? (
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-blue-950">{pieza.identificacion}</span>
                            {onOpenPieza && (
                              <button
                                type="button"
                                onClick={() => onOpenPieza(pieza)}
                                title="Abrir planilla de esta pieza"
                                className="no-print text-blue-600 hover:text-blue-800 shrink-0"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : (
                          ''
                        )}
                      </td>
                      <td
                        className={`border-r border-black text-center font-bold px-1 ${
                          resultado === 'APROBADO'
                            ? 'text-emerald-800 print:text-black'
                            : resultado === 'RECHAZADO'
                            ? 'text-red-700 print:text-black'
                            : resultado === 'CONDICIONAL'
                            ? 'text-amber-700 print:text-black'
                            : ''
                        }`}
                      >
                        {resultado}
                      </td>
                      <td className="border-r border-black text-center font-medium px-1">
                        {fechaEval}
                      </td>
                      <td className="text-center font-medium px-1">
                        {pieza && onUpdatePieza && !isPiezaLocked(pieza) ? (
                          <input
                            type="text"
                            value={fechaRep}
                            onChange={(e) => onUpdatePieza(pieza.id, e.target.value)}
                            placeholder=""
                            className="w-full text-center bg-transparent focus:bg-yellow-50 focus:outline-none"
                          />
                        ) : (
                          fechaRep
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
