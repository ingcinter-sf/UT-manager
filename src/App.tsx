/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { modeloActualizadoReport, blankReport } from './initialData';
import { ReportData } from './types';
import { Toolbar, MainAppMode } from './components/Toolbar';
import { ReportPage1 } from './components/ReportPage1';
import { ReportPage2 } from './components/ReportPage2';
import { CardsEditor } from './components/CardsEditor';
import { SignatureModal } from './components/SignatureModal';
import {
  calculateGananciaExploracion,
  computeEspesoresEvaluadosFromDetalles,
  computeShowOkStamp,
  computeSumatoriaLongSold,
  getMaxThicknessFromDetalles,
  getSuggestedRangeByThickness,
  hasAnyDetailLongSold,
  hasEnsayoRowData,
  normalizeCorrelativeFallas,
  syncSectorsFromTablaRegistro,
} from './utils';
import { FileText, CheckCircle, X, LayoutGrid, Printer } from 'lucide-react';

const STORAGE_KEY = 'cinter_end_ultrasonido_report_v3';

const ensureCorrelativeFallas = (data: ReportData): ReportData => {
  if (!Array.isArray(data.tablaRegistro)) return data;
  const needsNumber = data.tablaRegistro.some((r) => hasEnsayoRowData(r) && !r.numFallas);
  const withNumbers = needsNumber
    ? { ...data, tablaRegistro: normalizeCorrelativeFallas(data.tablaRegistro) }
    : data;
  const synced = withNumbers.tablaRegistro.some(hasEnsayoRowData)
    ? syncSectorsFromTablaRegistro(withNumbers)
    : withNumbers;
  const computedEspesores = computeEspesoresEvaluadosFromDetalles(synced);
  if (computedEspesores) {
    return { ...synced, espesoresEvaluados: computedEspesores };
  }
  return synced;
};

export default function App() {
  const [report, setReport] = useState<ReportData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return ensureCorrelativeFallas(JSON.parse(saved));
      }
    } catch (e) {
      console.warn('Could not load from localStorage', e);
    }
    return { ...modeloActualizadoReport };
  });

  const [appMode, setAppMode] = useState<MainAppMode>('cards');
  const [activeView, setActiveView] = useState<'both' | 'page1' | 'page2'>('both');
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showOriginalPdfModal, setShowOriginalPdfModal] = useState(false);

  // Auto-save to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(report));
    } catch (e) {
      console.warn('Could not save to localStorage', e);
    }
  }, [report]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const updateReport = (updated: Partial<ReportData>) => {
    setReport((prev) => {
      let next = { ...prev, ...updated };
      // Always maintain the formula: Ganancia exploración = referencia + transferencia + barrido
      if (
        'gananciaReferencia' in updated ||
        'correccionTransferencia' in updated ||
        'gananciaBarrido' in updated
      ) {
        if (!('gananciaExploracion' in updated)) {
          next.gananciaExploracion = calculateGananciaExploracion(
            next.gananciaReferencia,
            next.correccionTransferencia,
            next.gananciaBarrido
          );
        }
      }
      // Auto-aggregate Espesores evaluados from involved details (A, B, C, D)
      const detailChanged =
        'detalleAEspesor' in updated ||
        'detalleBEspesor' in updated ||
        'detalleCEspesor' in updated ||
        'detalleDEspesor' in updated ||
        'detalleAStatus' in updated ||
        'detalleBStatus' in updated ||
        'detalleCStatus' in updated ||
        'detalleDStatus' in updated ||
        'numeroDetalles' in updated;

      if (detailChanged && !('espesoresEvaluados' in updated)) {
        const aggregated = computeEspesoresEvaluadosFromDetalles(next);
        next.espesoresEvaluados = aggregated;
        if (!('rangoAplicado' in updated)) {
          const maxThickness = getMaxThicknessFromDetalles(next);
          const suggested = getSuggestedRangeByThickness(maxThickness);
          if (suggested !== null) {
            next.rangoAplicado = suggested;
          }
        }
      } else if ('espesoresEvaluados' in updated && !('rangoAplicado' in updated)) {
        // Auto-suggest range based on selected thickness
        const suggested = getSuggestedRangeByThickness(next.espesoresEvaluados);
        if (suggested !== null) {
          next.rangoAplicado = suggested;
        }
      }

      // Auto-sum Long. sold from details (A, B, C, D) into sumatoriaLongitudSoldadura
      const longSoldChanged =
        'detalleALongSold' in updated ||
        'detalleBLongSold' in updated ||
        'detalleCLongSold' in updated ||
        'detalleDLongSold' in updated;

      const anyLongSoldValue = Boolean(
        (next.detalleALongSold || '').trim() ||
          (next.detalleBLongSold || '').trim() ||
          (next.detalleCLongSold || '').trim() ||
          (next.detalleDLongSold || '').trim()
      );

      if (
        !('sumatoriaLongitudSoldadura' in updated) &&
        (longSoldChanged ||
          ((detailChanged || 'tablaRegistro' in updated) &&
            (hasAnyDetailLongSold(next) || anyLongSoldValue)))
      ) {
        next.sumatoriaLongitudSoldadura = computeSumatoriaLongSold(next);
      }
      // Auto-sync detail stamps (REPARAR / REP OK / OK), table OK stamp, and Resultado del Ensayo
      if ('tablaRegistro' in updated) {
        next = syncSectorsFromTablaRegistro(next);
      } else if (
        'detalleAStatus' in updated ||
        'detalleBStatus' in updated ||
        'detalleCStatus' in updated ||
        'detalleDStatus' in updated ||
        'numeroDetalles' in updated
      ) {
        if (next.tablaRegistro.some(hasEnsayoRowData)) {
          next = syncSectorsFromTablaRegistro(next);
        } else if (!('showOkStampTabla1' in updated)) {
          next.showOkStampTabla1 = computeShowOkStamp(next);
          if (next.showOkStampTabla1 && !('resultadoEnsayo' in updated)) {
            next.resultadoEnsayo = 'APROBADO';
          }
        }
      } else if (
        'showOkStampTabla1' in updated &&
        next.showOkStampTabla1 &&
        !('resultadoEnsayo' in updated)
      ) {
        next.resultadoEnsayo = 'APROBADO';
      }
      return next;
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const handleResetSample = () => {
    setReport({ ...modeloActualizadoReport });
    showToast('Planilla cargada con el modelo actualizado PC_C41000 (PAE)');
  };

  const handleResetBlank = () => {
    setReport(blankReport);
    showToast('Nueva planilla en blanco lista para completar');
  };

  const handleDuplicateNext = () => {
    const nextNumber = (parseInt(report.ensayoNumero, 10) || 0) + 1;
    setReport((prev) => ({
      ...prev,
      ensayoNumero: nextNumber.toString(),
      identificacionPieza: '',
      tablaRegistro: blankReport.tablaRegistro,
      tablaReparaciones: blankReport.tablaReparaciones,
      croquisAnnotations: [],
      detalleAStatus: 'VACIO',
      detalleBStatus: 'VACIO',
      detalleCStatus: 'VACIO',
      detalleDStatus: 'VACIO',
      resultadoEnsayo: '',
    }));
    showToast(`Creado nuevo ensayo consecutivo: UT Nº ${nextNumber}`);
  };

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(report, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `END-UT_${report.obra || 'CINTER'}_UT-${report.ensayoNumero || '1'}_${report.identificacionPieza || 'pieza'}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Reporte exportado exitosamente a archivo JSON');
  };

  const handleImportJson = (importedData: ReportData) => {
    setReport(ensureCorrelativeFallas(importedData));
    showToast('Reporte importado correctamente');
  };

  const handleSaveSignature = (sigData: {
    nombre: string;
    nivel: string;
    certificacion: string;
    signatureImage: string;
  }) => {
    updateReport({
      responsableNombre: sigData.nombre,
      responsableNivel: sigData.nivel,
      responsableCertificacion: sigData.certificacion,
      responsableFirma: sigData.signatureImage,
    });
    showToast('Firma y datos del inspector actualizados');
  };

  const handleUploadCroquis = (dataUrl: string) => {
    updateReport({
      croquisCustomImage: dataUrl,
      croquisPiezaTipo: 'custom',
      croquisTransform: { x: 0, y: 0, scale: 1 },
    });
    showToast('Croquis cargado correctamente en la Página 2');
  };

  return (
    <div className="min-h-screen bg-slate-200/90 print:bg-white print:min-h-0 flex flex-col font-sans selection:bg-blue-200">
      {/* Top Main Navigation Bar */}
      <Toolbar
        appMode={appMode}
        setAppMode={setAppMode}
        activeView={activeView}
        setActiveView={setActiveView}
        onPrint={handlePrint}
        onResetSample={handleResetSample}
        onResetBlank={handleResetBlank}
        onDuplicateNext={handleDuplicateNext}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenPdfComparison={() => setShowOriginalPdfModal(true)}
        onUploadCroquis={handleUploadCroquis}
        report={report}
      />

      {/* Toast Alert */}
      {toastMessage && (
        <div className="no-print fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6 print:p-0 print:m-0 print:max-w-none print:w-full print:block flex flex-col items-center">
        {/* MODE 1: TARJETAS DE CARGA (Card-based form) */}
        {appMode === 'cards' && (
          <div className="w-full animate-in fade-in duration-150">
            <CardsEditor
              data={report}
              onChange={updateReport}
              onOpenSignature={() => setIsSignatureModalOpen(true)}
              onGoToPreview={() => setAppMode('preview')}
              onPrint={handlePrint}
            />
          </div>
        )}

        {/* MODE 2: VISTA PREVIA DEL INFORME (Document Preview) */}
        {appMode === 'preview' && (
          <div className="w-full flex flex-col items-center animate-in fade-in duration-150">
            {/* Preview Navigation Header */}
            <div className="no-print w-full max-w-[210mm] mb-4 bg-white p-3 rounded-xl shadow-sm border border-slate-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAppMode('cards')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                  <span>Volver a Tarjetas</span>
                </button>
                <span className="text-slate-300">|</span>
                <span className="text-xs font-semibold text-slate-700">Ver Páginas:</span>
                <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveView('both')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      activeView === 'both' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    Ambas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page1')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      activeView === 'page1' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    Página 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page2')}
                    className={`px-2.5 py-1 rounded font-medium ${
                      activeView === 'page2' ? 'bg-white shadow text-blue-700 font-bold' : 'text-slate-600'
                    }`}
                  >
                    Página 2
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  (Haga clic sobre cualquier casilla para editar en la hoja)
                </span>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3.5 py-1.5 rounded-lg text-xs shadow transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / Guardar PDF</span>
                </button>
              </div>
            </div>

            {/* Document Preview Pages */}
            <div className="sheet-container flex flex-col items-center gap-8 print:gap-0 print:block w-full">
              {(activeView === 'both' || activeView === 'page1') && (
                <div className={`${activeView === 'both' ? 'print-page-break' : ''} w-full flex justify-center print:block`}>
                  <ReportPage1
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                  />
                </div>
              )}

              {(activeView === 'both' || activeView === 'page2') && (
                <div className="w-full flex justify-center print:block">
                  <ReportPage2
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE 3: VISTA DIVIDIDA (Cards on Left, Live Document on Right) */}
        {appMode === 'split' && (
          <div className="w-full grid grid-cols-12 gap-6 items-start print:hidden">
            {/* Left Column: Cards */}
            <div className="col-span-12 lg:col-span-6 h-[calc(100vh-140px)] overflow-y-auto pr-2">
              <CardsEditor
                data={report}
                onChange={updateReport}
                onOpenSignature={() => setIsSignatureModalOpen(true)}
                onGoToPreview={() => setAppMode('preview')}
                onPrint={handlePrint}
              />
            </div>

            {/* Right Column: Live Document Preview */}
            <div className="col-span-12 lg:col-span-6 h-[calc(100vh-140px)] overflow-y-auto flex flex-col items-center bg-slate-300/60 p-4 rounded-2xl border border-slate-300">
              <div className="w-full flex items-center justify-between mb-3 bg-white p-2 px-3 rounded-lg border border-slate-300 text-xs">
                <span className="font-bold text-slate-800">Vista Previa en Vivo (A4 Oficial)</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveView('both')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      activeView === 'both' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600'
                    }`}
                  >
                    Ambas
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page1')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      activeView === 'page1' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600'
                    }`}
                  >
                    Pág 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('page2')}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      activeView === 'page2' ? 'bg-blue-600 text-white font-bold' : 'text-slate-600'
                    }`}
                  >
                    Pág 2
                  </button>
                </div>
              </div>

              {/* Scaled Preview for Side-by-side */}
              <div className="transform origin-top scale-[0.72] w-[210mm] flex flex-col gap-6">
                {(activeView === 'both' || activeView === 'page1') && (
                  <ReportPage1
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                  />
                )}
                {(activeView === 'both' || activeView === 'page2') && (
                  <ReportPage2
                    data={report}
                    onChange={updateReport}
                    onEditSignature={() => setIsSignatureModalOpen(true)}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* ALWAYS PRESENT FOR PRINTING: Hidden in screen if in Cards or Split mode, active during print */}
        {(appMode === 'cards' || appMode === 'split') && (
          <div className="hidden print:block w-full">
            <div className="print-page-break w-full">
              <ReportPage1
                data={report}
                onChange={updateReport}
                onEditSignature={() => setIsSignatureModalOpen(true)}
                isPrintMode={true}
              />
            </div>
            <div className="w-full">
              <ReportPage2
                data={report}
                onChange={updateReport}
                onEditSignature={() => setIsSignatureModalOpen(true)}
                isPrintMode={true}
              />
            </div>
          </div>
        )}
      </main>

      {/* Signature Configuration Modal */}
      <SignatureModal
        isOpen={isSignatureModalOpen}
        onClose={() => setIsSignatureModalOpen(false)}
        nombre={report.responsableNombre}
        nivel={report.responsableNivel}
        certificacion={report.responsableCertificacion}
        signatureImage={report.responsableFirma}
        onSave={handleSaveSignature}
      />

      {/* Reference PDF Comparison Modal */}
      {showOriginalPdfModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full h-[90vh] flex flex-col overflow-hidden border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" />
                <span className="font-bold text-sm">
                  Planilla Modelo Actualizada de Referencia (PC_C41000 / RFA-09-52-01/07)
                </span>
              </div>
              <button
                onClick={() => setShowOriginalPdfModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2">
              <iframe
                src="/assets/aistudio/PC_C41000_66e0c789.pdf"
                title="PDF Modelo Actualizado"
                className="w-full h-full rounded border border-slate-300"
              />
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex justify-between items-center">
              <span>Este visor muestra el PDF modelo actualizado para contrastar la fidelidad del formato digital.</span>
              <button
                type="button"
                onClick={() => setShowOriginalPdfModal(false)}
                className="px-3 py-1 bg-slate-800 text-white font-medium rounded text-xs"
              >
                Cerrar Visor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
