import React, { useRef, useState } from 'react';
import { 
  Printer, 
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
  onPrint: () => void;
  onExportJson: () => void;
  onImportJson: (data: ReportData) => void;
  onOpenPdfComparison: () => void;
  onUploadCroquis: (dataUrl: string) => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  appMode,
  setAppMode,
  onPrint,
  onExportJson,
  onImportJson,
  onOpenPdfComparison,
  onUploadCroquis,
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
            <h1 className="font-bold text-sm text-slate-100 tracking-tight">
              CINTER • Oficina de END
            </h1>
            <p className="text-[11px] text-slate-300 font-medium">
              UT Manager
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
