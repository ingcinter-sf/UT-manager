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
  Sun,
  Moon,
  Flame,
  X,
} from 'lucide-react';
import { ReportData } from '../types';
import { readCroquisFileWithMetadata } from '../utils';
import { blankReport } from '../initialData';
import cinterLogoImg from '../assets/cinter-logo.png';

const _SIG_B64 = 'Q3JlYWRvIHBvciBJZ25hY2lvIEdhbGxlZ29zIC0gMjAyNiAtIFBhcmEgQ2ludGVyIFNSTA==';

function decodeSig(b64: string): string {
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

export type MainAppMode = 'obras' | 'soldadores' | 'cards' | 'preview' | 'split';

interface ToolbarProps {
  appMode: MainAppMode;
  setAppMode: (mode: MainAppMode) => void;
  onGoToAllObras?: () => void;
  onGoToCargaUt?: () => void;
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
  isReportLocked?: boolean;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  appMode,
  setAppMode,
  onGoToAllObras,
  onGoToCargaUt,
  onPrint,
  onExportFullBackup,
  onImportFullBackup,
  onExportJson,
  onImportJson,
  onOpenPdfComparison,
  onUploadCroquis,
  isReportLocked = false,
  isDarkMode,
  onToggleDarkMode,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const croquisInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<number | null>(null);

  const [isUploadingCroquis, setIsUploadingCroquis] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSecretCredit, setShowSecretCredit] = useState(false);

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

  useEffect(() => {
    return () => {
      if (logoTapTimerRef.current !== null) {
        window.clearTimeout(logoTapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showSecretCredit) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSecretCredit(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showSecretCredit]);

  const handleLogoTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current !== null) {
      window.clearTimeout(logoTapTimerRef.current);
    }
    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      logoTapTimerRef.current = null;
      setShowSecretCredit(true);
      return;
    }
    logoTapTimerRef.current = window.setTimeout(() => {
      logoTapCountRef.current = 0;
      logoTapTimerRef.current = null;
    }, 2000);
  };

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

  return (
    <header className="no-print bg-slate-900 text-white shadow-md border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div
            onClick={handleLogoTap}
            className="h-11 sm:h-12 w-14 sm:w-[62px] bg-white keep-light rounded-xl px-1.5 py-1 flex items-center justify-center shadow-sm select-none cursor-default shrink-0"
          >
            <img
              src={cinterLogoImg}
              alt="CINTER"
              draggable={false}
              className="h-full w-full object-contain pointer-events-none"
            />
          </div>
          <div>
            <h1 className="font-bold text-sm text-slate-100 tracking-tight">
              CINTER • Oficina de END
            </h1>
            <p className="text-[11px] text-slate-300 font-medium">UT Manager</p>
          </div>
        </div>

        {/* Center: 3 Main Navigation Sections */}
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
            onClick={() => (onGoToCargaUt ? onGoToCargaUt() : setAppMode('cards'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
              isEditingReport
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Carga UT</span>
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

      {showSecretCredit && (
        <div
          onClick={() => setShowSecretCredit(false)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl text-center space-y-4 animate-in fade-in zoom-in-95 duration-150"
          >
            <button
              type="button"
              onClick={() => setShowSecretCredit(false)}
              aria-label="Cerrar"
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mx-auto h-20 w-24 bg-white keep-light border border-slate-200 rounded-xl px-2.5 py-2 flex items-center justify-center shadow-xs">
              <img
                src={cinterLogoImg}
                alt="CINTER"
                className="h-full w-full object-contain"
              />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 leading-snug">
                {decodeSig(_SIG_B64)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowSecretCredit(false)}
              className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold transition-colors"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
