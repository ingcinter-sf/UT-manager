import React, { useRef, useState } from 'react';
import { DetailStatus, ReportData } from '../types';
import { CircularOkStamp, CircularRepararStamp, CircularRepOkStamp } from './InspectorStamp';
import { buildDetailZonePatch, getActiveDetailLetters, getDetailZoneData, readCroquisFileWithMetadata } from '../utils';
import { blankReport } from '../initialData';
import empalmeTopeWahImg from '../assets/empalme-tope-wah.png';
import { Upload, RotateCcw, Trash2, Move, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface CroquisCanvasProps {
  data: ReportData;
  onChange: (updated: Partial<ReportData>) => void;
  isPrintMode?: boolean;
  isLocked?: boolean;
}

interface DetailBoxProps {
  label: string;
  espesor: string;
  status: DetailStatus;
  onEspesorChange: (val: string) => void;
  onStatusChange: (status: DetailStatus) => void;
  isPrintMode?: boolean;
  isLocked?: boolean;
}

const DetailBox: React.FC<DetailBoxProps> = ({
  label,
  espesor,
  status,
  onEspesorChange,
  onStatusChange,
  isPrintMode = false,
  isLocked = false,
}) => {
  const isReadOnly = isPrintMode || isLocked;
  const toggleNA = () => {
    if (isReadOnly) return;
    onStatusChange(status === 'NA' ? 'VACIO' : 'NA');
  };

  return (
    <div className="flex flex-col items-center">
      <div className="text-[10.5px] font-normal text-black mb-1 flex items-center gap-0.5">
        <span>{label} (e=</span>
        <input
          type="text"
          value={espesor}
          disabled={isReadOnly}
          onChange={(e) => onEspesorChange(e.target.value)}
          className="w-9 text-center font-normal text-[10.5px] focus:bg-yellow-50 focus:outline-none disabled:bg-transparent"
        />
        <span>mm)</span>
      </div>

      <div
        onClick={!isReadOnly ? toggleNA : undefined}
        className={`w-[78px] h-[34px] border border-black flex items-center justify-center bg-white select-none relative transition-all ${
          !isReadOnly ? 'cursor-pointer hover:bg-slate-50' : ''
        } ${
          status === 'REPARAR'
            ? 'border-amber-600 bg-amber-50/20'
            : status === 'REP_OK'
            ? 'border-emerald-700 bg-emerald-50/20'
            : ''
        }`}
        title={isReadOnly ? undefined : `Clic para marcar o quitar N/A en detalle ${label}`}
      >
        {status === 'OK' && <CircularOkStamp size="sm" />}
        {status === 'REPARAR' && <CircularRepararStamp size="sm" />}
        {status === 'REP_OK' && <CircularRepOkStamp size="sm" />}
        {status === 'NA' && (
          <span className="text-[10px] font-bold text-slate-500 font-sans">N/A</span>
        )}
      </div>

      {/* Only N/A toggle button (no-print) */}
      {!isReadOnly && (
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
  isLocked = false,
}) => {
  const isReadOnly = isPrintMode || isLocked;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [selectedTool, setSelectedTool] = useState<string>('none');
  const [isDragging, setIsDragging] = useState(false);
  const activeLetters = getActiveDetailLetters(data);

  const transform = data.croquisTransform || { x: 0, y: 0, scale: 1 };

  const updateTransform = (partial: Partial<{ x: number; y: number; scale: number }>) => {
    if (isReadOnly) return;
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
    if (isReadOnly || selectedTool !== 'none') return;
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
    if (isReadOnly) return;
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
    if (isReadOnly) {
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

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isReadOnly || selectedTool === 'none') return;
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
    if (isReadOnly) return;
    onChange({
      croquisAnnotations: data.croquisAnnotations.filter((a) => a.id !== id),
    });
  };

  return (
    <div className="flex flex-col w-full flex-1 justify-between">
      {/* Interactive Controls (Hidden during print or when locked) */}
      {!isReadOnly && (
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
                <option value="empalme_tope_wah">Empalme a tope WAH</option>
                <option value="custom">Subir croquis (solo esta pieza)</option>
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
          !isReadOnly && selectedTool !== 'none'
            ? 'cursor-crosshair ring-2 ring-blue-400'
            : !isReadOnly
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
          ) : data.croquisPiezaTipo === 'empalme_tope_wah' ? (
            <img
              src={empalmeTopeWahImg}
              alt="Empalme a tope WAH"
              draggable={false}
              className="w-[94%] max-h-full h-auto object-contain pointer-events-none select-none"
            />
          ) : !isReadOnly ? (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="no-print flex flex-col items-center justify-center gap-2 px-6 py-5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80 hover:bg-blue-50/70 hover:border-blue-400 text-slate-600 hover:text-blue-700 transition-colors cursor-pointer"
            >
              <Upload className="w-6 h-6 text-blue-600" />
              <span className="text-xs font-bold">
                Subir croquis para esta pieza (PDF o imagen)
              </span>
              <span className="text-[11px] text-slate-500">
                Aplica únicamente a la pieza que estás editando
              </span>
            </button>
          ) : null}
        </div>

        {/* Corner Resize Handles (when not zoomed beyond container) & Bottom-Right Resize Grip */}
        {!isReadOnly && selectedTool === 'none' && (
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
            {!isReadOnly && (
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
              isLocked={isLocked}
            />
          );
        })}
      </div>
    </div>
  );
};
