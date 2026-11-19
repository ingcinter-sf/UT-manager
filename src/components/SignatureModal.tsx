import React, { useRef, useState, useEffect } from 'react';
import { X, Check, Trash2, Upload, PenTool } from 'lucide-react';

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  nombre: string;
  nivel: string;
  certificacion: string;
  signatureImage: string;
  onSave: (data: {
    nombre: string;
    nivel: string;
    certificacion: string;
    signatureImage: string;
  }) => void;
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  isOpen,
  onClose,
  nombre,
  nivel,
  certificacion,
  signatureImage,
  onSave,
}) => {
  const [formNombre, setFormNombre] = useState(nombre);
  const [formNivel, setFormNivel] = useState(nivel);
  const [formCertificacion, setFormCertificacion] = useState(certificacion);
  const [activeTab, setActiveTab] = useState<'draw' | 'upload' | 'preset'>('preset');
  const [drawnImage, setDrawnImage] = useState(signatureImage);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFormNombre(nombre);
      setFormNivel(nivel);
      setFormCertificacion(certificacion);
      setDrawnImage(signatureImage);
    }
  }, [isOpen, nombre, nivel, certificacion, signatureImage]);

  // Canvas drawing handlers
  useEffect(() => {
    if (activeTab === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1e3a8a'; // dark blue ink
        ctx.lineWidth = 2.5;
      }
    }
  }, [activeTab]);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current) {
      setDrawnImage(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      setDrawnImage('');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setDrawnImage(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 no-print">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Firma y Sello del Responsable</h3>
            <p className="text-xs text-slate-500">Configure los datos de certificación y firma técnica</p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Data fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre y Apellido del Inspector
              </label>
              <input
                type="text"
                value={formNombre}
                onChange={(e) => setFormNombre(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 font-medium"
                placeholder="Ej. Carlos Morelli"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nivel de Calificación
                </label>
                <input
                  type="text"
                  value={formNivel}
                  onChange={(e) => setFormNivel(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 font-medium"
                  placeholder="Ej. Nivel 2 Ultrasonido"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Certificación / Norma
                </label>
                <input
                  type="text"
                  value={formCertificacion}
                  onChange={(e) => setFormCertificacion(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500 font-medium"
                  placeholder="Ej. IRAM NM ISO 9712 01/2608-R24"
                />
              </div>
            </div>
          </div>

          {/* Signature Mode Tabs */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Tipo de Firma
            </label>
            <div className="flex rounded-md border border-slate-300 p-0.5 bg-slate-100 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('preset');
                  setDrawnImage('carlos_morelli');
                }}
                className={`flex-1 py-1.5 rounded font-medium text-center ${
                  activeTab === 'preset' ? 'bg-white shadow text-blue-700' : 'text-slate-600'
                }`}
              >
                Firma Vector Oficial
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('draw')}
                className={`flex-1 py-1.5 rounded font-medium text-center ${
                  activeTab === 'draw' ? 'bg-white shadow text-blue-700' : 'text-slate-600'
                }`}
              >
                Dibujar con Mouse / Lápiz
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`flex-1 py-1.5 rounded font-medium text-center ${
                  activeTab === 'upload' ? 'bg-white shadow text-blue-700' : 'text-slate-600'
                }`}
              >
                Subir Imagen Firma
              </button>
            </div>
          </div>

          {/* Tab contents */}
          {activeTab === 'draw' && (
            <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
              <div className="flex justify-between items-center mb-1">
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  <PenTool className="w-3 h-3 text-blue-600" /> Trace la firma en el recuadro:
                </span>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="text-[11px] text-red-600 hover:text-red-700 flex items-center gap-1 font-medium"
                >
                  <Trash2 className="w-3 h-3" /> Limpiar
                </button>
              </div>
              <canvas
                ref={canvasRef}
                width={420}
                height={130}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="keep-light w-full h-32 bg-white rounded border border-slate-300 cursor-crosshair touch-none"
              />
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="border border-dashed border-slate-300 rounded-lg p-4 text-center bg-slate-50">
              <label className="cursor-pointer flex flex-col items-center">
                <Upload className="w-6 h-6 text-slate-400 mb-1" />
                <span className="text-xs text-blue-600 font-semibold">Seleccionar imagen de firma</span>
                <span className="text-[10px] text-slate-400">PNG transparente o fondo blanco</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {drawnImage && drawnImage.startsWith('data:image') && (
                <div className="keep-light mt-2 border border-slate-200 rounded p-1 bg-white inline-block">
                  <img src={drawnImage} alt="Firma subida" className="h-16 max-w-full object-contain" />
                </div>
              )}
            </div>
          )}

          {activeTab === 'preset' && (
            <div className="keep-light border border-slate-200 rounded-lg p-3 bg-white flex flex-col items-center text-center">
              <span className="text-xs text-slate-600 mb-1">
                Firma vectorizada oficial de Carlos Morelli:
              </span>
              <svg viewBox="0 0 200 70" className="w-48 h-16 text-blue-900">
                <path
                  d="M 20 45 C 35 15, 60 5, 75 35 C 80 50, 95 60, 110 30 C 120 10, 135 25, 140 45 C 145 60, 160 55, 180 35 M 30 35 C 70 30, 120 28, 175 32 M 50 55 C 80 48, 130 52, 165 48"
                  fill="none"
                  stroke="#1e3a8a"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-md"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({
                nombre: formNombre,
                nivel: formNivel,
                certificacion: formCertificacion,
                signatureImage: drawnImage,
              });
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-sm"
          >
            <Check className="w-3.5 h-3.5" />
            Guardar Cambios
          </button>
        </div>
      </div>
    </div>
  );
};
