import React from 'react';
import { ReportData } from '../types';
import { CinterLogo } from './CinterLogo';
import { CroquisCanvas } from './CroquisCanvas';

interface ReportPageProps {
  data: ReportData;
  onChange: (updated: Partial<ReportData>) => void;
  onEditSignature?: () => void;
  isPrintMode?: boolean;
  isLocked?: boolean;
}

export const ReportPage2: React.FC<ReportPageProps> = ({
  data,
  onChange,
  isPrintMode = false,
  isLocked = false,
}) => {
  return (
    <fieldset
      disabled={Boolean(isLocked && !isPrintMode)}
      className="border-0 p-0 m-0 min-w-0"
    >
      <div className="sheet-page bg-white text-black p-6 font-sans text-xs mx-auto shadow-lg print:shadow-none print:p-0 border border-slate-300 print:border-none relative flex flex-col justify-between">
      <div className="border-[1.8px] border-black flex flex-col flex-1">
        {/* ================= HEADER SECTION (Identical to Page 1 with "Página 2 de 2") ================= */}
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
                <span>Página 2 de 2</span>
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

        {/* ================= SUB-HEADER + PALPADOR NORMAL TOP-RIGHT BOX ================= */}
        <div className="px-3 pt-2 grid grid-cols-12 gap-2 items-start">
          {/* Left: Croquis Title, Identificación, Descripción */}
          <div className="col-span-8 space-y-3 pt-1">
            <div className="underline underline-offset-2 font-normal text-[11.5px] text-black">
              Croquis de pieza ensayada, indicar lugar de fallas si éstas existieran.
            </div>

            <div className="flex items-center gap-4 text-[11.5px]">
              <div className="flex items-center gap-1.5">
                <span className="underline underline-offset-2">Identificación:</span>
                <input
                  type="text"
                  value={data.identificacionPieza}
                  onChange={(e) => onChange({ identificacionPieza: e.target.value })}
                  className="w-28 font-normal text-black px-1 focus:bg-yellow-50 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1">
                <span>(UT Nº</span>
                <input
                  type="text"
                  value={data.ensayoNumero}
                  onChange={(e) => onChange({ ensayoNumero: e.target.value })}
                  className="w-10 text-center font-bold text-blue-900 focus:bg-yellow-50 focus:outline-none"
                />
                <span>)</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11.5px]">
              <span className="underline underline-offset-2">Descripción:</span>
              <input
                type="text"
                value={data.descripcionPieza}
                onChange={(e) => onChange({ descripcionPieza: e.target.value })}
                className="w-56 font-normal text-black px-1 focus:bg-yellow-50 focus:outline-none"
              />
            </div>
          </div>

          {/* Right: Palpador Normal Box (Top Right Corner matching PC_C41000) */}
          <div className="col-span-4 border border-black bg-white p-2 flex flex-col items-center">
            <div className="text-[8.5px] font-normal text-black mb-0.5">
              Palpador normal
            </div>

            <svg viewBox="0 0 220 75" className="w-44 h-[54px]">
              <g stroke="#000000" strokeWidth="1.2" fill="none">
                {/* Probe */}
                <rect x="94" y="6" width="32" height="22" fill="#ffffff" stroke="#000" strokeWidth="1.2" />
                <rect x="104" y="1" width="12" height="5" fill="#ffffff" stroke="#000" strokeWidth="1.2" />

                {/* Material Base Plate */}
                <path d="M 20 38 L 200 38 M 20 60 L 200 60" stroke="#000" strokeWidth="1.3" />
                <path d="M 20 38 L 12 49 L 20 60" stroke="#000" strokeWidth="1.3" />
                <path d="M 200 38 L 208 49 L 200 60" stroke="#000" strokeWidth="1.3" />

                <text
                  x="110"
                  y="52"
                  textAnchor="middle"
                  fontSize="8.5"
                  fontFamily="sans-serif"
                  fill="#000000"
                  stroke="none"
                >
                  Zona material base a escanear
                </text>
              </g>
            </svg>

            <div className="text-[9px] font-normal text-black text-center mt-0.5">
              Evaluación
            </div>
            <div className="flex items-center justify-center gap-4 mt-1 text-[9px]">
              <label className={`flex items-center gap-1.5 ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}>
                <span>Aceptable</span>
                <span
                  onClick={() => {
                    if (isLocked) return;
                    onChange({
                      palpadorNormalEvaluacion:
                        data.palpadorNormalEvaluacion === 'aceptable' ? '' : 'aceptable',
                    });
                  }}
                  className="w-3.5 h-3.5 border border-black flex items-center justify-center font-bold text-[9px] bg-white select-none"
                >
                  {data.palpadorNormalEvaluacion === 'aceptable' ? 'X' : ''}
                </span>
              </label>
              <label className={`flex items-center gap-1.5 ${isLocked ? 'cursor-default' : 'cursor-pointer'}`}>
                <span>No aceptable</span>
                <span
                  onClick={() => {
                    if (isLocked) return;
                    onChange({
                      palpadorNormalEvaluacion:
                        data.palpadorNormalEvaluacion === 'no_aceptable' ? '' : 'no_aceptable',
                    });
                  }}
                  className="w-3.5 h-3.5 border border-black flex items-center justify-center font-bold text-[9px] bg-white select-none"
                >
                  {data.palpadorNormalEvaluacion === 'no_aceptable' ? 'X' : ''}
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* ================= CROQUIS DIAGRAM & 4 RECTANGLES A, B, C, D ================= */}
        <div className="px-2 pt-1 pb-0.5 flex-1 flex flex-col justify-between">
          <CroquisCanvas
            data={data}
            onChange={onChange}
            isPrintMode={isPrintMode}
            isLocked={isLocked}
          />
        </div>

        {/* ================= FOOTER: ESPESOR ALA, ESPESOR PLACA & SUMATORIA LONGITUD ================= */}
        <div className="mx-3 mb-2.5 border-[1.4px] border-black px-4 py-2.5 flex flex-col justify-center space-y-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-14">
            <div className="flex items-center gap-1.5">
              <span>Espesor Ala (mm):</span>
              <input
                type="text"
                value={data.espesorAla}
                onChange={(e) => onChange({ espesorAla: e.target.value })}
                className="w-16 text-left font-bold text-black focus:bg-yellow-50 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span>Espesor Placa (mm):</span>
              <input
                type="text"
                value={data.espesorPlaca}
                onChange={(e) => onChange({ espesorPlaca: e.target.value })}
                className="w-16 text-left font-bold text-black focus:bg-yellow-50 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span>Sumatoria longitud soldadura evaluada (mm):</span>
            <input
              type="text"
              value={data.sumatoriaLongitudSoldadura}
              onChange={(e) => onChange({ sumatoriaLongitudSoldadura: e.target.value })}
              className="w-24 text-left font-bold text-black focus:bg-yellow-50 focus:outline-none"
            />
          </div>
        </div>
      </div>
      </div>
    </fieldset>
  );
};
