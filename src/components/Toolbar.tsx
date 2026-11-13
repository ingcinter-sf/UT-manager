import React, { useRef, useState } from 'react';
import { 
  Printer, 
  Copy, 
  Download, 
  Upload, 
  Eye, 
  LayoutGrid, 
  Columns, 
  FileText,
  ImagePlus,
  FolderKanban
} from 'lucide-react';
import { ReportData } from '../types';
import { readCroquisFileAsDataUrl } from '../utils';

export type MainAppMode = 'obras' | 'cards' | 'preview' | 'split';

interface ToolbarProps {
  appMode: MainAppMode;
  setAppMode: (mode: MainAppMode) => void;
  activeView: 'both' | 'page1' | 'page2';
  setActiveView: (view: 'both' | 'page1' | 'page2') => void;
  onPrint: () => void;
  onResetSample: () => void;
  onResetBlank: () => void;
  onDuplicateNext: () => void;
  onExportJson: () => void;
  onImportJson: (data: ReportData) => void;
  onOpenPdfComparison: () => void;
  onUploadCroquis: (dataUrl: string) => void;
  report: ReportData;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  appMode,
  setAppMode,
  activeView,
  setActiveView,
  onPrint,
  onResetSample,
  onResetBlank,
  onDuplicateNext,
  onExportJson,
  onImportJson,
  onOpenPdfComparison,
  onUploadCroquis,
  report,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const croquisInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingCroquis, setIsUploadingCroquis] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          onImportJson(parsed);
        } catch (err) {
          console.error("Error importando JSON", err);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleCroquisUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCroquis(true);
    try {
      const dataUrl = await readCroquisFileAsDataUrl(file);
      if (dataUrl) {
        onUploadCroquis(dataUrl);
      }
    } catch (err) {
      console.error('Error cargando croquis PDF/imagen', err);
    } finally {
      setIsUploadingCroquis(false);
      e.target.value = '';
    }
  };

  return (
    <header className="no-print bg-slate-900 text-white shadow-md border-b border-slate-800 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand & Document Name with New CINTER Logo */}
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-white rounded-lg p-1 flex items-center justify-center shadow-sm">
            <img
              src="/assets/aistudio/ImagotipoV_06__1__39317061.png"
              alt="CINTER"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm text-slate-100 tracking-tight">
                CINTER • END Ultrasonido
              </h1>
              <span className="bg-blue-900/80 text-blue-300 text-[10px] font-mono px-1.5 py-0.5 rounded border border-blue-700/50">
                {report.codigoDoc || 'RFA-09-52-01/07'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Obra: <span className="text-white font-semibold">{report.obra || 'S/N'}</span> | Pieza:{' '}
              <span className="text-white font-semibold">{report.identificacionPieza || '-'}</span> (UT Nº{' '}
              {report.ensayoNumero || '-'})
            </p>
          </div>
        </div>

        {/* Center: Main Mode Switcher (Obras / Tarjetas / Vista Previa / Dividida) */}
        <div className="flex items-center bg-slate-800 p-0.5 rounded-xl border border-slate-700 text-xs shadow-inner">
          <button
            type="button"
            onClick={() => setAppMode('obras')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'obras'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Obras</span>
          </button>

          <button
            type="button"
            onClick={() => setAppMode('cards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'cards'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Tarjetas de Carga</span>
          </button>

          <button
            type="button"
            onClick={() => setAppMode('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'preview'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Vista Previa del Informe</span>
          </button>

          <button
            type="button"
            onClick={() => setAppMode('split')}
            className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'split'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Columns className="w-3.5 h-3.5" />
            <span>Vista Dividida</span>
          </button>
        </div>

        {/* Right Action Tools & Primary CTA */}
        <div className="flex items-center gap-2 text-xs flex-wrap">
          {/* Quick presets */}
          <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-lg border border-slate-700">
            <button
              type="button"
              onClick={onResetSample}
              title="Cargar planilla modelo actualizada PC_C41000 (PAE)"
              className="px-2 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded text-[11px] font-medium"
            >
              Modelo PAE
            </button>
            <button
              type="button"
              onClick={onResetBlank}
              title="Limpiar para un nuevo ensayo en blanco"
              className="px-2 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded text-[11px] font-medium"
            >
              En Blanco
            </button>
            <button
              type="button"
              onClick={onDuplicateNext}
              title="Crear siguiente ensayo (+1 correlativo)"
              className="px-2 py-1.5 text-blue-300 hover:text-white hover:bg-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              <span>Siguiente</span>
            </button>
          </div>

          <div className="h-5 w-px bg-slate-700 mx-1 hidden sm:block" />

          {/* Compare with original PDF & Upload new PDF/Image Croquis */}
          <button
            type="button"
            onClick={onOpenPdfComparison}
            title="Ver PDF escaneado original suministrado"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded border border-slate-700 inline-flex"
          >
            <FileText className="w-4 h-4 text-blue-400" />
          </button>

          <button
            type="button"
            onClick={() => croquisInputRef.current?.click()}
            disabled={isUploadingCroquis}
            title="Cargar PDF nuevo o imagen del croquis"
            className="inline-flex items-center gap-1 px-2 py-1.5 text-emerald-300 hover:text-white hover:bg-slate-800 rounded border border-slate-700 text-[11px] font-semibold disabled:opacity-60"
          >
            <ImagePlus className="w-4 h-4 text-emerald-400" />
            <span className="hidden xl:inline">
              {isUploadingCroquis ? 'Cargando...' : 'Croquis PDF/Img'}
            </span>
          </button>
          <input
            ref={croquisInputRef}
            type="file"
            accept="image/*,.pdf,application/pdf"
            className="hidden"
            onChange={handleCroquisUpload}
          />

          {/* JSON save/load */}
          <button
            type="button"
            onClick={onExportJson}
            title="Descargar datos en archivo JSON"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded border border-slate-700"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importar datos desde archivo JSON"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded border border-slate-700"
          >
            <Upload className="w-4 h-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleFileUpload}
          />

          {/* Print / Save to PDF Primary CTA */}
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg shadow transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>
    </header>
  );
};
