import React, { useEffect, useRef, useState } from 'react';
import {
  Printer,
  Download,
  Upload,
  FileText,
  ImagePlus,
  FolderKanban,
  MoreVertical,
  HardDriveDownload,
  HardDriveUpload,
  LayoutGrid,
  Eye,
  Columns,
  FileDown,
  Sun,
  Moon,
  Flame,
} from 'lucide-react';
import { ReportData } from '../types';
import { readCroquisFileWithMetadata } from '../utils';
import { blankReport } from '../initialData';
import cinterLogoImg from '../assets/cinter-logo.png';

export type MainAppMode = 'obras' | 'soldadores' | 'cards' | 'preview' | 'split';

interface ToolbarProps {
  appMode: MainAppMode;
  setAppMode: (mode: MainAppMode) => void;
  onGoToAllObras?: () => void;
  onPrint: () => void;
  onExportFullBackup: () => void;
  onImportFullBackup: (fileContent: string) => void;
  onExportJson: () => void;
  onImportJson: (data: ReportData) => void;
  onOpenPdfComparison: () => void;
  onUploadCroquis: (
    dataUrl: string,
    metadataPatch?: Partial<ReportData>,
    suggestedDescripcion?: string
  ) => void;
  onDownloadOfflineHtml?: () => void;
  isDownloadingOfflineHtml?: boolean;
  isReportLocked?: boolean;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  appMode,
  setAppMode,
  onGoToAllObras,
  onPrint,
  onExportFullBackup,
  onImportFullBackup,
  onExportJson,
  onImportJson,
  onOpenPdfComparison,
  onUploadCroquis,
  onDownloadOfflineHtml,
  isDownloadingOfflineHtml = false,
  isReportLocked = false,
  isDarkMode,
  onToggleDarkMode,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const croquisInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [isUploadingCroquis, setIsUploadingCroquis] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          onImportJson(parsed);
        } catch (err) {
          console.error('Error importando JSON', err);
        }
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleBackupUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = (event.target?.result as string) || '';
        if (content) onImportFullBackup(content);
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleCroquisUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCroquis(true);
    try {
      const { imageDataUrl, metadataPatch, suggestedDescripcion } =
        await readCroquisFileWithMetadata(file, blankReport);
      if (imageDataUrl) {
        onUploadCroquis(imageDataUrl, metadataPatch, suggestedDescripcion);
      }
    } catch (err) {
      console.error('Error cargando croquis PDF/imagen', err);
    } finally {
      setIsUploadingCroquis(false);
      e.target.value = '';
    }
  };

  const isEditingReport = appMode !== 'obras' && appMode !== 'soldadores';
  const isOfflineStandalone =
    import.meta.env.VITE_OFFLINE_SINGLEFILE === 'true' ||
    (typeof window !== 'undefined' && window.location.protocol === 'file:');

  return (
    <header className="no-print bg-slate-900 text-white shadow-md border-b border-slate-800 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-white keep-light rounded-lg p-1 flex items-center justify-center shadow-sm">
            <img
              src={cinterLogoImg}
              alt="CINTER"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <h1 className="font-bold text-sm text-slate-100 tracking-tight">
              CINTER • Oficina de END
            </h1>
            <p className="text-[11px] text-slate-300 font-medium">UT Manager</p>
          </div>
        </div>

        {/* Center: Fixed Navigation Modes */}
        <div className="flex flex-wrap items-center bg-slate-800 p-0.5 rounded-xl border border-slate-700 text-xs shadow-inner gap-0.5">
          <button
            type="button"
            onClick={() => (onGoToAllObras ? onGoToAllObras() : setAppMode('obras'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'obras'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Obras y Control</span>
          </button>

          <button
            type="button"
            onClick={() => setAppMode('soldadores')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'soldadores'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Soldadores</span>
          </button>

          <div className="h-4 w-px bg-slate-700 mx-0.5" aria-hidden="true" />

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
            <span>Tarjetas</span>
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
            <span>Vista Informe</span>
          </button>

          <button
            type="button"
            onClick={() => setAppMode('split')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              appMode === 'split'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <Columns className="w-3.5 h-3.5" />
            <span>Dividida</span>
          </button>
        </div>

        {/* Right Action Tools & Primary CTA */}
        <div className="flex items-center gap-2 text-xs">
          {isEditingReport && (
            <button
              type="button"
              onClick={() => croquisInputRef.current?.click()}
              disabled={isUploadingCroquis || isReportLocked}
              title={
                isReportLocked
                  ? 'Planilla bloqueada por aprobado definitivo'
                  : 'Cargar PDF nuevo o imagen del croquis'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-emerald-300 hover:text-white hover:bg-slate-800 rounded-lg border border-slate-700 text-[11px] font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <ImagePlus className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">
                {isUploadingCroquis ? 'Cargando...' : 'Croquis PDF/Img'}
              </span>
            </button>
          )}
          <input
            ref={croquisInputRef}
            type="file"
            accept="image/*,.pdf,application/pdf"
            className="hidden"
            onChange={handleCroquisUpload}
          />

          {!isOfflineStandalone && onDownloadOfflineHtml && (
            <button
              type="button"
              onClick={onDownloadOfflineHtml}
              disabled={isDownloadingOfflineHtml}
              title="Descargar toda la aplicación en un único archivo HTML con sus obras cargadas para usar sin internet"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sky-300 hover:text-white hover:bg-slate-800 rounded-lg border border-slate-700 text-[11px] font-semibold disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline">
                {isDownloadingOfflineHtml ? 'Generando...' : 'HTML Offline'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            title={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-label={isDarkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-200 hover:text-white hover:bg-slate-800 rounded-lg border border-slate-700 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            {isDarkMode ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-sky-300" />
            )}
            <span className="hidden lg:inline">{isDarkMode ? 'Claro' : 'Oscuro'}</span>
          </button>

          {/* Secondary tools & Full Backup dropdown ("Más") */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title="Respaldo de obras y utilidades"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-200 hover:text-white hover:bg-slate-800 rounded-lg border border-slate-700 text-xs font-semibold"
            >
              <MoreVertical className="w-3.5 h-3.5" />
              <span>Más</span>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white text-slate-800 rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs">
                {!isOfflineStandalone && onDownloadOfflineHtml && (
                  <>
                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Uso sin Internet
                    </div>
                    <button
                      type="button"
                      disabled={isDownloadingOfflineHtml}
                      onClick={() => {
                        setMenuOpen(false);
                        onDownloadOfflineHtml();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-sky-50 flex items-center gap-2 font-semibold text-sky-800 disabled:opacity-60"
                    >
                      <FileDown className="w-4 h-4 text-sky-600 shrink-0" />
                      <span>
                        {isDownloadingOfflineHtml
                          ? 'Generando HTML Offline...'
                          : 'Descargar versión Offline (.html)'}
                      </span>
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                  </>
                )}

                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Copia de Seguridad (Todas las Obras)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportFullBackup();
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-800"
                >
                  <HardDriveDownload className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Descargar respaldo completo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    backupInputRef.current?.click();
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-semibold text-slate-800"
                >
                  <HardDriveUpload className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Restaurar respaldo completo</span>
                </button>

                <div className="my-1 border-t border-slate-100" />
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Informe Individual y Referencia
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportJson();
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-medium text-slate-700"
                >
                  <Download className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Exportar solo este informe (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-medium text-slate-700"
                >
                  <Upload className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Importar informe individual (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenPdfComparison();
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 font-medium text-slate-700"
                >
                  <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>Ver planilla modelo de referencia</span>
                </button>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleFileUpload}
          />
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleBackupUpload}
          />

          {isEditingReport && (
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg shadow transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
