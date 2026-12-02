import React, { useState } from 'react';
import { ReportData, EnsayoRow, ReparacionRow, SoldadorOption } from '../types';
import { CinterLogo } from './CinterLogo';
import { InspectorStamp, CircularOkStamp } from './InspectorStamp';
import {
  calculateGananciaExploracion,
  ESPESOR_RANGO_OPTIONS,
  formatRangoAplicado,
  formatSoldadoresLabel,
  getActiveSoldadoresRoster,
  getReportSoldadores,
  normalizeCorrelativeFallas,
} from '../utils';

interface ReportPageProps {
  data: ReportData;
  onChange: (updated: Partial<ReportData>) => void;
  onEditSignature?: () => void;
  isPrintMode?: boolean;
  isLocked?: boolean;
  customSoldadores?: SoldadorOption[];
  removedSoldadores?: string[];
}

export const ReportPage1: React.FC<ReportPageProps> = ({
  data,
  onChange,
  onEditSignature,
  isPrintMode,
  isLocked = false,
  customSoldadores = [],
  removedSoldadores = [],
}) => {
  const [manualSoldador, setManualSoldador] = useState(false);
  const [multiSoldadorOpen, setMultiSoldadorOpen] = useState(false);
  const involvedWelders = getReportSoldadores(data);
  const allSoldadorOptions = getActiveSoldadoresRoster(customSoldadores, removedSoldadores);
  const handleTablaRegistroChange = (index: number, field: keyof EnsayoRow, value: string) => {
    if (isLocked) return;
    const updated = data.tablaRegistro.map((row, idx) =>
      idx === index ? { ...row, [field]: value } : row
    );
    if (field === 'numFallas') {
      onChange({ tablaRegistro: updated });
    } else {
      onChange({ tablaRegistro: normalizeCorrelativeFallas(updated) });
    }
  };

  const handleTablaReparacionChange = (index: number, field: keyof ReparacionRow, value: string) => {
    if (isLocked) return;
    const updated = [...data.tablaReparaciones];
    updated[index] = { ...updated[index], [field]: value };
    onChange({ tablaReparaciones: updated });
  };

  return (
    <fieldset
      disabled={Boolean(isLocked && !isPrintMode)}
      className="border-0 p-0 m-0 min-w-0"
    >
      <div className="sheet-page bg-white text-black p-6 font-sans text-xs mx-auto shadow-lg print:shadow-none print:p-0 border border-slate-300 print:border-none relative flex flex-col justify-between">
      <div className="border-[1.8px] border-black flex flex-col flex-1">
        {/* ================= HEADER SECTION ================= */}
        <div className="grid grid-cols-12 border-b-[1.8px] border-black">
          {/* Logo Box */}
          <div className="col-span-2 border-r-[1.8px] border-black p-1.5 flex items-center justify-center bg-white">
            <CinterLogo className="h-[68px]" />
          </div>

          {/* Middle & Right Header Area */}
          <div className="col-span-10 flex flex-col">
            {/* Row 1: Nombre and Página */}
            <div className="grid grid-cols-10 border-b border-black">
              <div className="col-span-7 p-1 px-2 border-r border-black flex flex-col justify-center">
                <span className="text-[10px] text-black font-normal leading-tight">Nombre:</span>
                <span className="font-normal text-[12px] tracking-tight leading-tight uppercase font-sans">
                  ENSAYO NO DESTRUCTIVO – MÉTODO ULTRASONIDO
                </span>
              </div>
              <div className="col-span-3 p-1 px-2 flex items-center justify-start text-[11px] font-normal">
                <span>Página 1 de 2</span>
              </div>
            </div>

            {/* Row 2: Código, Fecha formato planilla */}
            <div className="grid grid-cols-10 border-b border-black">
              <div className="col-span-7 p-1 px-2 border-r border-black flex items-center justify-center font-normal text-xs tracking-wide">
                <span>Código:&nbsp;</span>
                <input
                  type="text"
                  value={data.codigoDoc}
                  onChange={(e) => onChange({ codigoDoc: e.target.value })}
                  className="font-normal text-xs px-1 text-center w-36 focus:bg-yellow-50 focus:outline-none"
                />
              </div>
              <div className="col-span-3 grid grid-cols-2 text-[10px]">
                <div className="border-r border-black p-0.5 px-1.5 leading-tight flex items-center text-[9.5px]">
                  Fecha formato planilla
                </div>
                <div className="p-0.5 px-1 flex items-center justify-center font-normal text-[10.5px]">
                  <input
                    type="text"
                    value={data.fechaFormatoPlanilla}
                    onChange={(e) => onChange({ fechaFormatoPlanilla: e.target.value })}
                    className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Emisor (Static as per specification) */}
            <div className="grid grid-cols-10 border-b border-black">
              <div className="col-span-7 border-r border-black"></div>
              <div className="col-span-3 grid grid-cols-2 text-[10.5px]">
                <div className="border-r border-black p-0.5 px-1.5 font-normal flex items-center">
                  Emisor:
                </div>
                <div className="p-0.5 px-1 flex items-center justify-start font-normal text-black pl-2">
                  {data.emisor || 'MA'}
                </div>
              </div>
            </div>

            {/* Row 4: Revisó & Aprobó */}
            <div className="grid grid-cols-12 text-[10px]">
              <div className="col-span-2 border-r border-black p-1 px-1.5 font-normal flex items-center justify-start">
                Revisó
              </div>
              <div className="col-span-2 border-r border-black flex flex-col">
                <div className="border-b border-black text-center text-[9.5px] py-0.5">Fecha</div>
                <input
                  type="text"
                  value={data.revisoFecha}
                  onChange={(e) => onChange({ revisoFecha: e.target.value })}
                  className="w-full text-center focus:bg-yellow-50 focus:outline-none text-[9.5px] py-0.5"
                />
              </div>
              <div className="col-span-2 border-r border-black flex flex-col">
                <div className="border-b border-black text-center text-[9.5px] py-0.5">Firma</div>
                <input
                  type="text"
                  value={data.revisoFirma}
                  onChange={(e) => onChange({ revisoFirma: e.target.value })}
                  className="w-full text-center focus:bg-yellow-50 focus:outline-none text-[9.5px] py-0.5"
                />
              </div>

              <div className="col-span-2 border-r border-black p-1 px-1.5 font-normal flex items-center justify-start">
                Aprobó
              </div>
              <div className="col-span-2 border-r border-black flex flex-col">
                <div className="border-b border-black text-center text-[9.5px] py-0.5">Fecha</div>
                <input
                  type="text"
                  value={data.aproboFecha}
                  onChange={(e) => onChange({ aproboFecha: e.target.value })}
                  className="w-full text-center focus:bg-yellow-50 focus:outline-none text-[9.5px] py-0.5"
                />
              </div>
              <div className="col-span-2 flex flex-col">
                <div className="border-b border-black text-center text-[9.5px] py-0.5">Firma</div>
                <input
                  type="text"
                  value={data.aproboFirma}
                  onChange={(e) => onChange({ aproboFirma: e.target.value })}
                  className="w-full text-center focus:bg-yellow-50 focus:outline-none text-[9.5px] py-0.5"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ================= SUB-HEADER: CARÁTULA & OBRA ================= */}
        <div className="px-3 pt-3 pb-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold underline underline-offset-2 text-[11.5px]">
              Planilla registro perteneciente a carátula:
            </span>
            <input
              type="text"
              value={data.caratula}
              onChange={(e) => onChange({ caratula: e.target.value })}
              className="w-12 text-left font-bold text-sm uppercase focus:bg-yellow-50 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 pr-8">
            <span className="font-bold underline underline-offset-2 text-[11.5px]">OBRA:</span>
            <input
              type="text"
              value={data.obra}
              onChange={(e) => onChange({ obra: e.target.value })}
              className="w-32 font-extrabold text-sm uppercase px-1 focus:bg-yellow-50 focus:outline-none text-black"
            />
          </div>
        </div>

        {/* ================= INSTRUMENTO, SENSIBILIDAD Y RANGO (BOXED) ================= */}
        <div className="mx-3 mb-2 border-[1.4px] border-black px-2 py-1.5">
          {/* Section title */}
          <div className="text-center font-bold underline underline-offset-2 text-[11.5px] mb-1">
            Instrumento, sensibilidad y rango aplicado.
          </div>

          {/* Instrument selection checkboxes */}
          <div className="flex items-center gap-5 text-[11px] mb-1">
            <span className="font-bold underline underline-offset-2">Instrumento:</span>
            <label className={`flex items-center gap-2 ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}>
              <span>KRAUTKRAMER USM36 DAC</span>
              <span
                onClick={() => {
                  if (isLocked) return;
                  onChange({ instrumento: data.instrumento === 'USM36' ? '' : 'USM36' });
                }}
                className="w-5 h-3.5 border border-black flex items-center justify-center font-bold text-[10px] bg-white select-none"
              >
                {data.instrumento === 'USM36' ? 'X' : ''}
              </span>
            </label>
            <label className={`flex items-center gap-2 ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}>
              <span>KRAUTKRAMER USM100</span>
              <span
                onClick={() => {
                  if (isLocked) return;
                  onChange({ instrumento: data.instrumento === 'USM100' ? '' : 'USM100' });
                }}
                className="w-5 h-3.5 border border-black flex items-center justify-center font-bold text-[10px] bg-white select-none"
              >
                {data.instrumento === 'USM100' ? 'X' : ''}
              </span>
            </label>
          </div>

          {/* Gain and Calibration Lines matching PC_C41000 layout */}
          <div className="space-y-0.5 text-[11px] leading-snug">
            {/* Line 1: Ganancia de referencia */}
            <div className="flex items-center gap-1">
              <span className="font-bold underline underline-offset-2">Ganancia de referencia:</span>
              <input
                type="text"
                value={data.gananciaReferencia}
                onChange={(e) => {
                  const newRef = e.target.value;
                  const autoExpl = calculateGananciaExploracion(
                    newRef,
                    data.correccionTransferencia,
                    data.gananciaBarrido
                  );
                  onChange({ gananciaReferencia: newRef, gananciaExploracion: autoExpl });
                }}
                className="w-12 text-center font-bold focus:bg-yellow-50 focus:outline-none text-blue-900"
              />
              <span className="font-bold">dB</span>
            </div>

            {/* Line 2: Corrección por transferencia & Ganancia de exploración */}
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-6 flex items-center gap-1">
                <span className="font-bold underline underline-offset-2">
                  Corrección por transferencia:
                </span>
                <input
                  type="text"
                  value={data.correccionTransferencia}
                  onChange={(e) => {
                    const newTrans = e.target.value;
                    const autoExpl = calculateGananciaExploracion(
                      data.gananciaReferencia,
                      newTrans,
                      data.gananciaBarrido
                    );
                    onChange({ correccionTransferencia: newTrans, gananciaExploracion: autoExpl });
                  }}
                  className="w-10 text-center font-bold focus:bg-yellow-50 focus:outline-none text-blue-900"
                />
                <span className="font-bold">dB</span>
              </div>
              <div className="col-span-6 flex items-center gap-1">
                <span className="font-bold underline underline-offset-2">
                  Ganancia de exploración:
                </span>
                <input
                  type="text"
                  value={data.gananciaExploracion}
                  onChange={(e) => onChange({ gananciaExploracion: e.target.value })}
                  title="Ganancia de exploración = Ganancia referencia + Corrección transferencia + Ganancia barrido"
                  className="w-12 text-center font-extrabold focus:bg-yellow-50 focus:outline-none text-blue-900"
                />
                <span className="font-bold">dB</span>
              </div>
            </div>

            {/* Line 3: Ganancia adicional de barrido & Rango aplicado */}
            <div className="grid grid-cols-12 items-center">
              <div className="col-span-6 flex items-center gap-1">
                <span className="font-bold underline underline-offset-2">
                  Ganancia adicional de barrido:
                </span>
                <input
                  type="text"
                  value={data.gananciaBarrido}
                  onChange={(e) => {
                    const newBarr = e.target.value;
                    const autoExpl = calculateGananciaExploracion(
                      data.gananciaReferencia,
                      data.correccionTransferencia,
                      newBarr
                    );
                    onChange({ gananciaBarrido: newBarr, gananciaExploracion: autoExpl });
                  }}
                  className="w-10 text-center font-bold focus:bg-yellow-50 focus:outline-none text-blue-900"
                />
                <span className="font-bold">dB</span>
              </div>
              <div className="col-span-6 flex items-center gap-1 min-w-0">
                <span className="font-bold underline underline-offset-2 whitespace-nowrap">
                  Rango aplicado (mm):
                </span>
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
                  className={`flex-1 min-w-0 text-left font-bold px-1 focus:bg-yellow-50 focus:outline-none text-blue-900 ${
                    (data.rangoAplicado || '').length > 24
                      ? 'text-[9.5px]'
                      : (data.rangoAplicado || '').length > 15
                      ? 'text-[10px]'
                      : 'text-[11px]'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ================= SOLDADOR, OPERADOR & IDENTIFICACIÓN PIEZA ================= */}
        <div className="px-3 py-1.5 space-y-1 text-[11px]">
          <div className="flex items-center relative">
            <span className="font-bold underline underline-offset-2 mr-2">Soldador (cuño):</span>
            {isPrintMode ? (
              <span className="flex-1 font-bold text-blue-900 px-1">{data.soldadorCuno}</span>
            ) : manualSoldador ? (
              <div className="flex-1 flex items-center gap-1">
                <input
                  type="text"
                  value={data.soldadorCuno}
                  onChange={(e) => {
                    const val = e.target.value;
                    onChange({
                      soldadorCuno: val,
                      soldadoresInvolucrados: val.trim() ? [val.trim()] : [],
                    });
                  }}
                  placeholder="Nombre (Cuño)"
                  className="flex-1 font-bold text-blue-900 px-1 focus:bg-yellow-50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setManualSoldador(false)}
                  className="no-print text-[9.5px] font-semibold text-blue-700 hover:underline px-1"
                >
                  Lista
                </button>
              </div>
            ) : (
              <div className="flex-1 flex items-center gap-1 min-w-0">
                <select
                  value={
                    involvedWelders.length > 1
                      ? '__MULTI__'
                      : data.soldadorCuno
                  }
                  onChange={(e) => {
                    if (e.target.value === '__OTRO__') {
                      setManualSoldador(true);
                      return;
                    }
                    if (e.target.value === '__MULTI__') {
                      setMultiSoldadorOpen(true);
                      return;
                    }
                    const next = e.target.value ? [e.target.value] : [];
                    onChange({
                      soldadorCuno: e.target.value,
                      soldadoresInvolucrados: next,
                    });
                  }}
                  className="flex-1 min-w-0 font-bold text-blue-900 px-1 bg-transparent focus:bg-yellow-50 focus:outline-none cursor-pointer print:appearance-none"
                >
                  <option value=""></option>
                  {involvedWelders.length > 1 && (
                    <option value="__MULTI__">{data.soldadorCuno}</option>
                  )}
                  {data.soldadorCuno &&
                    involvedWelders.length <= 1 &&
                    !allSoldadorOptions.some((s) => s.label === data.soldadorCuno) && (
                      <option value={data.soldadorCuno}>{data.soldadorCuno}</option>
                    )}
                  {allSoldadorOptions.map((s) => (
                    <option key={s.label} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                  <option value="__OTRO__">+ Otro (ingresar manual)...</option>
                </select>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => setMultiSoldadorOpen((v) => !v)}
                    className="no-print text-[9.5px] font-semibold text-blue-700 hover:underline px-1.5 py-0.5 rounded border border-blue-200 bg-blue-50 whitespace-nowrap shrink-0"
                    title="Tildar 1 o más soldadores involucrados"
                  >
                    {involvedWelders.length > 1
                      ? `Varios (${involvedWelders.length})`
                      : '+ Varios'}
                  </button>
                )}
              </div>
            )}

            {!isPrintMode && !isLocked && multiSoldadorOpen && (
              <div className="no-print absolute left-0 top-full mt-1 z-30 w-80 bg-white border border-slate-300 rounded-xl shadow-xl p-2.5 space-y-2 text-[11px]">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                  <span className="font-bold text-slate-800">
                    Tildar soldadores ({involvedWelders.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setMultiSoldadorOpen(false)}
                    className="text-blue-700 font-bold hover:underline"
                  >
                    Listo
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {allSoldadorOptions.map((s) => {
                    const checked = involvedWelders.includes(s.label);
                    return (
                      <label
                        key={s.label}
                        className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? involvedWelders.filter((w) => w !== s.label)
                              : [...involvedWelders, s.label];
                            onChange({
                              soldadoresInvolucrados: next,
                              soldadorCuno: formatSoldadoresLabel(next),
                            });
                          }}
                        />
                        <span className="font-medium text-slate-800">{s.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center">
            <span className="font-bold underline underline-offset-2 mr-2">
              Operador máquina soldadora automática de arco sumergido:
            </span>
            <input
              type="text"
              value={data.operadorMSRSA}
              onChange={(e) => onChange({ operadorMSRSA: e.target.value })}
              className="flex-1 text-black px-1 focus:bg-yellow-50 focus:outline-none"
            />
          </div>
          <div className="pt-1.5 pb-1 flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1">
              <span className="font-bold underline underline-offset-2">Ensayo Nº</span>
              <input
                type="text"
                value={data.ensayoNumero}
                onChange={(e) => onChange({ ensayoNumero: e.target.value })}
                className="w-12 text-center font-extrabold text-blue-900 focus:bg-yellow-50 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold underline underline-offset-2">Identificación pieza:</span>
              <input
                type="text"
                value={data.identificacionPieza}
                onChange={(e) => onChange({ identificacionPieza: e.target.value })}
                className="w-28 font-bold text-black px-1 focus:bg-yellow-50 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold underline underline-offset-2">Descripción pieza:</span>
              <input
                type="text"
                value={data.descripcionPieza}
                onChange={(e) => onChange({ descripcionPieza: e.target.value })}
                className="w-40 font-normal text-black px-1 focus:bg-yellow-50 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* ================= LUGAR DE ENSAYO / CORDONES / ESPESORES ================= */}
        <div className="mx-3 mt-1 border-[1.4px] border-black grid grid-cols-12 text-[11px]">
          <div className="col-span-3 border-r border-black bg-[#d9d9d9] p-2 flex items-center justify-center text-center font-bold text-xs">
            LUGAR DE ENSAYO
          </div>
          {data.empalmeATope ? (
            <div className="col-span-6 border-r border-black grid grid-cols-2">
              <div className="border-r border-black flex flex-col">
                <div className="bg-[#d9d9d9] border-b border-black p-1 text-center font-bold text-[10px] leading-[13px] whitespace-nowrap">
                  Cordones de soldadura con PC
                </div>
                <div
                  onClick={() => {
                    if (isLocked) return;
                    onChange({ cordonesSoldaduraPC: !data.cordonesSoldaduraPC });
                  }}
                  className={`flex-1 p-1 flex items-center justify-center font-bold text-xs select-none min-h-[22px] ${
                    isLocked ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  {data.cordonesSoldaduraPC ? 'X' : ''}
                </div>
              </div>
              <div className="flex flex-col">
                <div className="bg-[#d9d9d9] border-b border-black p-1 text-center font-bold text-[10px] leading-[13px] whitespace-nowrap">
                  Empalme a tope
                </div>
                <div
                  onClick={() => {
                    if (isLocked) return;
                    onChange({ empalmeATope: !data.empalmeATope });
                  }}
                  className={`flex-1 p-1 flex items-center justify-center font-bold text-xs select-none min-h-[22px] ${
                    isLocked ? 'cursor-default' : 'cursor-pointer'
                  }`}
                >
                  {data.empalmeATope ? 'X' : ''}
                </div>
              </div>
            </div>
          ) : (
            <div className="col-span-6 border-r border-black flex flex-col">
              <div className="bg-[#d9d9d9] border-b border-black p-1 text-center font-bold text-[10px] leading-[13px] whitespace-nowrap">
                Cordones de soldadura con PC
              </div>
              <div
                onClick={() => {
                  if (isLocked) return;
                  onChange({ cordonesSoldaduraPC: !data.cordonesSoldaduraPC });
                }}
                className={`flex-1 p-1 flex items-center justify-center font-bold text-xs select-none min-h-[22px] ${
                  isLocked ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                {data.cordonesSoldaduraPC ? 'X' : ''}
              </div>
            </div>
          )}
          <div className="col-span-3 flex flex-col">
            <div className="bg-[#d9d9d9] border-b border-black p-1 text-center font-bold text-[10px] leading-[13px] tracking-tight whitespace-nowrap">
              Espesores evaluados (mm)
            </div>
            <div className="flex-1 p-0.5 flex items-center justify-center">
              <input
                type="text"
                inputMode="decimal"
                list="cinter-espesores-datalist"
                value={data.espesoresEvaluados}
                onChange={(e) => onChange({ espesoresEvaluados: e.target.value })}
                className={`w-full text-center font-bold bg-transparent focus:bg-yellow-50 focus:outline-none ${
                  (data.espesoresEvaluados || '').length > 14
                    ? 'text-[9px]'
                    : (data.espesoresEvaluados || '').length > 8
                    ? 'text-[10px]'
                    : 'text-[11px]'
                }`}
              />
              <datalist id="cinter-espesores-datalist">
                {ESPESOR_RANGO_OPTIONS.map((opt) => (
                  <option key={opt.thickness} value={opt.thickness}>
                    {opt.thickness} mm ({opt.inches})
                  </option>
                ))}
              </datalist>
            </div>
          </div>
        </div>

        {/* ================= TABLAS DE REGISTRO & REPARACIONES ================= */}
        <div className="mx-3 mt-1.5 grid grid-cols-12 gap-1.5 flex-1">
          {/* Left Table: TABLA REGISTRO ENSAYO */}
          <div className="col-span-6 border-[1.4px] border-black flex flex-col relative">
            <div className="border-b border-black py-1 text-center font-bold text-[11px] bg-[#d9d9d9]">
              TABLA REGISTRO ENSAYO
            </div>

            {/* Sub-header columns */}
            <div className="grid grid-cols-12 border-b border-black text-[9px] font-bold text-center leading-tight">
              <div className="col-span-2 border-r border-black p-1 flex items-center justify-center">
                Lugar ensayo
              </div>
              <div className="col-span-2 border-r border-black p-1 flex items-center justify-center">
                Nº Fallas
              </div>
              <div className="col-span-3 border-r border-black p-1 flex items-center justify-center">
                Profundidad (mm)
              </div>
              <div className="col-span-3 border-r border-black p-1 flex items-center justify-center">
                Longitud aprox. (mm)
              </div>
              <div className="col-span-2 p-1 flex flex-col items-center justify-center">
                <span>Grado Fallas</span>
                <span className="text-[8.5px] font-bold">A B C</span>
              </div>
            </div>

            {/* Table Rows */}
            <div className="flex flex-col flex-1 relative">
              {data.tablaRegistro.map((row, idx) => (
                <div
                  key={row.id}
                  className={`grid grid-cols-12 border-b border-black/80 text-[9.5px] flex-1 min-h-[20px] ${
                    idx === data.tablaRegistro.length - 1 ? 'border-b-0' : ''
                  }`}
                >
                  <div className="col-span-2 border-r border-black px-0.5 flex items-center">
                    <input
                      type="text"
                      value={row.lugarEnsayo}
                      onChange={(e) => handleTablaRegistroChange(idx, 'lugarEnsayo', e.target.value)}
                      className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 border-r border-black px-0.5 flex items-center">
                    <input
                      type="text"
                      value={row.numFallas}
                      onChange={(e) => handleTablaRegistroChange(idx, 'numFallas', e.target.value)}
                      className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-3 border-r border-black px-0.5 flex items-center">
                    <input
                      type="text"
                      value={row.profundidad}
                      onChange={(e) => handleTablaRegistroChange(idx, 'profundidad', e.target.value)}
                      className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-3 border-r border-black px-0.5 flex items-center">
                    <input
                      type="text"
                      value={row.longitudAprox}
                      onChange={(e) => handleTablaRegistroChange(idx, 'longitudAprox', e.target.value)}
                      className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2 px-0.5 flex items-center">
                    <input
                      type="text"
                      value={row.gradoFallas}
                      onChange={(e) => handleTablaRegistroChange(idx, 'gradoFallas', e.target.value)}
                      className="w-full text-center uppercase focus:bg-yellow-50 focus:outline-none font-bold"
                    />
                  </div>
                </div>
              ))}

              {/* Blue Circular OK Stamp overlay across table */}
              {data.showOkStampTabla1 && (
                <div
                  onClick={() => {
                    if (isLocked) return;
                    onChange({ showOkStampTabla1: false });
                  }}
                  className={`absolute left-1/2 -translate-x-1/2 top-32 z-20 ${
                    isLocked ? 'cursor-default' : 'cursor-pointer'
                  }`}
                  title={isLocked ? undefined : 'Clic para ocultar sello OK'}
                >
                  <CircularOkStamp size="lg" />
                </div>
              )}
            </div>
          </div>

          {/* Right Table: TABLA REVISION DE REPARACIONES + OBSERVACIONES */}
          <div className="col-span-6 border-[1.4px] border-black flex flex-col">
            <div className="border-b border-black py-1 text-center font-bold text-[11px] bg-[#d9d9d9]">
              TABLA REVISION DE REPARACIONES
            </div>

            {/* Header Columns for Right side */}
            <div className="grid grid-cols-12 border-b border-black text-[9px] font-bold text-center leading-tight">
              <div className="col-span-2 border-r border-black p-1 flex items-center justify-center">
                Nº Fallas
              </div>
              <div className="col-span-2 border-r border-black p-1 flex items-center justify-center">
                Profundidad (mm)
              </div>
              <div className="col-span-2 border-r border-black p-1 flex items-center justify-center">
                Longitud aprox. (mm)
              </div>
              <div className="col-span-2 border-r border-black p-1 flex flex-col items-center justify-center">
                <span>Grado Fallas</span>
                <span className="text-[8.5px] font-bold">A B C</span>
              </div>
              <div className="col-span-4 p-1 flex items-center justify-center text-[9.5px]">
                OBSERVACIONES
              </div>
            </div>

            {/* Body of Right Side */}
            <div className="grid grid-cols-12 flex-1">
              {/* The 4 Repair Columns */}
              <div className="col-span-8 border-r border-black flex flex-col">
                {data.tablaReparaciones.map((row, idx) => {
                  const isReparacionConfirmada = Boolean(
                    data.tablaRegistro[idx]?.reparacionConfirmada
                  );
                  return (
                    <div
                      key={row.id}
                      className={`relative grid grid-cols-8 border-b border-black/80 text-[9.5px] flex-1 min-h-[20px] ${
                        idx === data.tablaReparaciones.length - 1 ? 'border-b-0' : ''
                      }`}
                    >
                      <div className="col-span-2 border-r border-black px-0.5 flex items-center">
                        <input
                          type="text"
                          value={row.numFallas}
                          onChange={(e) => handleTablaReparacionChange(idx, 'numFallas', e.target.value)}
                          className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                        />
                      </div>
                      <div className="col-span-2 border-r border-black px-0.5 flex items-center">
                        <input
                          type="text"
                          value={row.profundidad}
                          onChange={(e) => handleTablaReparacionChange(idx, 'profundidad', e.target.value)}
                          className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                        />
                      </div>
                      <div className="col-span-2 border-r border-black px-0.5 flex items-center">
                        <input
                          type="text"
                          value={row.longitudAprox}
                          onChange={(e) => handleTablaReparacionChange(idx, 'longitudAprox', e.target.value)}
                          className="w-full text-center focus:bg-yellow-50 focus:outline-none"
                        />
                      </div>
                      <div className="col-span-2 px-0.5 flex items-center">
                        <input
                          type="text"
                          value={row.gradoFallas}
                          onChange={(e) => handleTablaReparacionChange(idx, 'gradoFallas', e.target.value)}
                          className="w-full text-center uppercase focus:bg-yellow-50 focus:outline-none font-bold"
                        />
                      </div>

                      {/* Flecha conectora desde Registro de Ensayo + Sello "Rep OK" sobre la tabla de reparaciones */}
                      {isReparacionConfirmada && (
                        <div
                          className="absolute inset-y-0 -left-3.5 right-1 flex items-center pointer-events-none z-20"
                          aria-label={`Reparación confirmada falla ${
                            data.tablaRegistro[idx]?.numFallas || idx + 1
                          }`}
                        >
                          <svg
                            width="64"
                            height="14"
                            viewBox="0 0 64 14"
                            className="shrink-0 overflow-visible"
                          >
                            <line
                              x1="0"
                              y1="7"
                              x2="54"
                              y2="7"
                              stroke="#047857"
                              strokeWidth="1.6"
                            />
                            <polygon points="53,3.5 62,7 53,10.5" fill="#047857" />
                          </svg>
                          <div className="ml-1 inline-flex items-center justify-center rounded-[2px] border-[1.5px] border-emerald-700 bg-emerald-50/95 text-emerald-800 font-extrabold font-sans text-[8.5px] leading-none px-1.5 py-[2px] tracking-wider -rotate-2 shadow-xs">
                            <span className="border border-dashed border-emerald-600 px-1 py-[1px]">
                              Rep OK
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* OBSERVACIONES Column */}
              <div className="col-span-4 p-2 text-[9px] leading-snug space-y-2.5 flex flex-col justify-between font-sans">
                <div className="space-y-3 text-black">
                  <p>
                    <span className="underline underline-offset-2">Profundidad:</span> está referida desde la superficie de contacto del palpador.
                  </p>
                  <p>
                    <span className="underline underline-offset-2">Lugar ensayo:</span>
                    <br />
                    ver croquis adjunto
                  </p>
                  <p>
                    <span className="underline underline-offset-2">NA:</span> no aplicable
                  </p>
                  <p>
                    <span className="underline underline-offset-2">PC:</span> penetración completa
                  </p>
                  <p>
                    <span className="underline underline-offset-2">OK:</span> soldadura aprobada
                  </p>

                  <textarea
                    value={data.observacionesTextoAdicional}
                    onChange={(e) => onChange({ observacionesTextoAdicional: e.target.value })}
                    placeholder="Notas..."
                    rows={2}
                    className="w-full border border-slate-200 print:border-none rounded p-0.5 text-[9px] focus:outline-none print:placeholder:text-transparent"
                  />
                </div>

                {/* Indicaciones no relevantes */}
                <div className="pt-1">
                  <div className="font-bold text-[9px] mb-1.5">
                    Indicaciones no relevantes:
                  </div>
                  <div className="flex items-center gap-3 text-[10px]">
                    <label className={`flex items-center gap-1 ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}>
                      <span>Si</span>
                      <span
                        onClick={() => {
                          if (isLocked) return;
                          onChange({
                            indicacionesNoRelevantes:
                              data.indicacionesNoRelevantes === 'SI' ? '' : 'SI',
                          });
                        }}
                        className="w-4 h-3.5 border border-black flex items-center justify-center font-bold text-[10px] bg-white select-none"
                      >
                        {data.indicacionesNoRelevantes === 'SI' ? 'X' : ''}
                      </span>
                    </label>
                    <label className={`flex items-center gap-1 ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}>
                      <span>No</span>
                      <span
                        onClick={() => {
                          if (isLocked) return;
                          onChange({
                            indicacionesNoRelevantes:
                              data.indicacionesNoRelevantes === 'NO' ? '' : 'NO',
                          });
                        }}
                        className="w-4 h-3.5 border border-black flex items-center justify-center font-bold text-[10px] bg-white select-none"
                      >
                        {data.indicacionesNoRelevantes === 'NO' ? 'X' : ''}
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================= FOOTER / EVALUACIÓN & FIRMA ================= */}
        <div className="px-3 py-3 grid grid-cols-12 text-[11px] min-h-[75px] items-start">
          {/* Section 1: Ensayo Resultado */}
          <div className="col-span-3 flex flex-col">
            <span className="font-bold underline underline-offset-2 text-[11.5px]">Ensayo:</span>
            <select
              value={data.resultadoEnsayo}
              onChange={(e) => onChange({ resultadoEnsayo: e.target.value as any })}
              className="mt-1 w-full text-sm font-extrabold uppercase tracking-wide text-blue-900 border-none bg-transparent focus:outline-none cursor-pointer print:appearance-none"
            >
              <option value="">-- Sin dictamen --</option>
              <option value="APROBADO">APROBADO</option>
              <option value="RECHAZADO">RECHAZADO</option>
              <option value="CONDICIONAL">CONDICIONAL</option>
            </select>
          </div>

          {/* Section 2: Fechas */}
          <div className="col-span-5 flex flex-col space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="font-bold underline underline-offset-2 text-[11.5px]">
                Fecha evaluación:
              </span>
              <input
                type="text"
                value={data.fechaEvaluacion}
                onChange={(e) => onChange({ fechaEvaluacion: e.target.value })}
                className="w-20 text-left font-bold text-blue-900 focus:bg-yellow-50 focus:outline-none text-[11px]"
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
                className="no-print px-1.5 py-0.5 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[9px]"
                title="Completar con la fecha de hoy"
              >
                HOY
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold underline underline-offset-2 text-[11.5px]">
                Fecha aprobación:
              </span>
              <input
                type="text"
                value={data.fechaAprobacion}
                onChange={(e) => onChange({ fechaAprobacion: e.target.value })}
                className="w-20 text-left font-bold text-blue-900 focus:bg-yellow-50 focus:outline-none text-[11px]"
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
                className="no-print px-1.5 py-0.5 rounded border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[9px]"
                title="Completar con la fecha de hoy"
              >
                HOY
              </button>
            </div>
          </div>

          {/* Section 3: Responsable Stamp & Signature */}
          <div className="col-span-4 flex flex-col">
            <div className="flex items-center justify-between">
              <span className="font-bold underline underline-offset-2 text-[11.5px]">
                Responsable:
              </span>
              <button
                type="button"
                onClick={() => onChange({ showResponsableStamp: !data.showResponsableStamp })}
                className="no-print text-[9px] text-blue-600 hover:underline"
              >
                {data.showResponsableStamp ? 'Ocultar sello' : 'Mostrar sello'}
              </button>
            </div>
            {data.showResponsableStamp && (
              <div className="flex justify-center -mt-2">
                <InspectorStamp
                  nombre={data.responsableNombre}
                  nivel={data.responsableNivel}
                  certificacion={data.responsableCertificacion}
                  signatureImage={data.responsableFirma}
                  onEditSignature={isLocked ? undefined : onEditSignature}
                />
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
    </fieldset>
  );
};
