import React, { useRef, useState } from 'react';
import { DetailStatus, ReportData } from '../types';
import { CircularOkStamp, CircularRepararStamp, CircularRepOkStamp } from './InspectorStamp';
import { buildDetailZonePatch, getActiveDetailLetters, getDetailZoneData, readCroquisFileWithMetadata } from '../utils';
import { blankReport } from '../initialData';
import { Upload, RotateCcw, Trash2, Move, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface CroquisCanvasProps {
  data: ReportData;
  onChange: (updated: Partial<ReportData>) => void;
  isPrintMode?: boolean;
}

interface DetailBoxProps {
  label: string;
  espesor: string;
  status: DetailStatus;
  onEspesorChange: (val: string) => void;
  onStatusChange: (status: DetailStatus) => void;
  isPrintMode?: boolean;
}

const DetailBox: React.FC<DetailBoxProps> = ({
  label,
  espesor,
  status,
  onEspesorChange,
  onStatusChange,
  isPrintMode = false,
}) => {
  const toggleNA = () => onStatusChange(status === 'NA' ? 'VACIO' : 'NA');

  return (
    <div className="flex flex-col items-center">
      <div className="text-[10.5px] font-normal text-black mb-1 flex items-center gap-0.5">
        <span>{label} (e=</span>
        <input
          type="text"
          value={espesor}
          onChange={(e) => onEspesorChange(e.target.value)}
          className="w-9 text-center font-normal text-[10.5px] focus:bg-yellow-50 focus:outline-none"
        />
        <span>mm)</span>
      </div>

      <div
        onClick={!isPrintMode ? toggleNA : undefined}
        className={`w-[78px] h-[34px] border border-black flex items-center justify-center bg-white select-none relative transition-all ${
          !isPrintMode ? 'cursor-pointer hover:bg-slate-50' : ''
        } ${
          status === 'REPARAR'
            ? 'border-amber-600 bg-amber-50/20'
            : status === 'REP_OK'
            ? 'border-emerald-700 bg-emerald-50/20'
            : ''
        }`}
        title={`Clic para marcar o quitar N/A en detalle ${label}`}
      >
        {status === 'OK' && <CircularOkStamp size="sm" />}
        {status === 'REPARAR' && <CircularRepararStamp size="sm" />}
        {status === 'REP_OK' && <CircularRepOkStamp size="sm" />}
        {status === 'NA' && (
          <span className="text-[10px] font-bold text-slate-500 font-sans">N/A</span>
        )}
      </div>

      {/* Only N/A toggle button (no-print) */}
      {!isPrintMode && (
        <div className="no-print flex items-center justify-center mt-1">
          <button
            type="button"
            onClick={toggleNA}
            className={`text-[8.5px] px-2 py-0.5 rounded font-bold border ${
              status === 'NA'
                ? 'bg-slate-700 text-white border-slate-800'
                : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
            }`}
          >
            N/A
          </button>
        </div>
      )}
    </div>
  );
};

export const CroquisCanvas: React.FC<CroquisCanvasProps> = ({
  data,
  onChange,
  isPrintMode = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [selectedTool, setSelectedTool] = useState<string>('none');
  const [isDragging, setIsDragging] = useState(false);
  const activeLetters = getActiveDetailLetters(data);

  const transform = data.croquisTransform || { x: 0, y: 0, scale: 1 };

  const updateTransform = (partial: Partial<{ x: number; y: number; scale: number }>) => {
    const nextScale =
      partial.scale !== undefined
        ? Math.min(4, Math.max(0.3, Number(partial.scale.toFixed(2))))
        : transform.scale;
    onChange({
      croquisTransform: {
        x: partial.x !== undefined ? Math.round(partial.x) : transform.x,
        y: partial.y !== undefined ? Math.round(partial.y) : transform.y,
        scale: nextScale,
      },
    });
  };

  const getCssScale = () => {
    const el = canvasRef.current;
    if (!el || el.offsetWidth === 0) return 1;
    return el.getBoundingClientRect().width / el.offsetWidth;
  };

  const handleMovePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPrintMode || selectedTool !== 'none') return;
    // Only primary mouse button or touch
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = transform.x;
    const origY = transform.y;
    const cssScale = getCssScale();

    setIsDragging(true);

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startX) / cssScale;
      const dy = (moveEvt.clientY - startY) / cssScale;
      onChange({
        croquisTransform: {
          x: Math.round(origX + dx),
          y: Math.round(origY + dy),
          scale: transform.scale,
        },
      });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLElement>,
    dirX: 1 | -1 = 1,
    dirY: 1 | -1 = 1
  ) => {
    if (isPrintMode) return;
    e.stopPropagation();
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const origScale = transform.scale;
    const cssScale = getCssScale();

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const dx = ((moveEvt.clientX - startX) / cssScale) * dirX;
      const dy = ((moveEvt.clientY - startY) / cssScale) * dirY;
      const delta = (dx + dy) / 220;
      const nextScale = Math.min(4, Math.max(0.3, Number((origScale + delta).toFixed(2))));
      onChange({
        croquisTransform: {
          x: transform.x,
          y: transform.y,
          scale: nextScale,
        },
      });
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (selectedTool === 'none') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cssScale = getCssScale();
    const x = Math.round((e.clientX - rect.left) / cssScale);
    const y = Math.round((e.clientY - rect.top) / cssScale);

    const markerLabel = selectedTool.startsWith('marker:')
      ? selectedTool.slice(7)
      : 'Falla';

    const newAnnotation = {
      id: Date.now().toString(),
      type: 'badge' as const,
      x,
      y,
      label: markerLabel,
      color: selectedTool === 'falla' ? '#dc2626' : '#1e3a8a',
    };

    onChange({
      croquisAnnotations: [...data.croquisAnnotations, newAnnotation],
    });
    setSelectedTool('none');
  };

  const removeAnnotation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange({
      croquisAnnotations: data.croquisAnnotations.filter((a) => a.id !== id),
    });
  };

  return (
    <div className="flex flex-col w-full flex-1 justify-between">
      {/* Interactive Controls (Hidden during print) */}
      {!isPrintMode && (
        <div className="no-print bg-slate-50 border border-slate-300 rounded-md p-1.5 text-[11px] flex flex-col gap-1.5 mb-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">Croquis:</span>
              <select
                value={data.croquisPiezaTipo}
                onChange={(e) =>
                  onChange({
                    croquisPiezaTipo: e.target.value as any,
                    croquisTransform: { x: 0, y: 0, scale: 1 },
                    ...(e.target.value !== 'custom' ? { croquisCustomImage: null } : {}),
                  })
                }
                className="bg-white border border-slate-300 rounded px-2 py-0.5 text-[11px] focus:ring-1 focus:ring-blue-500 font-sans"
              >
                <option value="columna_laminada">Columna Laminada</option>
                <option value="columna_els">Columna ELS</option>
                <option value="viga_i">Viga Armada I / Doble T</option>
                <option value="chapa_tope">Unión de Chapa a Tope</option>
                <option value="custom">Subir Plano / Croquis Personalizado</option>
              </select>

              {data.croquisPiezaTipo === 'custom' && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 bg-white border border-slate-300 hover:bg-slate-100 px-2 py-0.5 rounded text-slate-700 font-medium"
                >
                  <Upload className="w-3 h-3 text-blue-600" />
                  Cargar PDF / imagen
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,application/pdf"
                className="hidden"
                onChange={handleImageUpload}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="font-semibold text-slate-700 mr-1">Marcar:</span>
              {activeLetters.map((letter) => {
                const toolId = `marker:${letter}`;
                return (
                  <button
                    key={toolId}
                    type="button"
                    onClick={() => setSelectedTool(selectedTool === toolId ? 'none' : toolId)}
                    className={`px-1.5 py-0.5 rounded border font-semibold ${
                      selectedTool === toolId
                        ? 'bg-blue-600 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    +{letter}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedTool(selectedTool === 'falla' ? 'none' : 'falla')}
                className={`px-1.5 py-0.5 rounded border font-semibold ${
                  selectedTool === 'falla'
                    ? 'bg-red-600 text-white border-red-700'
                    : 'bg-white text-red-700 border-red-300 hover:bg-red-50'
                }`}
              >
                +Falla
              </button>
              {data.croquisAnnotations.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange({ croquisAnnotations: [] })}
                  title="Limpiar anotaciones"
                  className="p-0.5 rounded text-slate-500 hover:text-red-600 ml-0.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Move & Resize Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 text-[10.5px]">
            <div className="flex items-center gap-1.5 text-slate-600">
              <Move className="w-3.5 h-3.5 text-blue-600" />
              <span>Arrastre el croquis para moverlo • Use las esquinas o el control para cambiar tamaño</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateTransform({ scale: transform.scale - 0.1 })}
                title="Reducir tamaño"
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <input
                type="range"
                min={30}
                max={350}
                step={5}
                value={Math.round(transform.scale * 100)}
                onChange={(e) => updateTransform({ scale: Number(e.target.value) / 100 })}
                className="w-24 accent-blue-600 cursor-pointer"
                title="Cambiar tamaño del croquis"
              />
              <button
                type="button"
                onClick={() => updateTransform({ scale: transform.scale + 0.1 })}
                title="Aumentar tamaño"
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
              <span className="font-mono font-bold text-slate-700 w-10 text-center">
                {Math.round(transform.scale * 100)}%
              </span>
              {(transform.x !== 0 || transform.y !== 0 || transform.scale !== 1) && (
                <button
                  type="button"
                  onClick={() => onChange({ croquisTransform: { x: 0, y: 0, scale: 1 } })}
                  className="px-1.5 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-600 font-semibold"
                  title="Centrar y restablecer tamaño"
                >
                  Restablecer
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Extended Croquis Canvas Area */}
      <div
        ref={canvasRef}
        onClick={handleCanvasClick}
        onPointerDown={handleMovePointerDown}
        className={`relative w-full ${
          activeLetters.length > 8
            ? 'h-[435px] print:h-[430px]'
            : activeLetters.length > 4
            ? 'h-[485px] print:h-[480px]'
            : 'h-[545px] print:h-[540px]'
        } bg-white select-none overflow-hidden flex items-center justify-center group ${
          selectedTool !== 'none'
            ? 'cursor-crosshair ring-2 ring-blue-400'
            : !isPrintMode
            ? isDragging
              ? 'cursor-grabbing ring-1 ring-blue-300'
              : 'cursor-grab hover:ring-1 hover:ring-slate-300'
            : ''
        }`}
      >
        {/* Movable & Resizable Croquis Content Wrapper */}
        <div
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: 'center center',
          }}
          className="relative w-full h-full flex items-center justify-center"
        >
          {data.croquisPiezaTipo === 'custom' && data.croquisCustomImage ? (
            <img
              src={data.croquisCustomImage}
              alt="Croquis personalizado"
              draggable={false}
              className="max-w-full max-h-full w-auto h-auto object-contain pointer-events-none select-none"
            />
        ) : data.croquisPiezaTipo === 'columna_laminada' ? (
          /* Columna Laminada CAD Schematic - Faithful Replica of PC_C41000 Page 2 */
          <svg viewBox="0 0 740 440" className="w-full h-full">
            {/* ===== TOP VIEW (Vista en Planta) ===== */}
            <g transform="translate(0, 10)">
              {/* Left end bracket */}
              <rect x="30" y="34" width="12" height="14" stroke="#000" strokeWidth="1.2" fill="none" />
              <line x1="25" y1="41" x2="42" y2="41" stroke="#000" strokeWidth="1" />

              {/* Main Horizontal Beam Web/Flanges */}
              <rect x="42" y="29" width="635" height="24" stroke="#000" strokeWidth="1.3" fill="none" />
              <line x1="42" y1="32" x2="677" y2="32" stroke="#000" strokeWidth="0.9" />
              <line x1="42" y1="50" x2="677" y2="50" stroke="#000" strokeWidth="0.9" />
              {/* Center axis dashed red/gray */}
              <line x1="22" y1="41" x2="690" y2="41" stroke="#991b1b" strokeWidth="0.9" strokeDasharray="6 3 2 3" />

              {/* Stiffener plates / openings along top view */}
              {[135, 255, 342, 425, 495, 622].map((xPos, i) => (
                <g key={i}>
                  <rect x={xPos} y="25" width="28" height="32" stroke="#000" strokeWidth="1.1" fill="none" />
                  <rect x={xPos + 3} y="29" width="22" height="24" stroke="#b91c1c" strokeWidth="1" strokeDasharray="3 2" fill="none" />
                </g>
              ))}

              {/* Vertical projecting column arm in top view */}
              <rect x="425" y="57" width="28" height="72" stroke="#000" strokeWidth="1.2" fill="none" />
              <line x1="439" y1="25" x2="439" y2="140" stroke="#b91c1c" strokeWidth="0.9" strokeDasharray="5 2 2 2" />

              {/* Diagonal splice/break lines */}
              {[95, 200, 315, 385, 550, 588].map((xPos, i) => (
                <g key={i}>
                  <line x1={xPos} y1="20" x2={xPos} y2="62" stroke="#000" strokeWidth="1" />
                  <path d={`M ${xPos - 4} 45 L ${xPos + 4} 37`} stroke="#000" strokeWidth="1.2" />
                </g>
              ))}
              {/* Right end plate */}
              <line x1="677" y1="22" x2="677" y2="60" stroke="#000" strokeWidth="1.8" />
            </g>

            {/* ===== ELEVATION VIEW (Vista Lateral con Detalles A, B, C, D) ===== */}
            <g transform="translate(0, 145)">
              {/* Left end bracket */}
              <rect x="30" y="34" width="12" height="14" stroke="#000" strokeWidth="1.2" fill="none" />

              {/* Main Beam Elevation */}
              <rect x="42" y="29" width="635" height="24" stroke="#000" strokeWidth="1.3" fill="none" />
              <line x1="42" y1="32" x2="677" y2="32" stroke="#000" strokeWidth="0.8" />
              <line x1="42" y1="50" x2="677" y2="50" stroke="#000" strokeWidth="0.8" />
              {/* Center axis */}
              <line x1="22" y1="41" x2="690" y2="41" stroke="#b91c1c" strokeWidth="0.9" strokeDasharray="6 3 2 3" />

              {/* Top cleats */}
              {[255, 342, 425, 558, 622].map((xPos, i) => (
                <rect key={i} x={xPos} y="8" width="28" height="21" stroke="#000" strokeWidth="1.2" fill="none" />
              ))}

              {/* Yellow/Red CAD weld highlight dots/markers matching drawing */}
              {[148, 268, 355, 439, 572, 636].map((xPos, i) => (
                <g key={i}>
                  <line x1={xPos - 10} y1="35" x2={xPos + 10} y2="35" stroke="#eab308" strokeWidth="2.2" strokeDasharray="2 2" />
                  <line x1={xPos - 10} y1="47" x2={xPos + 10} y2="47" stroke="#eab308" strokeWidth="2.2" strokeDasharray="2 2" />
                  <line x1={xPos - 4} y1="29" x2={xPos - 4} y2="53" stroke="#dc2626" strokeWidth="1.2" strokeDasharray="2 2" />
                  <line x1={xPos + 4} y1="29" x2={xPos + 4} y2="53" stroke="#dc2626" strokeWidth="1.2" strokeDasharray="2 2" />
                </g>
              ))}

              {/* Left bottom leg (Details A & B) */}
              <rect x="135" y="53" width="28" height="65" stroke="#000" strokeWidth="1.3" fill="none" />
              <line x1="149" y1="22" x2="149" y2="122" stroke="#000" strokeWidth="0.8" strokeDasharray="4 2" />

              {/* Callout A */}
              <line x1="135" y1="53" x2="108" y2="75" stroke="#000" strokeWidth="1.2" />
              <polygon points="135,53 128,55 131,60" fill="#000" />
              <text x="95" y="83" fontSize="14" fontWeight="normal" fill="#000" fontFamily="sans-serif">
                A
              </text>

              {/* Callout B */}
              <line x1="163" y1="53" x2="188" y2="75" stroke="#000" strokeWidth="1.2" />
              <polygon points="163,53 167,60 170,55" fill="#000" />
              <text x="192" y="83" fontSize="14" fontWeight="normal" fill="#000" fontFamily="sans-serif">
                B
              </text>

              {/* Right bottom leg (Details C & D) */}
              <rect x="572" y="53" width="28" height="65" stroke="#000" strokeWidth="1.3" fill="none" />
              <line x1="586" y1="22" x2="586" y2="122" stroke="#000" strokeWidth="0.8" strokeDasharray="4 2" />

              {/* Callout C */}
              <line x1="572" y1="53" x2="545" y2="75" stroke="#000" strokeWidth="1.2" />
              <polygon points="572,53 565,55 568,60" fill="#000" />
              <text x="532" y="83" fontSize="14" fontWeight="normal" fill="#000" fontFamily="sans-serif">
                C
              </text>

              {/* Callout D */}
              <line x1="600" y1="53" x2="625" y2="75" stroke="#000" strokeWidth="1.2" />
              <polygon points="600,53 604,60 607,55" fill="#000" />
              <text x="629" y="83" fontSize="14" fontWeight="normal" fill="#000" fontFamily="sans-serif">
                D
              </text>

              {/* Diagonal splice markers */}
              {[95, 200, 315, 385, 495].map((xPos, i) => (
                <g key={i}>
                  <line x1={xPos} y1="20" x2={xPos} y2="62" stroke="#000" strokeWidth="1" />
                  <path d={`M ${xPos - 4} 45 L ${xPos + 4} 37`} stroke="#000" strokeWidth="1.2" />
                </g>
              ))}
              {/* Right end plate */}
              <line x1="677" y1="22" x2="677" y2="60" stroke="#000" strokeWidth="1.8" />
            </g>

            {/* ===== BOTTOM ENLARGED SPLICE DETAIL ===== */}
            <g transform="translate(275, 340)">
              <rect x="0" y="10" width="165" height="45" stroke="#64748b" strokeWidth="1" fill="none" />
              <line x1="-15" y1="32.5" x2="175" y2="32.5" stroke="#991b1b" strokeWidth="0.9" strokeDasharray="5 3 2 3" />
              {/* Splice plate / stiffener detail */}
              <rect x="122" y="10" width="8" height="45" stroke="#000" strokeWidth="1.1" fill="none" />
              <rect x="130" y="16" width="18" height="33" stroke="#000" strokeWidth="1" fill="none" />
              <path d="M 118 10 Q 145 32.5 118 55" stroke="#000" strokeWidth="1" fill="none" strokeDasharray="3 2" />
              <line x1="158" y1="10" x2="158" y2="55" stroke="#b91c1c" strokeWidth="0.9" strokeDasharray="3 2" />
            </g>
          </svg>
        ) : data.croquisPiezaTipo === 'viga_i' ? (
          /* Viga I Schematic */
          <svg viewBox="0 0 700 360" className="w-full h-full p-4">
            <g stroke="#0f172a" strokeWidth="2" fill="none">
              <rect x="80" y="70" width="540" height="18" fill="#f8fafc" />
              <rect x="80" y="270" width="540" height="18" fill="#f8fafc" />
              <rect x="80" y="88" width="540" height="182" fill="#ffffff" />
              <line x1="350" y1="60" x2="350" y2="298" stroke="#1e3a8a" strokeWidth="3" strokeDasharray="4 2" />
              <line x1="200" y1="88" x2="200" y2="270" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="500" y1="88" x2="500" y2="270" stroke="#0f172a" strokeWidth="2.5" />
            </g>
          </svg>
        ) : data.croquisPiezaTipo === 'chapa_tope' ? (
          /* Chapa a Tope Schematic */
          <svg viewBox="0 0 700 360" className="w-full h-full p-4">
            <g stroke="#0f172a" strokeWidth="2" fill="none">
              <rect x="100" y="140" width="240" height="80" fill="#f8fafc" />
              <rect x="360" y="140" width="240" height="80" fill="#f8fafc" />
              <path d="M 340 140 L 350 220 L 360 140 Z" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
              <text x="350" y="115" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#0f172a">
                Bisel a tope con PC
              </text>
            </g>
          </svg>
        ) : (
          /* Columna ELS Vector */
          <svg viewBox="0 0 740 380" className="w-full h-full">
            <g stroke="#000000" strokeWidth="1.8" fill="none">
              <polygon points="560,145 670,145 675,365 555,365" fill="none" stroke="#000000" strokeWidth="1.8" />
              <line x1="560" y1="145" x2="560" y2="365" stroke="#000000" strokeWidth="2" />
              <line x1="670" y1="145" x2="670" y2="365" stroke="#000000" strokeWidth="2" />
              <line x1="80" y1="155" x2="560" y2="155" stroke="#000000" strokeWidth="2.2" />
              <path d="M 80 170 L 80 205 L 120 215 L 165 230 L 250 250 L 560 250" stroke="#000000" strokeWidth="2.2" fill="none" />
              <polygon points="70,155 80,155 80,205 70,205" stroke="#000000" strokeWidth="2" />
              <rect x="135" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="180" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="235" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="285" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="425" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="470" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="515" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <rect x="585" y="140" width="8" height="15" fill="#000" stroke="#000" />
              <polygon points="635,140 645,140 652,148 640,155" fill="#000" />
              <rect x="185" y="232" width="16" height="5" fill="#000" stroke="#000" />
              <polygon points="560,355 670,355 675,372 555,372" fill="none" stroke="#000000" strokeWidth="1.8" />
              <line x1="242" y1="155" x2="242" y2="250" stroke="#000000" strokeWidth="2" />
              <line x1="345" y1="155" x2="345" y2="250" stroke="#000000" strokeWidth="1.5" strokeDasharray="3 3" />
              <line x1="370" y1="155" x2="370" y2="250" stroke="#000000" strokeWidth="1.5" strokeDasharray="3 3" />
              <line x1="345" y1="175" x2="370" y2="175" stroke="#000000" strokeWidth="1.5" strokeDasharray="3 3" />
              <circle cx="242" cy="155" r="14" stroke="#000000" strokeWidth="1.5" strokeDasharray="3 2" fill="none" />
              <line x1="242" y1="155" x2="200" y2="120" stroke="#000000" strokeWidth="1.5" />
              <text x="195" y="115" fontSize="16" fontWeight="bold" fill="#000000" fontFamily="sans-serif">A</text>
              <circle cx="242" cy="250" r="14" stroke="#000000" strokeWidth="1.5" strokeDasharray="3 2" fill="none" />
              <line x1="242" y1="250" x2="200" y2="285" stroke="#000000" strokeWidth="1.5" />
              <text x="195" y="300" fontSize="16" fontWeight="bold" fill="#000000" fontFamily="sans-serif">B</text>
            </g>
          </svg>
        )}
        </div>

        {/* Corner Resize Handles (when not zoomed beyond container) & Bottom-Right Resize Grip */}
        {!isPrintMode && selectedTool === 'none' && (
          <>
            <div
              onPointerDown={(e) => handleResizePointerDown(e, 1, 1)}
              title="Arrastrar para cambiar el tamaño del croquis"
              className="no-print absolute bottom-2 right-2 z-30 flex items-center gap-1 bg-white/90 hover:bg-blue-50 border border-slate-300 hover:border-blue-500 text-slate-700 hover:text-blue-700 rounded-md px-2 py-1 text-[10px] font-semibold shadow-sm cursor-nwse-resize opacity-75 group-hover:opacity-100 transition-opacity"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Tamaño</span>
            </div>
          </>
        )}

        {/* Dynamic Annotations added by user */}
        {data.croquisAnnotations.map((ann) => (
          <div
            key={ann.id}
            style={{ left: `${ann.x}px`, top: `${ann.y}px` }}
            className="absolute transform -translate-x-1/2 -translate-y-1/2 flex items-center group pointer-events-auto"
          >
            <div
              style={{ borderColor: ann.color || '#1e3a8a', color: ann.color || '#1e3a8a' }}
              className="w-7 h-7 rounded-full border-2 bg-white/90 shadow font-bold text-xs flex items-center justify-center font-sans"
            >
              {ann.label}
            </div>
            {!isPrintMode && (
              <button
                type="button"
                onClick={(e) => removeAnnotation(ann.id, e)}
                className="no-print ml-1 bg-red-100 hover:bg-red-200 text-red-600 rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Bottom Detail Stamp Boxes (A..L) matching active zones */}
      <div
        className={`flex flex-wrap items-start justify-center ${
          activeLetters.length > 4 ? 'gap-x-6 gap-y-2' : 'gap-x-10 gap-y-2'
        } mt-2 mb-1 w-full px-4`}
      >
        {activeLetters.map((letter) => {
          const zoneData = getDetailZoneData(data, letter);
          return (
            <DetailBox
              key={letter}
              label={letter}
              espesor={zoneData.espesor}
              status={zoneData.status}
              onEspesorChange={(val) =>
                onChange(buildDetailZonePatch(data, letter, { espesor: val }))
              }
              onStatusChange={(st) =>
                onChange(buildDetailZonePatch(data, letter, { status: st }))
              }
              isPrintMode={isPrintMode}
            />
          );
        })}
      </div>
    </div>
  );
};
