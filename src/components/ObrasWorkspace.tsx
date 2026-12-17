import React, { useEffect, useRef, useState } from 'react';
import {
  CaratulaConfig,
  HojaResumenItem,
  ObraEstado,
  ObraItem,
  PiezaItem,
  ReportData,
  SoldadorOption,
} from '../types';
import { blankReport } from '../initialData';
import {
  applyImportedCroquisImagesToObras,
  applyImportedPdfsToObras,
  downloadPiezasTemplateCsv,
  exportObraControlCsv,
  extractFilesFromDataTransfer,
  filesToFolderItems,
  FolderFileItem,
  formatMesRegistro,
  getActiveSoldadoresRoster,
  getCaratulaThicknessSummary,
  getNextUtForCaratula,
  inferFolderContextFromPath,
  isPendingPlaceholderIdent,
  isPiezaEvaluada,
  isPiezaLocked,
  mergeParsedObraStructure,
  parseCaratulaBaseImageFilename,
  parseCaratulaCoverFromPdf,
  parseCinterPdfPlanilla,
  parseControlSheetFromPdf,
  parseCroquisImageFilename,
  ParsedCroquisImageMeta,
  ParsedLogoMeta,
  ParsedPdfPlanillaResult,
  parseLogoFilename,
  parseObraFromFile,
  parsePiezasFromFile,
  parsePiezasFromText,
  readClientLogoFileAsDataUrl,
  readCroquisFileWithMetadata,
  reconcileCaratulaHojasResumen,
  sortPiezasForCaratula,
  syncCaratulaAfterPiezaControl,
  syncObraWithReportUpdate,
} from '../utils';
import { HojaResumenSheet } from './HojaResumenSheet';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderKanban,
  FolderUp,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';

interface ObrasWorkspaceProps {
  obras: ObraItem[];
  onChangeObras: (updated: ObraItem[]) => void;
  selectedObraId: string | null;
  setSelectedObraId: (id: string | null) => void;
  selectedCaratulaId: string | null;
  setSelectedCaratulaId: (id: string | null) => void;
  activePiezaId: string | null;
  onOpenPieza: (
    obra: ObraItem,
    caratula: CaratulaConfig,
    pieza: PiezaItem,
    targetMode: 'cards' | 'preview'
  ) => void;
  onExportApprovedPdf: (obra: ObraItem, caratula: CaratulaConfig) => void;
  onNotify: (msg: string) => void;
  onHojaPreviewChange?: (isOpen: boolean) => void;
  customSoldadores?: SoldadorOption[];
  removedSoldadores?: string[];
}

const ESTADO_META: Record<
  ObraEstado,
  { label: string; badgeClass: string; dotLabel: string }
> = {
  PLANIFICACION: {
    label: 'Planificación',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotLabel: 'En preparación',
  },
  EN_PROCESO: {
    label: 'En proceso',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotLabel: 'Ensayos activos',
  },
  FINALIZADA: {
    label: 'Finalizada',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    dotLabel: 'Completada',
  },
};

const CROQUIS_LABELS: Record<ReportData['croquisPiezaTipo'], string> = {
  empalme_tope_wah: 'Empalme a tope WAH',
  custom: 'Croquis Personalizado',
};

export const ObrasWorkspace: React.FC<ObrasWorkspaceProps> = ({
  obras,
  onChangeObras,
  selectedObraId,
  setSelectedObraId,
  selectedCaratulaId,
  setSelectedCaratulaId,
  activePiezaId,
  onOpenPieza,
  onExportApprovedPdf,
  onNotify,
  onHojaPreviewChange,
  customSoldadores = [],
  removedSoldadores = [],
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<'TODAS' | ObraEstado>('TODAS');
  const [showNewObraForm, setShowNewObraForm] = useState(false);

  // Obra detail tab & Hoja Resumen preview state
  const [obraDetailTab, setObraDetailTab] = useState<'caratulas' | 'control'>('caratulas');
  const [activeHojaId, setActiveHojaId] = useState<string | null>(null);
  const [showNewHojaForm, setShowNewHojaForm] = useState(false);
  const [newHojaCaratula, setNewHojaCaratula] = useState('A');
  const [newHojaLote, setNewHojaLote] = useState('');
  const [newHojaDesde, setNewHojaDesde] = useState('1');
  const [newHojaHasta, setNewHojaHasta] = useState('40');
  const [newHojaMes, setNewHojaMes] = useState(formatMesRegistro());

  // New Obra form state
  const [newObraNombre, setNewObraNombre] = useState('');
  const [newObraCliente, setNewObraCliente] = useState('');
  const [newObraEstado, setNewObraEstado] = useState<ObraEstado>('PLANIFICACION');
  const [newObraCaratulasInput, setNewObraCaratulasInput] = useState('A, B, C');

  // New Carátula form state
  const [showNewCaratulaForm, setShowNewCaratulaForm] = useState(false);
  const [newCarLetra, setNewCarLetra] = useState('');
  const [newCarTitulo, setNewCarTitulo] = useState('');
  const [newCarPC, setNewCarPC] = useState(true);
  const [newCarEmpalme, setNewCarEmpalme] = useState(false);

  // Manual Pieza form state
  const [newPiezaId, setNewPiezaId] = useState('');
  const [newPiezaDesc, setNewPiezaDesc] = useState('');
  const [newPiezaUt, setNewPiezaUt] = useState('');
  const [newPiezaSoldador, setNewPiezaSoldador] = useState('');
  const [manualNewSoldador, setManualNewSoldador] = useState(false);
  const [newPiezaLote, setNewPiezaLote] = useState('');
  const [newPiezaBatchKey, setNewPiezaBatchKey] = useState('');
  const [editingIdentDraft, setEditingIdentDraft] = useState<{
    id: string;
    value: string;
  } | null>(null);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [piezaSearch, setPiezaSearch] = useState('');
  const [piezaStatusFilter, setPiezaStatusFilter] = useState<
    'TODAS' | 'PENDIENTE' | 'APROBADO' | 'ATENCION'
  >('TODAS');
  const [confirmDeleteObraId, setConfirmDeleteObraId] = useState<string | null>(null);
  const [confirmClearPiezas, setConfirmClearPiezas] = useState(false);
  const [isImportingPdfs, setIsImportingPdfs] = useState(false);
  const [isImportingCroquis, setIsImportingCroquis] = useState(false);
  const [isImportingFolder, setIsImportingFolder] = useState(false);
  const [isDraggingCroquisZone, setIsDraggingCroquisZone] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const obraFileInputRef = useRef<HTMLInputElement>(null);
  const controlFileInputRef = useRef<HTMLInputElement>(null);
  const caratulaCroquisInputRef = useRef<HTMLInputElement>(null);
  const croquisImagesGlobalInputRef = useRef<HTMLInputElement>(null);
  const croquisImagesObraInputRef = useRef<HTMLInputElement>(null);
  const croquisImagesCaratulaInputRef = useRef<HTMLInputElement>(null);
  const folderGlobalInputRef = useRef<HTMLInputElement>(null);
  const folderObraInputRef = useRef<HTMLInputElement>(null);
  const pdfGlobalInputRef = useRef<HTMLInputElement>(null);
  const pdfObraInputRef = useRef<HTMLInputElement>(null);
  const pdfCaratulaInputRef = useRef<HTMLInputElement>(null);
  const obraLogoInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetCaratulaId, setUploadTargetCaratulaId] = useState<string | null>(null);
  const [uploadLogoTargetObraId, setUploadLogoTargetObraId] = useState<string | null>(null);
  const [dragOverObraId, setDragOverObraId] = useState<string | null>(null);

  const selectedObra = obras.find((o) => o.id === selectedObraId) || null;
  const selectedCaratula =
    selectedObra?.caratulas.find((c) => c.id === selectedCaratulaId) || null;

  useEffect(() => {
    if (!selectedObraId) {
      setActiveHojaId(null);
      onHojaPreviewChange?.(false);
    }
  }, [selectedObraId]);

  const setActiveHoja = (hojaId: string | null) => {
    setActiveHojaId(hojaId);
    onHojaPreviewChange?.(Boolean(hojaId));
  };

  const updateObra = (obraId: string, updater: (o: ObraItem) => ObraItem) => {
    onChangeObras(obras.map((o) => (o.id === obraId ? updater(o) : o)));
  };

  const handleCreateObra = (e: React.FormEvent) => {
    e.preventDefault();
    const nombre = newObraNombre.trim().toUpperCase();
    if (!nombre) return;

    const letters = newObraCaratulasInput
      .split(/[,;\s-]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const uniqueLetters = Array.from(new Set(letters.length > 0 ? letters : ['A']));

    const caratulas: CaratulaConfig[] = uniqueLetters.map((letra, idx) => ({
      id: `car-${Date.now()}-${idx}`,
      letra,
      titulo:
        letra === 'A'
          ? 'Cordones con soldadura P.C.'
          : letra === 'B'
          ? 'Empalme a tope de columnas laminadas'
          : `Alcance Carátula ${letra}`,
      cordonesSoldaduraPC: letra !== 'B',
      empalmeATope: letra === 'B',
      croquisPiezaTipo: letra === 'B' ? 'empalme_tope_wah' : 'custom',
      croquisCustomImage: null,
      numeroDetalles: letra === 'B' ? 3 : 4,
      piezas: [],
    }));

    const today = new Date().toLocaleDateString('es-AR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    const created: ObraItem = {
      id: `obra-${Date.now()}`,
      nombre,
      cliente: newObraCliente.trim() || undefined,
      estado: newObraEstado,
      fechaCreacion: today,
      caratulas,
    };

    onChangeObras([created, ...obras]);
    setNewObraNombre('');
    setNewObraCliente('');
    setNewObraEstado('PLANIFICACION');
    setNewObraCaratulasInput('A, B, C');
    setShowNewObraForm(false);
    onNotify(`Obra "${nombre}" creada con ${caratulas.length} carátula(s)`);
  };

  const mergeParsedIntoExistingObra = (existing: ObraItem, parsed: ObraItem): ObraItem =>
    mergeParsedObraStructure(existing, parsed);

  const handleImportObraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsedObra = await parseObraFromFile(file);
      if (parsedObra) {
        const existing = obras.find(
          (o) => o.nombre.trim().toUpperCase() === parsedObra.nombre.trim().toUpperCase()
        );
        let targetId = parsedObra.id;
        if (existing) {
          const merged = mergeParsedIntoExistingObra(existing, parsedObra);
          targetId = merged.id;
          onChangeObras(obras.map((o) => (o.id === existing.id ? merged : o)));
        } else {
          onChangeObras([parsedObra, ...obras]);
        }
        setSelectedCaratulaId(null);
        setSelectedObraId(targetId);
        setObraDetailTab(
          (parsedObra.hojasResumen || []).length > 0 ? 'control' : 'caratulas'
        );
        onNotify(
          `Obra "${parsedObra.nombre}" importada: ${parsedObra.caratulas.length} carátula(s) y ${(parsedObra.hojasResumen || []).length} hoja(s) resumen`
        );
      } else if (file.name.toLowerCase().endsWith('.pdf')) {
        const pdfPlanilla = await parseCinterPdfPlanilla(file, blankReport);
        if (!pdfPlanilla) {
          onNotify('No se pudieron detectar carátulas ni datos válidos en el PDF seleccionado');
        } else {
          const outcome = applyImportedPdfsToObras(obras, [pdfPlanilla]);
          onChangeObras(outcome.updatedObras);
          if (outcome.targetObraId) {
            setSelectedObraId(outcome.targetObraId);
            setObraDetailTab('caratulas');
            setSelectedCaratulaId(outcome.targetCaratulaId || null);
          }
          onNotify(
            pdfPlanilla.identificacionExplicit
              ? `Planilla PDF importada: ${pdfPlanilla.identificacionPieza}`
              : `Carátula ${pdfPlanilla.caratula || 'A'} configurada desde planilla PDF`
          );
        }
      } else {
        onNotify('No se pudieron detectar carátulas en el archivo seleccionado');
      }
    } catch (err) {
      console.error('Error importando obra desde archivo', err);
      onNotify('Error al leer el archivo de obra');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportPdfFiles = async (
    e: React.ChangeEvent<HTMLInputElement>,
    scope?: { fixedObraId?: string; fixedCaratulaId?: string }
  ) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setIsImportingPdfs(true);

    try {
      let workingObras = [...obras];
      let coverCount = 0;
      let coverAddedPiezasCount = 0;
      const createdCoverObras: string[] = [];
      const touchedCoverObraIds = new Set<string>();
      const touchedCoverCarIds = new Set<string>();
      const rawStructures: Array<{
        file: File;
        obra: ObraItem;
        isControl: boolean;
      }> = [];
      const rawPlanillas: ParsedPdfPlanillaResult[] = [];

      for (const f of files) {
        try {
          const coverObra = await parseCaratulaCoverFromPdf(f, { fallbackToFilename: false });
          if (coverObra) {
            rawStructures.push({ file: f, obra: coverObra, isControl: false });
            continue;
          }
          const controlObra = await parseControlSheetFromPdf(f, { fallbackToFilename: false });
          if (controlObra) {
            rawStructures.push({ file: f, obra: controlObra, isControl: true });
            continue;
          }

          const res = await parseCinterPdfPlanilla(f, blankReport);
          if (res) rawPlanillas.push(res);
        } catch (fileErr) {
          console.error(`Error procesando PDF ${f.name}`, fileErr);
        }
      }

      if (rawPlanillas.length === 0 && rawStructures.length === 0) {
        onNotify('No se pudieron leer datos válidos de los archivos PDF seleccionados');
        return;
      }

      const explicitObraNames = new Set<string>();
      for (const s of rawStructures) {
        if (s.obra.nombre.trim()) explicitObraNames.add(s.obra.nombre.trim().toUpperCase());
      }
      for (const p of rawPlanillas) {
        if (p.obra.trim()) explicitObraNames.add(p.obra.trim().toUpperCase());
      }
      const batchSingleObra =
        explicitObraNames.size === 1 ? Array.from(explicitObraNames)[0] : '';

      // Apply control sheets before cover forms so carátula descriptions are preserved
      const orderedStructures = [
        ...rawStructures.filter((s) => s.isControl),
        ...rawStructures.filter((s) => !s.isControl),
      ];

      for (const { file: f, obra: parsedStructure } of orderedStructures) {
        const resolvedNombre =
          parsedStructure.nombre.trim() ||
          batchSingleObra ||
          (scope?.fixedObraId
            ? workingObras.find((o) => o.id === scope.fixedObraId)?.nombre || ''
            : '') ||
          selectedObra?.nombre ||
          f.name.replace(/\.[^.]+$/, '').replace(/_[0-9a-f]{8}$/i, '').replace(/[_-]+/g, ' ').toUpperCase();
        const coverObra: ObraItem = { ...parsedStructure, nombre: resolvedNombre };

        let targetIdx = -1;
        if (scope?.fixedObraId) {
          targetIdx = workingObras.findIndex((o) => o.id === scope.fixedObraId);
        }
        if (targetIdx === -1) {
          targetIdx = workingObras.findIndex(
            (o) => o.nombre.trim().toUpperCase() === coverObra.nombre.trim().toUpperCase()
          );
        }
        if (targetIdx !== -1) {
          const targetObra = workingObras[targetIdx];
          const adjustedCover: ObraItem =
            scope?.fixedCaratulaId && coverObra.caratulas.length === 1
              ? {
                  ...coverObra,
                  caratulas: coverObra.caratulas.map((c) => {
                    const fixedCar = targetObra.caratulas.find(
                      (tc) => tc.id === scope.fixedCaratulaId
                    );
                    return fixedCar ? { ...c, letra: fixedCar.letra } : c;
                  }),
                }
              : coverObra;
          const prevCount = targetObra.caratulas.reduce((acc, c) => acc + c.piezas.length, 0);
          const merged = mergeParsedObraStructure(targetObra, adjustedCover);
          const nextCount = merged.caratulas.reduce((acc, c) => acc + c.piezas.length, 0);
          if (nextCount > prevCount) coverAddedPiezasCount += nextCount - prevCount;
          workingObras[targetIdx] = merged;
          touchedCoverObraIds.add(merged.id);
          for (const pc of adjustedCover.caratulas) {
            const mc = merged.caratulas.find(
              (c) => c.letra.trim().toUpperCase() === pc.letra.trim().toUpperCase()
            );
            if (mc) touchedCoverCarIds.add(mc.id);
          }
        } else {
          workingObras = [coverObra, ...workingObras];
          touchedCoverObraIds.add(coverObra.id);
          coverObra.caratulas.forEach((c) => {
            touchedCoverCarIds.add(c.id);
            coverAddedPiezasCount += c.piezas.length;
          });
          createdCoverObras.push(coverObra.nombre);
        }
        coverCount++;
      }

      const parsed = rawPlanillas.map((p) => ({
        ...p,
        obra: p.obra || batchSingleObra || selectedObra?.nombre || '',
      }));

      const outcome =
        parsed.length > 0
          ? applyImportedPdfsToObras(workingObras, parsed, scope)
          : {
              updatedObras: workingObras,
              addedCount: 0,
              updatedCount: 0,
              configuredCaratulasCount: 0,
              skippedLockedCount: 0,
              createdObras: [],
              createdCaratulas: [],
              targetObraId:
                touchedCoverObraIds.size === 1 ? Array.from(touchedCoverObraIds)[0] : null,
              targetCaratulaId:
                touchedCoverCarIds.size === 1 ? Array.from(touchedCoverCarIds)[0] : null,
            };

      onChangeObras(outcome.updatedObras);

      const finalTargetObraId =
        outcome.targetObraId ||
        (touchedCoverObraIds.size === 1 ? Array.from(touchedCoverObraIds)[0] : null);
      const finalTargetCarId =
        outcome.targetCaratulaId ||
        (touchedCoverCarIds.size === 1 ? Array.from(touchedCoverCarIds)[0] : null);
      const totalAddedPiezas = coverAddedPiezasCount + outcome.addedCount;

      if (!scope?.fixedObraId && finalTargetObraId) {
        setSelectedObraId(finalTargetObraId);
        setObraDetailTab('caratulas');
        if (finalTargetCarId && totalAddedPiezas + outcome.updatedCount > 0) {
          setSelectedCaratulaId(finalTargetCarId);
        } else {
          setSelectedCaratulaId(null);
        }
      } else if (scope?.fixedObraId && !scope?.fixedCaratulaId && finalTargetCarId) {
        if (totalAddedPiezas + outcome.updatedCount > 0) {
          setSelectedCaratulaId(finalTargetCarId);
        }
      }

      const allCreatedObras = Array.from(
        new Set([...createdCoverObras, ...outcome.createdObras])
      );
      const totalProcessed = parsed.length + coverCount;
      const parts: string[] = [];
      if (coverCount > 0) parts.push(`${coverCount} carátula(s)`);
      if (outcome.configuredCaratulasCount > 0) {
        parts.push(`${outcome.configuredCaratulasCount} plantilla(s)`);
      }
      if (totalAddedPiezas > 0) parts.push(`${totalAddedPiezas} pieza(s) agregada(s)`);
      if (outcome.updatedCount > 0) parts.push(`${outcome.updatedCount} actualizada(s)`);
      if (outcome.skippedLockedCount > 0) {
        parts.push(`${outcome.skippedLockedCount} aprobada(s) protegida(s)`);
      }
      if (allCreatedObras.length > 0) {
        parts.push(`Obra creada: ${allCreatedObras.join(', ')}`);
      }
      onNotify(
        `PDFs procesados (${totalProcessed}/${files.length}): ${parts.join(' · ') || 'Sin cambios'}`
      );
    } catch (err) {
      console.error('Error importando lote de PDFs', err);
      onNotify('Error al procesar los archivos PDF');
    } finally {
      setIsImportingPdfs(false);
      e.target.value = '';
    }
  };

  const handleImportControlIntoSelectedObra = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !selectedObra) return;
    try {
      const parsed = await parseObraFromFile(file);
      if (!parsed) {
        onNotify('No se encontraron carátulas ni hojas resumen en el archivo');
      } else {
        const merged = mergeParsedIntoExistingObra(selectedObra, parsed);
        updateObra(selectedObra.id, () => merged);
        onNotify(
          `Control actualizado desde ${file.name}: ${merged.caratulas.length} carátula(s) y ${(merged.hojasResumen || []).length} hoja(s) resumen`
        );
      }
    } catch (err) {
      console.error('Error importando control de obra', err);
      onNotify('Error al leer el archivo seleccionado');
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteObra = (obraId: string) => {
    onChangeObras(obras.filter((o) => o.id !== obraId));
    if (selectedObraId === obraId) {
      setSelectedObraId(null);
      setSelectedCaratulaId(null);
    }
    setConfirmDeleteObraId(null);
    onNotify('Obra eliminada');
  };

  const handleCreateCaratula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObra) return;
    const nextDefaultLetter = String.fromCharCode(65 + selectedObra.caratulas.length);
    const letra = (newCarLetra.trim() || nextDefaultLetter).toUpperCase();
    const titulo = newCarTitulo.trim() || `Alcance Carátula ${letra}`;

    const newCar: CaratulaConfig = {
      id: `car-${Date.now()}`,
      letra,
      titulo,
      cordonesSoldaduraPC: newCarPC,
      empalmeATope: newCarEmpalme,
      croquisPiezaTipo: newCarEmpalme ? 'empalme_tope_wah' : 'custom',
      croquisCustomImage: null,
      numeroDetalles: newCarEmpalme ? 3 : 4,
      piezas: [],
    };

    updateObra(selectedObra.id, (o) => ({
      ...o,
      caratulas: [...o.caratulas, newCar].sort((a, b) =>
        a.letra.trim().toUpperCase().localeCompare(b.letra.trim().toUpperCase(), 'es', {
          numeric: true,
        })
      ),
    }));

    setNewCarLetra('');
    setNewCarTitulo('');
    setNewCarPC(true);
    setNewCarEmpalme(false);
    setShowNewCaratulaForm(false);
    onNotify(`Carátula ${letra} agregada a ${selectedObra.nombre}`);
  };

  const handleUpdateCaratula = (
    obraId: string,
    caratulaId: string,
    patch: Partial<CaratulaConfig>
  ) => {
    updateObra(obraId, (o) => ({
      ...o,
      caratulas: o.caratulas.map((c) => (c.id === caratulaId ? { ...c, ...patch } : c)),
    }));
  };

  const handleUpdateCaratulaAndReconcileHojas = (
    obraId: string,
    caratulaId: string,
    patch: Partial<CaratulaConfig>
  ) => {
    updateObra(obraId, (o) => {
      const nextCaratulas = o.caratulas.map((c) => {
        if (c.id !== caratulaId) return c;
        const nextEmpalme = patch.empalmeATope ?? c.empalmeATope;
        const autoCroquis =
          'empalmeATope' in patch && !('croquisPiezaTipo' in patch) && !c.croquisCustomImage
            ? {
                croquisPiezaTipo: (nextEmpalme
                  ? 'empalme_tope_wah'
                  : 'custom') as ReportData['croquisPiezaTipo'],
              }
            : {};
        return { ...c, ...patch, ...autoCroquis };
      });
      const updatedCar = nextCaratulas.find((c) => c.id === caratulaId);
      return {
        ...o,
        caratulas: nextCaratulas,
        hojasResumen: updatedCar
          ? reconcileCaratulaHojasResumen(o, updatedCar)
          : o.hojasResumen,
      };
    });
  };

  const handleDeleteCaratula = (obraId: string, caratulaId: string) => {
    updateObra(obraId, (o) => ({
      ...o,
      caratulas: o.caratulas.filter((c) => c.id !== caratulaId),
    }));
    if (selectedCaratulaId === caratulaId) {
      setSelectedCaratulaId(null);
    }
    onNotify('Carátula eliminada');
  };

  const handleCaratulaCroquisFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedObra || !uploadTargetCaratulaId) return;
    try {
      const { imageDataUrl, metadataPatch } = await readCroquisFileWithMetadata(
        file,
        blankReport
      );
      if (imageDataUrl) {
        handleUpdateCaratula(selectedObra.id, uploadTargetCaratulaId, {
          croquisPiezaTipo: 'custom',
          croquisCustomImage: imageDataUrl,
          ...(metadataPatch.numeroDetalles
            ? { numeroDetalles: metadataPatch.numeroDetalles }
            : {}),
        });
        onNotify('Croquis base asignado a la carátula');
      }
    } catch (err) {
      console.error('Error cargando croquis de carátula', err);
      onNotify('No se pudo leer el archivo de croquis');
    } finally {
      e.target.value = '';
      setUploadTargetCaratulaId(null);
    }
  };

  const handleImportCroquisImages = async (
    rawFiles: File[],
    scope?: {
      fixedObraId?: string;
      fixedCaratulaId?: string;
      fallbackObraNombre?: string;
      fallbackCaratulaLetra?: string;
    }
  ) => {
    if (rawFiles.length === 0) return;
    const imageFiles = rawFiles.filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      onNotify(
        'Seleccione imágenes (PNG, JPG, WebP) nombradas como OBRA-CARATULA-CODIGO-CANT (ej. PAE-A-C76522-4)'
      );
      return;
    }

    setIsImportingCroquis(true);
    try {
      const parsedItems: Array<{
        meta: ParsedCroquisImageMeta;
        imageDataUrl: string;
        metadataPatch?: Partial<ReportData>;
      }> = [];
      const invalidNames: string[] = [];

      const fbObra = scope?.fallbackObraNombre ?? selectedObra?.nombre ?? '';
      const fbCar =
        scope?.fallbackCaratulaLetra ??
        selectedCaratula?.letra ??
        selectedObra?.caratulas[0]?.letra ??
        'A';

      for (const file of imageFiles) {
        const meta = parseCroquisImageFilename(file.name, fbObra, fbCar);
        if (!meta) {
          invalidNames.push(file.name);
          continue;
        }
        try {
          const { imageDataUrl, metadataPatch } = await readCroquisFileWithMetadata(
            file,
            blankReport
          );
          if (imageDataUrl) {
            parsedItems.push({ meta, imageDataUrl, metadataPatch });
          }
        } catch (fileErr) {
          console.error(`Error leyendo croquis ${file.name}`, fileErr);
        }
      }

      if (parsedItems.length === 0) {
        onNotify(
          invalidNames.length > 0
            ? `No se pudo interpretar el formato en: ${invalidNames.join(', ')}`
            : 'No se pudieron leer las imágenes de croquis seleccionadas'
        );
        return;
      }

      const outcome = applyImportedCroquisImagesToObras(
        obras,
        parsedItems,
        blankReport,
        scope
      );
      onChangeObras(outcome.updatedObras);

      if (!scope?.fixedObraId && outcome.targetObraId) {
        setSelectedObraId(outcome.targetObraId);
        setObraDetailTab('caratulas');
        if (outcome.targetCaratulaId) {
          setSelectedCaratulaId(outcome.targetCaratulaId);
        } else {
          setSelectedCaratulaId(null);
        }
      } else if (scope?.fixedObraId && !scope?.fixedCaratulaId && outcome.targetCaratulaId) {
        setSelectedCaratulaId(outcome.targetCaratulaId);
      }

      const parts: string[] = [];
      if (outcome.addedCount > 0) parts.push(`${outcome.addedCount} pieza(s) agregada(s)`);
      if (outcome.updatedCount > 0)
        parts.push(`${outcome.updatedCount} croquis actualizado(s)`);
      if (outcome.skippedLockedCount > 0) {
        parts.push(`${outcome.skippedLockedCount} aprobada(s) protegida(s)`);
      }
      if (outcome.createdObras.length > 0) {
        parts.push(`Obra creada: ${outcome.createdObras.join(', ')}`);
      }
      if (outcome.createdCaratulas.length > 0) {
        parts.push(`Carátula(s): ${outcome.createdCaratulas.join(', ')}`);
      }
      onNotify(
        `Croquis procesados (${parsedItems.length} img): ${parts.join(' · ') || 'Sin cambios'}`
      );
    } catch (err) {
      console.error('Error importando lote de croquis por imagen', err);
      onNotify('Error al procesar las imágenes de croquis');
    } finally {
      setIsImportingCroquis(false);
    }
  };

  const handleImportFolderFiles = async (
    rawItems: FolderFileItem[],
    scope?: {
      fixedObraId?: string;
      fixedCaratulaId?: string;
      fallbackObraNombre?: string;
      fallbackCaratulaLetra?: string;
    }
  ) => {
    const validItems = rawItems.filter(({ file, relativePath }) => {
      const name = file.name || '';
      if (!name || name.startsWith('.')) return false;
      if (/^(thumbs\.db|desktop\.ini)$/i.test(name)) return false;
      if (relativePath.includes('__MACOSX/')) return false;
      return true;
    });

    if (validItems.length === 0) {
      onNotify('La carpeta seleccionada no contiene archivos compatibles');
      return;
    }

    setIsImportingFolder(true);
    try {
      let workingObras = [...obras];
      const touchedObraIds = new Set<string>();
      const touchedCaratulaIds = new Set<string>();
      const createdObras: string[] = [];
      const createdCaratulas: string[] = [];
      const subtreeObraNames = new Map<string, Set<string>>();

      let addedPiezasCount = 0;
      let updatedPiezasCount = 0;
      let configuredCaratulasCount = 0;
      let skippedLockedCount = 0;
      let baseCaratulaCroquisCount = 0;
      let logosAssignedCount = 0;

      const rawStructureItems: Array<{
        file: File;
        parsedObra: ObraItem;
        isControlSheet: boolean;
        folderCtx: ReturnType<typeof inferFolderContextFromPath>;
      }> = [];
      const rawPdfItems: Array<{
        pdfRes: ParsedPdfPlanillaResult;
        folderCtx: ReturnType<typeof inferFolderContextFromPath>;
      }> = [];
      const rawCroquisItems: Array<{
        meta: ParsedCroquisImageMeta;
        imageDataUrl: string;
        metadataPatch?: Partial<ReportData>;
        folderCtx: ReturnType<typeof inferFolderContextFromPath>;
      }> = [];
      const rawBaseCarItems: Array<{
        obraNombre: string;
        obraExplicit: boolean;
        caratulaLetra: string;
        imageDataUrl: string;
        numeroDetalles?: number;
        folderCtx: ReturnType<typeof inferFolderContextFromPath>;
      }> = [];
      const logoItems: Array<{
        meta: ParsedLogoMeta;
        logoDataUrl: string;
        folderCtx: ReturnType<typeof inferFolderContextFromPath>;
      }> = [];

      const today = new Date().toLocaleDateString('es-AR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });

      const isImageFile = (f: File) =>
        f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(f.name);
      const isPdfFile = (f: File) =>
        f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      const isSpreadsheetFile = (f: File) => /\.(xlsx?|csv|tsv)$/i.test(f.name);

      const recordSubtreeObra = (subtreeKey: string, obraName: string) => {
        if (!subtreeKey || !obraName) return;
        const set = subtreeObraNames.get(subtreeKey) || new Set<string>();
        set.add(obraName.trim().toUpperCase());
        subtreeObraNames.set(subtreeKey, set);
      };

      // 1. Parse all files first without committing so single-obra files propagate to companion files
      for (const { file, relativePath } of validItems) {
        const folderCtx = inferFolderContextFromPath(relativePath);
        const fbObra =
          scope?.fallbackObraNombre ||
          folderCtx.folderObra ||
          selectedObra?.nombre ||
          '';
        const fbCar =
          scope?.fallbackCaratulaLetra ||
          folderCtx.folderCaratula ||
          selectedCaratula?.letra ||
          selectedObra?.caratulas[0]?.letra ||
          'A';

        if (isSpreadsheetFile(file)) {
          try {
            const parsedObra = await parseObraFromFile(file, { fallbackToFilename: false });
            if (parsedObra) {
              rawStructureItems.push({
                file,
                parsedObra,
                isControlSheet: true,
                folderCtx,
              });
            }
          } catch (err) {
            console.error(`Error leyendo planilla de obra ${file.name}`, err);
          }
          continue;
        }

        if (isImageFile(file)) {
          const logoMeta = parseLogoFilename(file.name);
          if (logoMeta) {
            try {
              const logoDataUrl = await readClientLogoFileAsDataUrl(file);
              logoItems.push({ meta: logoMeta, logoDataUrl, folderCtx });
            } catch (err) {
              console.error(`Error leyendo logo ${file.name}`, err);
            }
            continue;
          }

          const baseCarMeta = parseCaratulaBaseImageFilename(file.name, fbObra);
          if (baseCarMeta) {
            try {
              const { imageDataUrl, metadataPatch } = await readCroquisFileWithMetadata(
                file,
                blankReport
              );
              if (imageDataUrl) {
                rawBaseCarItems.push({
                  ...baseCarMeta,
                  imageDataUrl,
                  numeroDetalles: metadataPatch.numeroDetalles,
                  folderCtx,
                });
              }
            } catch (err) {
              console.error(`Error leyendo carátula base ${file.name}`, err);
            }
            continue;
          }

          const croquisMeta = parseCroquisImageFilename(file.name, fbObra, fbCar);
          if (croquisMeta) {
            try {
              const { imageDataUrl, metadataPatch } = await readCroquisFileWithMetadata(
                file,
                blankReport
              );
              if (imageDataUrl) {
                rawCroquisItems.push({ meta: croquisMeta, imageDataUrl, metadataPatch, folderCtx });
              }
            } catch (err) {
              console.error(`Error leyendo croquis ${file.name}`, err);
            }
          }
          continue;
        }

        if (isPdfFile(file)) {
          try {
            const coverObra = await parseCaratulaCoverFromPdf(file, { fallbackToFilename: false });
            if (coverObra) {
              rawStructureItems.push({
                file,
                parsedObra: coverObra,
                isControlSheet: false,
                folderCtx,
              });
              continue;
            }
            const controlPdfObra = await parseControlSheetFromPdf(file, {
              fallbackToFilename: false,
            });
            if (controlPdfObra) {
              rawStructureItems.push({
                file,
                parsedObra: controlPdfObra,
                isControlSheet: true,
                folderCtx,
              });
              continue;
            }
          } catch (err) {
            console.error(`Error leyendo carátula PDF ${file.name}`, err);
          }

          const baseCarMeta = parseCaratulaBaseImageFilename(file.name, fbObra);
          if (baseCarMeta) {
            try {
              const { imageDataUrl, metadataPatch } = await readCroquisFileWithMetadata(
                file,
                blankReport
              );
              if (imageDataUrl) {
                rawBaseCarItems.push({
                  ...baseCarMeta,
                  imageDataUrl,
                  numeroDetalles: metadataPatch.numeroDetalles,
                  folderCtx,
                });
              }
            } catch (err) {
              console.error(`Error leyendo PDF de carátula ${file.name}`, err);
            }
            continue;
          }

          try {
            const pdfRes = await parseCinterPdfPlanilla(file, blankReport);
            if (pdfRes) {
              rawPdfItems.push({ pdfRes, folderCtx });
              continue;
            }
          } catch (err) {
            console.error(`Error leyendo planilla PDF ${file.name}`, err);
          }

          // Fallback: PDF could be a 1-page croquis named obra-caratula-codigo-cant.pdf
          const croquisPdfMeta = parseCroquisImageFilename(file.name, fbObra, fbCar);
          if (croquisPdfMeta) {
            try {
              const { imageDataUrl, metadataPatch } = await readCroquisFileWithMetadata(
                file,
                blankReport
              );
              if (imageDataUrl) {
                rawCroquisItems.push({
                  meta: croquisPdfMeta,
                  imageDataUrl,
                  metadataPatch,
                  folderCtx,
                });
              }
            } catch (err) {
              console.error(`Error leyendo croquis PDF ${file.name}`, err);
            }
          }
        }
      }

      // Compute folder-wide / single-explicit Obra context
      const explicitObraNames = new Set<string>();
      const folderObraNames = new Set<string>();
      for (const { relativePath } of validItems) {
        const ctx = inferFolderContextFromPath(relativePath);
        if (ctx.folderObra) folderObraNames.add(ctx.folderObra);
      }
      for (const item of rawStructureItems) {
        const n = item.parsedObra.nombre.trim().toUpperCase();
        if (n && n !== 'OBRA IMPORTADA') explicitObraNames.add(n);
      }
      for (const item of rawPdfItems) {
        const n = (item.pdfRes.obra || '').trim().toUpperCase();
        if (n && n !== 'OBRA IMPORTADA') explicitObraNames.add(n);
      }
      for (const item of rawCroquisItems) {
        if (item.meta.obraExplicit && item.meta.obraNombre) {
          explicitObraNames.add(item.meta.obraNombre.trim().toUpperCase());
        }
      }
      for (const item of rawBaseCarItems) {
        if (item.obraExplicit && item.obraNombre) {
          explicitObraNames.add(item.obraNombre.trim().toUpperCase());
        }
      }
      for (const item of logoItems) {
        if (item.meta.explicitObraNombre) {
          explicitObraNames.add(item.meta.explicitObraNombre.trim().toUpperCase());
        }
      }

      const fixedObraNombre = scope?.fixedObraId
        ? workingObras.find((o) => o.id === scope.fixedObraId)?.nombre || ''
        : '';
      const singleExplicitObra =
        explicitObraNames.size === 1 ? Array.from(explicitObraNames)[0] : '';
      const singleFolderObra =
        folderObraNames.size === 1 ? Array.from(folderObraNames)[0] : '';

      const resolveBatchFallbackObra = (
        folderCtx: ReturnType<typeof inferFolderContextFromPath>,
        filenameFallback = ''
      ): string => {
        if (scope?.fallbackObraNombre) return scope.fallbackObraNombre;
        if (fixedObraNombre) return fixedObraNombre;
        // When only one explicit Obra exists in a single folder (or flat file drop), prefer it over generic folder names
        if (folderObraNames.size <= 1 && singleExplicitObra) return singleExplicitObra;
        if (folderCtx.folderObra) return folderCtx.folderObra;
        if (singleExplicitObra) return singleExplicitObra;
        if (singleFolderObra) return singleFolderObra;
        if (selectedObra?.nombre) return selectedObra.nombre;
        return filenameFallback;
      };

      // 2a. Apply Control Sheets FIRST, then Cover forms (so Carátula descriptions from the control sheet lead)
      const orderedStructures = [
        ...rawStructureItems.filter((s) => s.isControlSheet),
        ...rawStructureItems.filter((s) => !s.isControlSheet),
      ];

      for (const { file, parsedObra, isControlSheet, folderCtx } of orderedStructures) {
        const stemFallback = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/_[0-9a-f]{8}$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim()
          .toUpperCase();
        const explicitName =
          parsedObra.nombre && parsedObra.nombre !== 'OBRA IMPORTADA'
            ? parsedObra.nombre.trim().toUpperCase()
            : '';
        const resolvedName =
          explicitName || resolveBatchFallbackObra(folderCtx, stemFallback) || 'OBRA IMPORTADA';
        const normalizedStruct: ObraItem = { ...parsedObra, nombre: resolvedName };

        let targetIdx = -1;
        if (scope?.fixedObraId) {
          targetIdx = workingObras.findIndex((o) => o.id === scope.fixedObraId);
        }
        if (targetIdx === -1) {
          targetIdx = workingObras.findIndex(
            (o) => o.nombre.trim().toUpperCase() === normalizedStruct.nombre.trim().toUpperCase()
          );
        }

        if (targetIdx !== -1) {
          const prevLetters = new Set(
            workingObras[targetIdx].caratulas.map((c) => c.letra.trim().toUpperCase())
          );
          const prevCount = workingObras[targetIdx].caratulas.reduce(
            (acc, c) => acc + c.piezas.length,
            0
          );
          const merged = mergeParsedObraStructure(workingObras[targetIdx], normalizedStruct);
          const nextCount = merged.caratulas.reduce((acc, c) => acc + c.piezas.length, 0);
          if (nextCount > prevCount) {
            addedPiezasCount += nextCount - prevCount;
          }
          workingObras[targetIdx] = merged;
          touchedObraIds.add(merged.id);
          for (const pc of normalizedStruct.caratulas) {
            const pLetter = pc.letra.trim().toUpperCase();
            const mc = merged.caratulas.find((c) => c.letra.trim().toUpperCase() === pLetter);
            if (mc) touchedCaratulaIds.add(mc.id);
            if (!prevLetters.has(pLetter)) {
              createdCaratulas.push(`${merged.nombre}-${pLetter}`);
            }
          }
          if (!isControlSheet) configuredCaratulasCount++;
          recordSubtreeObra(folderCtx.parentSubtreeKey, merged.nombre);
        } else {
          workingObras = [normalizedStruct, ...workingObras];
          touchedObraIds.add(normalizedStruct.id);
          createdObras.push(normalizedStruct.nombre);
          for (const pc of normalizedStruct.caratulas) {
            touchedCaratulaIds.add(pc.id);
            addedPiezasCount += pc.piezas.length;
            createdCaratulas.push(`${normalizedStruct.nombre}-${pc.letra.trim().toUpperCase()}`);
          }
          if (!isControlSheet) configuredCaratulasCount++;
          recordSubtreeObra(folderCtx.parentSubtreeKey, normalizedStruct.nombre);
        }
      }

      // 2b. Apply parsed Planilla PDFs
      const parsedPdfs: ParsedPdfPlanillaResult[] = rawPdfItems.map(({ pdfRes, folderCtx }) => {
        const fbCar =
          scope?.fallbackCaratulaLetra ||
          folderCtx.folderCaratula ||
          selectedCaratula?.letra ||
          selectedObra?.caratulas[0]?.letra ||
          'A';
        const resolvedObra = pdfRes.obra || resolveBatchFallbackObra(folderCtx, '');
        if (resolvedObra) {
          recordSubtreeObra(folderCtx.parentSubtreeKey, resolvedObra);
        }
        return {
          ...pdfRes,
          obra: resolvedObra,
          caratula: pdfRes.caratula || fbCar,
        };
      });

      if (parsedPdfs.length > 0) {
        const pdfOutcome = applyImportedPdfsToObras(workingObras, parsedPdfs, scope);
        workingObras = pdfOutcome.updatedObras;
        addedPiezasCount += pdfOutcome.addedCount;
        updatedPiezasCount += pdfOutcome.updatedCount;
        configuredCaratulasCount += pdfOutcome.configuredCaratulasCount;
        skippedLockedCount += pdfOutcome.skippedLockedCount;
        createdObras.push(...pdfOutcome.createdObras);
        createdCaratulas.push(...pdfOutcome.createdCaratulas);
        if (pdfOutcome.targetObraId) touchedObraIds.add(pdfOutcome.targetObraId);
        if (pdfOutcome.targetCaratulaId) touchedCaratulaIds.add(pdfOutcome.targetCaratulaId);
        for (const p of parsedPdfs) {
          const match = workingObras.find(
            (o) => o.nombre.trim().toUpperCase() === (p.obra || '').trim().toUpperCase()
          );
          if (match) {
            touchedObraIds.add(match.id);
            const mc = match.caratulas.find(
              (c) => c.letra.trim().toUpperCase() === (p.caratula || '').trim().toUpperCase()
            );
            if (mc) touchedCaratulaIds.add(mc.id);
          }
        }
      }

      // 3. Apply parsed Croquis images (and 1-page croquis PDFs)
      const parsedCroquisImages = rawCroquisItems.map(
        ({ meta, imageDataUrl, metadataPatch, folderCtx }) => {
          const resolvedObra = meta.obraExplicit
            ? meta.obraNombre
            : resolveBatchFallbackObra(folderCtx, meta.obraNombre) || meta.obraNombre;
          if (resolvedObra) {
            recordSubtreeObra(folderCtx.parentSubtreeKey, resolvedObra);
          }
          return {
            meta: { ...meta, obraNombre: resolvedObra },
            imageDataUrl,
            metadataPatch,
          };
        }
      );

      if (parsedCroquisImages.length > 0) {
        const croquisOutcome = applyImportedCroquisImagesToObras(
          workingObras,
          parsedCroquisImages,
          blankReport,
          scope
        );
        workingObras = croquisOutcome.updatedObras;
        addedPiezasCount += croquisOutcome.addedCount;
        updatedPiezasCount += croquisOutcome.updatedCount;
        skippedLockedCount += croquisOutcome.skippedLockedCount;
        createdObras.push(...croquisOutcome.createdObras);
        createdCaratulas.push(...croquisOutcome.createdCaratulas);
        if (croquisOutcome.targetObraId) touchedObraIds.add(croquisOutcome.targetObraId);
        if (croquisOutcome.targetCaratulaId) touchedCaratulaIds.add(croquisOutcome.targetCaratulaId);
        for (const item of parsedCroquisImages) {
          const match = workingObras.find(
            (o) =>
              o.nombre.trim().toUpperCase() ===
              (item.meta.obraNombre || '').trim().toUpperCase()
          );
          if (match) touchedObraIds.add(match.id);
        }
      }

      // 4. Apply explicit base carátula croquis (e.g. caratula-A.png / plano-B.pdf)
      const caratulaBaseItems = rawBaseCarItems.map(({ folderCtx, ...rest }) => {
        const resolvedObra = rest.obraExplicit
          ? rest.obraNombre
          : resolveBatchFallbackObra(folderCtx, rest.obraNombre) || rest.obraNombre;
        if (resolvedObra) {
          recordSubtreeObra(folderCtx.parentSubtreeKey, resolvedObra);
        }
        return { ...rest, obraNombre: resolvedObra };
      });
      for (const baseCar of caratulaBaseItems) {
        let obraIdx = -1;
        if (scope?.fixedObraId && !baseCar.obraExplicit) {
          obraIdx = workingObras.findIndex((o) => o.id === scope.fixedObraId);
        }
        if (obraIdx === -1 && baseCar.obraNombre) {
          obraIdx = workingObras.findIndex(
            (o) => o.nombre.trim().toUpperCase() === baseCar.obraNombre.trim().toUpperCase()
          );
        }
        if (obraIdx === -1 && touchedObraIds.size === 1) {
          const onlyId = Array.from(touchedObraIds)[0];
          obraIdx = workingObras.findIndex((o) => o.id === onlyId);
        }
        if (obraIdx === -1) {
          const obraName = baseCar.obraNombre || 'OBRA IMPORTADA';
          const newObra: ObraItem = {
            id: `obra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            nombre: obraName,
            estado: 'EN_PROCESO',
            fechaCreacion: today,
            caratulas: [],
            hojasResumen: [],
          };
          workingObras = [newObra, ...workingObras];
          obraIdx = 0;
          createdObras.push(obraName);
        }

        const targetObra = workingObras[obraIdx];
        touchedObraIds.add(targetObra.id);
        const nextCaratulas = [...targetObra.caratulas];
        let carIdx = nextCaratulas.findIndex(
          (c) => c.letra.trim().toUpperCase() === baseCar.caratulaLetra
        );
        if (carIdx === -1) {
          const newCar: CaratulaConfig = {
            id: `car-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            letra: baseCar.caratulaLetra,
            titulo: `Alcance Carátula ${baseCar.caratulaLetra}`,
            cordonesSoldaduraPC: false,
            empalmeATope: false,
            croquisPiezaTipo: 'custom',
            croquisCustomImage: baseCar.imageDataUrl,
            numeroDetalles: baseCar.numeroDetalles ?? 4,
            piezas: [],
          };
          nextCaratulas.push(newCar);
          nextCaratulas.sort((a, b) =>
            a.letra.trim().toUpperCase().localeCompare(b.letra.trim().toUpperCase(), 'es', {
              numeric: true,
            })
          );
          carIdx = nextCaratulas.findIndex((c) => c.id === newCar.id);
          createdCaratulas.push(`${targetObra.nombre}-${baseCar.caratulaLetra}`);
        } else {
          nextCaratulas[carIdx] = {
            ...nextCaratulas[carIdx],
            croquisPiezaTipo: 'custom',
            croquisCustomImage: baseCar.imageDataUrl,
            ...(baseCar.numeroDetalles ? { numeroDetalles: baseCar.numeroDetalles } : {}),
          };
        }
        touchedCaratulaIds.add(nextCaratulas[carIdx].id);
        workingObras[obraIdx] = { ...targetObra, caratulas: nextCaratulas };
        baseCaratulaCroquisCount++;
      }

      // 5. Automatically assign recognized "logo" files to their corresponding Obra
      for (const { meta, logoDataUrl, folderCtx } of logoItems) {
        let obraIdx = -1;

        if (meta.explicitObraNombre) {
          obraIdx = workingObras.findIndex(
            (o) => o.nombre.trim().toUpperCase() === meta.explicitObraNombre
          );
          if (obraIdx === -1) {
            const newObra: ObraItem = {
              id: `obra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              nombre: meta.explicitObraNombre,
              estado: 'PLANIFICACION',
              fechaCreacion: today,
              clienteLogo: logoDataUrl,
              caratulas: [],
              hojasResumen: [],
            };
            workingObras = [newObra, ...workingObras];
            touchedObraIds.add(newObra.id);
            createdObras.push(newObra.nombre);
            logosAssignedCount++;
            continue;
          }
        }

        if (obraIdx === -1 && scope?.fixedObraId) {
          obraIdx = workingObras.findIndex((o) => o.id === scope.fixedObraId);
        }

        if (obraIdx === -1 && folderCtx.folderObra) {
          obraIdx = workingObras.findIndex(
            (o) => o.nombre.trim().toUpperCase() === folderCtx.folderObra
          );
        }

        if (obraIdx === -1 && folderCtx.parentSubtreeKey) {
          const siblingObras = subtreeObraNames.get(folderCtx.parentSubtreeKey);
          if (siblingObras && siblingObras.size === 1) {
            const siblingName = Array.from(siblingObras)[0];
            obraIdx = workingObras.findIndex(
              (o) => o.nombre.trim().toUpperCase() === siblingName
            );
          }
        }

        if (obraIdx === -1 && touchedObraIds.size === 1) {
          const onlyId = Array.from(touchedObraIds)[0];
          obraIdx = workingObras.findIndex((o) => o.id === onlyId);
        }

        if (obraIdx === -1 && folderCtx.folderObra) {
          const newObra: ObraItem = {
            id: `obra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            nombre: folderCtx.folderObra,
            estado: 'PLANIFICACION',
            fechaCreacion: today,
            clienteLogo: logoDataUrl,
            caratulas: [],
            hojasResumen: [],
          };
          workingObras = [newObra, ...workingObras];
          touchedObraIds.add(newObra.id);
          createdObras.push(newObra.nombre);
          logosAssignedCount++;
          continue;
        }

        if (obraIdx !== -1) {
          workingObras[obraIdx] = {
            ...workingObras[obraIdx],
            clienteLogo: logoDataUrl,
          };
          touchedObraIds.add(workingObras[obraIdx].id);
          logosAssignedCount++;
        }
      }

      const uniqueCreatedObras = Array.from(new Set(createdObras));
      const uniqueCreatedCaratulas = Array.from(new Set(createdCaratulas));

      if (
        addedPiezasCount === 0 &&
        updatedPiezasCount === 0 &&
        configuredCaratulasCount === 0 &&
        skippedLockedCount === 0 &&
        baseCaratulaCroquisCount === 0 &&
        logosAssignedCount === 0 &&
        uniqueCreatedObras.length === 0 &&
        uniqueCreatedCaratulas.length === 0 &&
        touchedObraIds.size === 0
      ) {
        onNotify(
          'No se reconocieron croquis (obra-caratula-codigo-cant), carátulas, PDFs ni archivo "logo" en la carpeta'
        );
        return;
      }

      onChangeObras(workingObras);

      // Navigate into the Obra if only one Obra was affected (otherwise remain on Nivel 1 showing all Obras)
      if (!scope?.fixedObraId && touchedObraIds.size === 1) {
        const onlyObraId = Array.from(touchedObraIds)[0];
        setSelectedObraId(onlyObraId);
        setObraDetailTab('caratulas');
        if (touchedCaratulaIds.size === 1 && addedPiezasCount + updatedPiezasCount > 0) {
          setSelectedCaratulaId(Array.from(touchedCaratulaIds)[0]);
        } else {
          setSelectedCaratulaId(null);
        }
      } else if (
        scope?.fixedObraId &&
        !scope?.fixedCaratulaId &&
        touchedCaratulaIds.size === 1 &&
        addedPiezasCount + updatedPiezasCount > 0
      ) {
        setSelectedCaratulaId(Array.from(touchedCaratulaIds)[0]);
      }

      const summaryParts: string[] = [];
      if (uniqueCreatedObras.length > 0) {
        summaryParts.push(`${uniqueCreatedObras.length} obra(s) creada(s)`);
      }
      if (uniqueCreatedCaratulas.length > 0) {
        summaryParts.push(`${uniqueCreatedCaratulas.length} carátula(s)`);
      }
      if (configuredCaratulasCount > 0) {
        summaryParts.push(`${configuredCaratulasCount} plantilla(s)/carátula(s)`);
      }
      if (addedPiezasCount > 0) {
        summaryParts.push(`${addedPiezasCount} pieza(s) agregada(s)`);
      }
      if (updatedPiezasCount > 0) {
        summaryParts.push(`${updatedPiezasCount} croquis actualizado(s)`);
      }
      if (skippedLockedCount > 0) {
        summaryParts.push(`${skippedLockedCount} aprobada(s) protegida(s)`);
      }
      if (baseCaratulaCroquisCount > 0) {
        summaryParts.push(`${baseCaratulaCroquisCount} plano(s) de carátula`);
      }
      if (logosAssignedCount > 0) {
        summaryParts.push(`${logosAssignedCount} logo(s) ubicado(s)`);
      }
      onNotify(`Carpeta procesada: ${summaryParts.join(' · ') || 'Datos actualizados'}`);
    } catch (err) {
      console.error('Error importando carpeta completa', err);
      onNotify('Error al procesar los archivos de la carpeta seleccionada');
    } finally {
      setIsImportingFolder(false);
    }
  };

  const handleAssignObraLogo = async (obraId: string, file: File) => {
    try {
      const logoDataUrl = await readClientLogoFileAsDataUrl(file);
      updateObra(obraId, (o) => ({ ...o, clienteLogo: logoDataUrl }));
      onNotify('Logo del cliente actualizado');
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el archivo como logo (use PNG, JPG, WebP o SVG)'
      );
    }
  };

  const handleObraLogoInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = uploadLogoTargetObraId;
    e.target.value = '';
    setUploadLogoTargetObraId(null);
    if (!file || !targetId) return;
    await handleAssignObraLogo(targetId, file);
  };

  const getNextUtNumber = (caratula: CaratulaConfig): number =>
    getNextUtForCaratula(caratula, selectedObra || undefined);

  const computeMaxUtWithList = (caratula: CaratulaConfig, piezas: PiezaItem[]): number | undefined => {
    const maxEvalUt = piezas
      .filter(isPiezaEvaluada)
      .map((p) => parseInt(p.ensayoNumero, 10))
      .filter((n) => !isNaN(n))
      .reduce((acc, n) => Math.max(acc, n), 0);
    const combined = Math.max(caratula.ultimoEnsayoRegistrado || 0, maxEvalUt);
    return combined > 0 ? combined : caratula.ultimoEnsayoRegistrado === 0 ? 0 : undefined;
  };

  const handleAddPiezaManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObra || !selectedCaratula) return;
    const ident = newPiezaId.trim();
    if (!ident) return;

    const variantEntries = Object.entries(selectedCaratula.templateVariants || {});
    const resolvedBatchKey =
      newPiezaBatchKey ||
      (variantEntries.length === 1 ? variantEntries[0][0] : '') ||
      undefined;
    const variantTpl = resolvedBatchKey
      ? selectedCaratula.templateVariants?.[resolvedBatchKey]
      : undefined;

    const explicitUt = newPiezaUt.trim();
    const newPieza: PiezaItem = {
      id: `pieza-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      identificacion: ident,
      descripcion: newPiezaDesc.trim() || selectedCaratula.titulo,
      ensayoNumero: explicitUt,
      soldadorCuno: newPiezaSoldador.trim() || undefined,
      lote: newPiezaLote.trim() || variantTpl?.lote || undefined,
      ...(resolvedBatchKey ? { batchKey: resolvedBatchKey } : {}),
    };

    const nextPiezas = sortPiezasForCaratula([...selectedCaratula.piezas, newPieza]);
    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: nextPiezas,
      ultimoEnsayoRegistrado: computeMaxUtWithList(selectedCaratula, nextPiezas),
    });

    setNewPiezaId('');
    setNewPiezaDesc('');
    setNewPiezaUt('');
    setNewPiezaSoldador('');
    setNewPiezaBatchKey('');
    setManualNewSoldador(false);
    onNotify(
      explicitUt
        ? `Pieza "${ident}" agregada (UT Nº ${explicitUt})`
        : `Pieza "${ident}" agregada como pendiente (se asignará UT Nº al controlar)`
    );
  };

  const handleImportPiezasFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedObra || !selectedCaratula) return;
    try {
      const imported = await parsePiezasFromFile(
        file,
        selectedCaratula.titulo,
        getNextUtNumber(selectedCaratula)
      );
      if (imported.length === 0) {
        onNotify('No se encontraron piezas válidas en el archivo');
      } else {
        const nextPiezas = sortPiezasForCaratula([...selectedCaratula.piezas, ...imported]);
        handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
          piezas: nextPiezas,
          ultimoEnsayoRegistrado: computeMaxUtWithList(selectedCaratula, nextPiezas),
        });
        onNotify(`Se importaron ${imported.length} pieza(s) desde ${file.name}`);
      }
    } catch (err) {
      console.error('Error importando archivo de piezas', err);
      onNotify('Error al leer el archivo. Verifique formato Excel, CSV o TXT.');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportPaste = () => {
    if (!selectedObra || !selectedCaratula) return;
    const imported = parsePiezasFromText(
      pasteText,
      selectedCaratula.titulo,
      getNextUtNumber(selectedCaratula)
    );
    if (imported.length === 0) {
      onNotify('Ingrese al menos una identificación de pieza');
      return;
    }
    const nextPiezas = sortPiezasForCaratula([...selectedCaratula.piezas, ...imported]);
    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: nextPiezas,
      ultimoEnsayoRegistrado: computeMaxUtWithList(selectedCaratula, nextPiezas),
    });
    setPasteText('');
    setShowPasteModal(false);
    onNotify(`Se cargaron ${imported.length} pieza(s) en Carátula ${selectedCaratula.letra}`);
  };

  const handleDeletePieza = (piezaId: string) => {
    if (!selectedObra || !selectedCaratula) return;
    const deleted = selectedCaratula.piezas.find((p) => p.id === piezaId);
    if (isPiezaLocked(deleted)) {
      onNotify(
        'Esta pieza tiene aprobación definitiva (APROBADO) y está bloqueada. Desbloqueala desde su planilla si necesitás modificarla.'
      );
      return;
    }
    const remaining = selectedCaratula.piezas.filter((p) => p.id !== piezaId);
    const maxEvalRemainingUt = remaining
      .filter(isPiezaEvaluada)
      .map((p) => parseInt(p.ensayoNumero, 10))
      .filter((n) => !isNaN(n))
      .reduce((acc, n) => Math.max(acc, n), 0);
    const deletedUt = parseInt(deleted?.ensayoNumero || '', 10);
    const currentLast = selectedCaratula.ultimoEnsayoRegistrado ?? 0;

    let nextUltimo: number | undefined = selectedCaratula.ultimoEnsayoRegistrado;
    if (remaining.length === 0) {
      nextUltimo = 0;
    } else if (!isNaN(deletedUt) && deletedUt >= currentLast) {
      nextUltimo = maxEvalRemainingUt;
    }

    handleUpdateCaratulaAndReconcileHojas(selectedObra.id, selectedCaratula.id, {
      piezas: remaining,
      ultimoEnsayoRegistrado: nextUltimo,
    });
    onNotify(
      remaining.length === 0
        ? 'Pieza eliminada. La numeración UT volverá a iniciar en 1.'
        : 'Pieza eliminada de la lista'
    );
  };

  const handleClearAllPiezas = () => {
    if (!selectedObra || !selectedCaratula) return;
    const lockedPiezas = selectedCaratula.piezas.filter(isPiezaLocked);
    if (lockedPiezas.length === selectedCaratula.piezas.length && lockedPiezas.length > 0) {
      setConfirmClearPiezas(false);
      onNotify(
        'Todas las piezas están aprobadas (bloqueadas) y permanecen protegidas.'
      );
      return;
    }
    const nextUltimo =
      lockedPiezas.length > 0 ? computeMaxUtWithList(selectedCaratula, lockedPiezas) : 0;
    handleUpdateCaratulaAndReconcileHojas(selectedObra.id, selectedCaratula.id, {
      piezas: lockedPiezas,
      ultimoEnsayoRegistrado: nextUltimo,
    });
    setConfirmClearPiezas(false);
    onNotify(
      lockedPiezas.length > 0
        ? `Piezas no aprobadas eliminadas. ${lockedPiezas.length} pieza(s) aprobada(s) permanecen protegidas.`
        : 'Lista de piezas vaciada. La numeración UT iniciará en 1.'
    );
  };

  const handleRenumberPiezasFrom = (startAt = 1) => {
    if (!selectedObra || !selectedCaratula || selectedCaratula.piezas.length === 0) return;
    const sorted = sortPiezasForCaratula(selectedCaratula.piezas);
    let evalCounter = startAt;
    const renumbered = sorted.map((p) => {
      const evaluated = isPiezaEvaluada(p);
      const nextUt = evaluated ? String(evalCounter++) : '';
      return {
        ...p,
        ensayoNumero: nextUt,
        reportData: p.reportData
          ? { ...p.reportData, ensayoNumero: nextUt }
          : undefined,
      };
    });
    const evaluatedCount = evalCounter - startAt;
    handleUpdateCaratulaAndReconcileHojas(selectedObra.id, selectedCaratula.id, {
      piezas: renumbered,
      ultimoEnsayoRegistrado: evaluatedCount > 0 ? startAt + evaluatedCount - 1 : 0,
    });
    onNotify(
      evaluatedCount > 0
        ? `UT renumerados para ${evaluatedCount} pieza(s) controlada(s) desde ${startAt}. Pendientes listas para asignar al controlar.`
        : 'UT de piezas pendientes limpiados: la primera pieza controlada recibirá UT Nº 1.'
    );
  };

  const handleUpdatePiezaUt = (piezaId: string, rawUt: string) => {
    if (!selectedObra || !selectedCaratula) return;
    const target = selectedCaratula.piezas.find((p) => p.id === piezaId);
    if (isPiezaLocked(target)) return;
    const nextPiezas = selectedCaratula.piezas.map((p) => {
      if (p.id !== piezaId) return p;
      return {
        ...p,
        ensayoNumero: rawUt,
        reportData: p.reportData
          ? { ...p.reportData, ensayoNumero: rawUt }
          : undefined,
      };
    });
    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: nextPiezas,
    });
  };

  const handleCommitPiezaUt = (piezaId: string) => {
    if (!selectedObra || !selectedCaratula) return;
    const target = selectedCaratula.piezas.find((p) => p.id === piezaId);
    if (isPiezaLocked(target)) return;
    updateObra(selectedObra.id, (o) => {
      const currentCar = o.caratulas.find((c) => c.id === selectedCaratula.id);
      if (!currentCar) return o;
      const syncedCar = syncCaratulaAfterPiezaControl(currentCar, piezaId, o);
      const nextObra: ObraItem = {
        ...o,
        caratulas: o.caratulas.map((c) => (c.id === syncedCar.id ? syncedCar : c)),
        hojasResumen: reconcileCaratulaHojasResumen(o, syncedCar),
      };
      const committedPieza = syncedCar.piezas.find((p) => p.id === piezaId);
      if (committedPieza?.reportData && isPiezaEvaluada(committedPieza)) {
        return syncObraWithReportUpdate(
          nextObra,
          syncedCar.id,
          committedPieza.ensayoNumero,
          committedPieza.reportData,
          Boolean(committedPieza.reportData.resultadoEnsayo)
        );
      }
      return nextObra;
    });
  };

  const handleCommitPiezaIdent = (piezaId: string, rawIdent: string) => {
    setEditingIdentDraft(null);
    if (!selectedObra || !selectedCaratula) return;
    const target = selectedCaratula.piezas.find((p) => p.id === piezaId);
    if (!target || isPiezaLocked(target)) return;

    const trimmed = rawIdent.trim();
    if (!trimmed) {
      // Revert back to placeholder if cleared on blur
      if (target.reportData?.identificacionPieza) {
        const nextPiezas = selectedCaratula.piezas.map((p) =>
          p.id === piezaId
            ? {
                ...p,
                reportData: { ...p.reportData!, identificacionPieza: '' },
              }
            : p
        );
        handleUpdateCaratula(selectedObra.id, selectedCaratula.id, { piezas: nextPiezas });
      }
      return;
    }

    if (trimmed === target.identificacion && !isPendingPlaceholderIdent(target.identificacion)) {
      return;
    }

    const nextPiezas = selectedCaratula.piezas.map((p) =>
      p.id === piezaId
        ? {
            ...p,
            identificacion: trimmed,
            reportData: p.reportData
              ? { ...p.reportData, identificacionPieza: trimmed }
              : undefined,
          }
        : p
    );
    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: nextPiezas,
    });
  };

  const handleUpdateHojaResumen = (
    obraId: string,
    hojaId: string,
    patch: Partial<HojaResumenItem>
  ) => {
    updateObra(obraId, (o) => ({
      ...o,
      hojasResumen: (o.hojasResumen || []).map((h) =>
        h.id === hojaId ? { ...h, ...patch } : h
      ),
    }));
  };

  const handleCreateHojaManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObra) return;
    const hojas = selectedObra.hojasResumen || [];
    const maxNum = hojas.reduce((m, h) => Math.max(m, h.numeroHoja), 0);
    const letra = (newHojaCaratula || selectedObra.caratulas[0]?.letra || 'A')
      .trim()
      .toUpperCase();
    const matchingCar = selectedObra.caratulas.find((c) => c.letra === letra);
    const desde = parseInt(newHojaDesde, 10) || 1;
    const hasta = Math.max(desde, parseInt(newHojaHasta, 10) || desde);

    const created: HojaResumenItem = {
      id: `hoja-${Date.now()}`,
      numeroHoja: maxNum + 1,
      caratulaLetra: letra,
      lote: newHojaLote.trim(),
      utDesde: desde,
      utHasta: hasta,
      mesRegistro: newHojaMes.trim() || formatMesRegistro(),
      tipoPieza: matchingCar?.titulo || '',
    };

    updateObra(selectedObra.id, (o) => ({
      ...o,
      hojasResumen: [...(o.hojasResumen || []), created],
    }));
    setShowNewHojaForm(false);
    setNewHojaLote('');
    onNotify(`Hoja Resumen Nº ${created.numeroHoja} agregada`);
  };

  const handleDeleteHojaResumen = (obraId: string, hojaId: string) => {
    updateObra(obraId, (o) => ({
      ...o,
      hojasResumen: (o.hojasResumen || []).filter((h) => h.id !== hojaId),
    }));
    if (activeHojaId === hojaId) {
      setActiveHoja(null);
    }
    onNotify('Hoja Resumen eliminada');
  };

  const handleSyncObraFromReports = (obra: ObraItem) => {
    let nextObra = obra;
    obra.caratulas.forEach((car) => {
      car.piezas.forEach((pieza) => {
        if (pieza.reportData || pieza.ensayoNumero) {
          const fakeReport: ReportData = pieza.reportData || ({
            ensayoNumero: pieza.ensayoNumero,
            lote: pieza.lote,
            fechaEvaluacion: '',
            fechaAprobacion: '',
          } as ReportData);
          const shouldRegister = Boolean(
            pieza.reportData?.resultadoEnsayo ||
              pieza.reportData?.fechaEvaluacion ||
              pieza.reportData?.identificacionPieza
          );
          nextObra = syncObraWithReportUpdate(
            nextObra,
            car.id,
            pieza.ensayoNumero,
            fakeReport,
            shouldRegister
          );
        }
      });
    });
    updateObra(obra.id, () => nextObra);
    onNotify(`Control de registros sincronizado para ${obra.nombre}`);
  };

  // ============================================================================
  // NIVEL 3: LISTA DE PIEZAS DE UNA CARÁTULA
  // ============================================================================
  if (selectedObra && selectedCaratula) {
    const approvedCount = selectedCaratula.piezas.filter(
      (p) => p.reportData?.resultadoEnsayo === 'APROBADO'
    ).length;
    const attentionCount = selectedCaratula.piezas.filter(
      (p) =>
        p.reportData?.resultadoEnsayo === 'RECHAZADO' ||
        p.reportData?.resultadoEnsayo === 'CONDICIONAL'
    ).length;
    const pendingCount = selectedCaratula.piezas.filter(
      (p) => !p.reportData?.resultadoEnsayo
    ).length;

    const thicknessSummary = getCaratulaThicknessSummary(selectedCaratula);
    const filteredPiezas = sortPiezasForCaratula(selectedCaratula.piezas).filter((p) => {
      const dict = p.reportData?.resultadoEnsayo || '';
      if (piezaStatusFilter === 'PENDIENTE' && dict !== '') return false;
      if (piezaStatusFilter === 'APROBADO' && dict !== 'APROBADO') return false;
      if (
        piezaStatusFilter === 'ATENCION' &&
        dict !== 'RECHAZADO' &&
        dict !== 'CONDICIONAL'
      ) {
        return false;
      }

      if (!piezaSearch.trim()) return true;
      const q = piezaSearch.toLowerCase();
      const esp = (
        p.reportData?.espesoresEvaluados ||
        (p.batchKey
          ? selectedCaratula.templateVariants?.[p.batchKey]?.espesoresEvaluados
          : '') ||
        ''
      ).toLowerCase();
      const lote = (p.lote || p.reportData?.lote || '').toLowerCase();
      return (
        p.identificacion.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        p.ensayoNumero.toLowerCase().includes(q) ||
        esp.includes(q) ||
        lote.includes(q) ||
        (p.reportData?.soldadorCuno || p.soldadorCuno || '').toLowerCase().includes(q)
      );
    });

    return (
      <div className="w-full max-w-6xl mx-auto space-y-5 pb-12">
        {/* Top Context & Breadcrumb Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setSelectedCaratulaId(null);
                  setSelectedObraId(null);
                }}
                className="hover:text-slate-900 hover:underline font-medium"
              >
                Obras
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() => setSelectedCaratulaId(null)}
                className="hover:text-slate-900 hover:underline font-semibold text-slate-700"
              >
                {selectedObra.nombre}
              </button>
              <span>/</span>
              <span className="font-semibold text-blue-700">
                Carátula {selectedCaratula.letra}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-xl font-bold text-slate-900">
                Carátula {selectedCaratula.letra}: {selectedCaratula.titulo}
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {selectedCaratula.piezas.length} piezas
                {selectedCaratula.cantidadPiezas ? ` (carátula: ${selectedCaratula.cantidadPiezas})` : ''}{' '}
                · {approvedCount} aprobadas
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              {selectedCaratula.cordonesSoldaduraPC && <span>Cordones con P.C.</span>}
              {selectedCaratula.cordonesSoldaduraPC && selectedCaratula.empalmeATope && (
                <span aria-hidden="true">·</span>
              )}
              {selectedCaratula.empalmeATope && <span>Empalme a tope</span>}
              <span aria-hidden="true">·</span>
              <span>
                Croquis: {CROQUIS_LABELS[selectedCaratula.croquisPiezaTipo] || 'Croquis Personalizado'}
              </span>
              {thicknessSummary.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700">
                    Espesores:{' '}
                    {thicknessSummary
                      .map(
                        (t) =>
                          `${t.espesores} mm (${t.count > 0 ? `${t.count}` : 'plantilla'}${
                            t.lote ? ` · Lote ${t.lote}` : ''
                          })`
                      )
                      .join(' · ')}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onExportApprovedPdf(selectedObra, selectedCaratula)}
              title={
                approvedCount > 0
                  ? `Exportar ${approvedCount} pieza(s) aprobada(s) en 1 archivo PDF`
                  : 'No hay piezas con control aprobado en esta carátula'
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                approvedCount > 0
                  ? 'border-emerald-600 bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                  : 'border-slate-200 bg-slate-100 text-slate-400 hover:bg-slate-200'
              }`}
            >
              <Printer className="w-4 h-4" />
              <span>
                Exportar todo a PDF{approvedCount > 0 ? ` (${approvedCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCaratulaId(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver a Carátulas</span>
            </button>
          </div>
        </div>

        {/* Carga Manual o Desde Archivo */}
        <div
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              if (!isDraggingCroquisZone) setIsDraggingCroquisZone(true);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingCroquisZone(false);
            }
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingCroquisZone(false);
            const droppedItems = await extractFilesFromDataTransfer(e.dataTransfer);
            if (droppedItems.length > 0) {
              await handleImportFolderFiles(droppedItems, {
                fixedObraId: selectedObra.id,
                fixedCaratulaId: selectedCaratula.id,
                fallbackObraNombre: selectedObra.nombre,
                fallbackCaratulaLetra: selectedCaratula.letra,
              });
            }
          }}
          className={`rounded-xl p-5 space-y-4 card-relief transition-colors ${
            isDraggingCroquisZone
              ? 'bg-emerald-50/60 border-2 border-dashed border-emerald-500 ring-2 ring-emerald-200'
              : 'bg-white border border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Configurar Lista de Piezas a Ensayar
              </h3>
              <p className="text-xs text-slate-500">
                Agregue piezas manualmente, importe Excel/CSV, PDF o arrastre imágenes de croquis (formato{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {selectedObra.nombre}-{selectedCaratula.letra}-C76522
                </span>{' '}
                o{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {selectedObra.nombre}-{selectedCaratula.letra}-C76522-4
                </span>
                ).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isImportingCroquis}
                onClick={() => croquisImagesCaratulaInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                title="Importar imágenes de croquis (formato obra-caratula-codigopieza-cant)"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{isImportingCroquis ? 'Leyendo Img...' : 'Importar Croquis (Img)'}</span>
              </button>
              <input
                ref={croquisImagesCaratulaInputRef}
                type="file"
                accept="image/*,.png,.jpg,.jpeg,.webp,.bmp"
                multiple
                className="hidden"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = '';
                  if (files.length > 0) {
                    await handleImportCroquisImages(files, {
                      fixedObraId: selectedObra.id,
                      fixedCaratulaId: selectedCaratula.id,
                      fallbackObraNombre: selectedObra.nombre,
                      fallbackCaratulaLetra: selectedCaratula.letra,
                    });
                  }
                }}
              />

              <button
                type="button"
                disabled={isImportingPdfs}
                onClick={() => pdfCaratulaInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                title="Importar una o varias planillas PDF (reconoce pieza, espesores, longitud y croquis de pág. 2)"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>{isImportingPdfs ? 'Leyendo PDFs...' : 'Importar PDFs'}</span>
              </button>
              <input
                ref={pdfCaratulaInputRef}
                type="file"
                accept=".pdf,application/pdf"
                multiple
                className="hidden"
                onChange={(e) =>
                  handleImportPdfFiles(e, {
                    fixedObraId: selectedObra.id,
                    fixedCaratulaId: selectedCaratula.id,
                  })
                }
              />

              <button
                type="button"
                onClick={() =>
                  downloadPiezasTemplateCsv(selectedCaratula.letra, selectedCaratula.titulo)
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Plantilla CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPasteModal((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <ClipboardList className="w-3.5 h-3.5 text-blue-600" />
                <span>Pegar Lista</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 dark:border dark:border-slate-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Importar Archivo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
                className="hidden"
                onChange={handleImportPiezasFile}
              />
            </div>
          </div>

          {showPasteModal && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="text-xs text-slate-700 font-medium">
                Pegue filas copiadas desde Excel o escriba una pieza por línea (ej.:{' '}
                <span className="font-mono text-slate-900">
                  C41000/1 ; Columna Laminada ; 1 ; SANDOVAL (23)
                </span>
                ):
              </div>
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'C41000/1\tColumna Laminada\t1\nC41000/2\tColumna Laminada\t2'}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-xs font-mono bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleImportPaste}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  Cargar Piezas
                </button>
              </div>
            </div>
          )}

          {/* Manual Quick Add Form */}
          <form
            onSubmit={handleAddPiezaManual}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100 items-end text-xs"
          >
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">
                Identificación Pieza *
              </label>
              <input
                type="text"
                value={newPiezaId}
                onChange={(e) => setNewPiezaId(e.target.value)}
                placeholder="Ej. C41000/2"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                required
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Descripción</label>
              <input
                type="text"
                value={newPiezaDesc}
                onChange={(e) => setNewPiezaDesc(e.target.value)}
                placeholder={selectedCaratula.titulo}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block font-semibold text-slate-700 mb-1">UT Nº</label>
              <input
                type="text"
                value={newPiezaUt}
                onChange={(e) => setNewPiezaUt(e.target.value)}
                placeholder="Pend."
                title="Opcional: se asignará el UT Nº correlativo automáticamente al controlar la pieza"
                className="w-full border border-slate-300 rounded-lg px-2 py-2 font-mono font-bold text-center text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              {Object.keys(selectedCaratula.templateVariants || {}).length > 1 ? (
                <>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Espesor / Lote
                  </label>
                  <select
                    value={newPiezaBatchKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewPiezaBatchKey(val);
                      const vt = selectedCaratula.templateVariants?.[val];
                      if (vt?.lote) setNewPiezaLote(vt.lote);
                    }}
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="">Seleccionar espesor...</option>
                    {Object.entries(selectedCaratula.templateVariants || {}).map(([bKey, tpl]) => (
                      <option key={bKey} value={bKey}>
                        {tpl.espesoresEvaluados ? `${tpl.espesoresEvaluados} mm` : bKey}
                        {tpl.lote ? ` · Lote ${tpl.lote}` : ''}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <label className="block font-semibold text-slate-700 mb-1">Nº Lote</label>
                  <input
                    type="text"
                    value={newPiezaLote}
                    onChange={(e) => setNewPiezaLote(e.target.value)}
                    placeholder="Opcional"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </>
              )}
            </div>
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-slate-700">Soldador (cuño)</label>
                {manualNewSoldador && (
                  <button
                    type="button"
                    onClick={() => setManualNewSoldador(false)}
                    className="text-[10px] font-semibold text-blue-600 hover:underline"
                  >
                    Lista
                  </button>
                )}
              </div>
              {manualNewSoldador ? (
                <input
                  type="text"
                  value={newPiezaSoldador}
                  onChange={(e) => setNewPiezaSoldador(e.target.value)}
                  placeholder="Opcional"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              ) : (
                <select
                  value={newPiezaSoldador}
                  onChange={(e) => {
                    if (e.target.value === '__OTRO__') {
                      setManualNewSoldador(true);
                      return;
                    }
                    setNewPiezaSoldador(e.target.value);
                  }}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">Opcional (seleccionar)</option>
                  {newPiezaSoldador &&
                    !getActiveSoldadoresRoster(customSoldadores, removedSoldadores).some(
                      (s) => s.label === newPiezaSoldador
                    ) && <option value={newPiezaSoldador}>{newPiezaSoldador}</option>}
                  {getActiveSoldadoresRoster(customSoldadores, removedSoldadores).map((s) => (
                    <option key={s.label} value={s.label}>
                      {s.nombre} {s.cuno ? `(Cuño ${s.cuno})` : ''}
                    </option>
                  ))}
                  <option value="__OTRO__">+ Otro (manual)...</option>
                </select>
              )}
            </div>
            <div className="sm:col-span-1">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-2 rounded-lg whitespace-nowrap"
                title="Agregar pieza a la lista"
              >
                <Plus className="w-4 h-4" />
                <span className="sm:hidden">Agregar</span>
              </button>
            </div>
          </form>
        </div>

        {/* Pieces Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden card-relief">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={piezaSearch}
                  onChange={(e) => setPiezaSearch(e.target.value)}
                  placeholder="Buscar pieza, UT Nº o soldador..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg text-[11px]">
                {(
                  [
                    {
                      key: 'TODAS',
                      label: `Todas (${selectedCaratula.piezas.length})`,
                    },
                    {
                      key: 'PENDIENTE',
                      label: `Pendientes (${pendingCount})`,
                    },
                    {
                      key: 'APROBADO',
                      label: `Aprobadas (${approvedCount})`,
                    },
                    {
                      key: 'ATENCION',
                      label: `Rechaz. / Condic. (${attentionCount})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPiezaStatusFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      piezaStatusFilter === tab.key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            {(() => {
              const evaluatedList = selectedCaratula.piezas.filter(isPiezaEvaluada);
              const hasPendingWithPreassignedUt = selectedCaratula.piezas.some(
                (p) => !isPiezaEvaluada(p) && Boolean((p.ensayoNumero || '').trim())
              );
              const needsRenumberFrom1 =
                hasPendingWithPreassignedUt ||
                (evaluatedList.length > 0 &&
                  evaluatedList.some((p, i) => p.ensayoNumero !== String(i + 1)));
              const nextUtToAssign = getNextUtNumber(selectedCaratula);

              return (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold tabular-nums"
                    title="Número de informe que se asignará automáticamente a la próxima pieza que controles"
                  >
                    Próximo UT al controlar: <strong>{nextUtToAssign}</strong>
                  </span>

                  {selectedCaratula.piezas.length > 0 ? (
                    <>
                      {needsRenumberFrom1 && (
                        <button
                          type="button"
                          onClick={() => handleRenumberPiezasFrom(1)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap transition-colors bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100"
                          title={
                            evaluatedList.length > 0
                              ? 'Reasignar UT Nº correlativos a las piezas controladas y dejar las pendientes sin número hasta controlar'
                              : 'Limpiar UT preasignados de piezas pendientes para que la primera controlada reciba UT Nº 1'
                          }
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>
                            {evaluatedList.length > 0
                              ? 'Renumerar UT desde 1'
                              : 'Limpiar UT pendientes'}
                          </span>
                        </button>
                      )}

                      {confirmClearPiezas ? (
                        <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1 text-[11px]">
                          <span className="font-semibold text-red-700">¿Vaciar todo?</span>
                          <button
                            type="button"
                            onClick={handleClearAllPiezas}
                            className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white font-bold"
                          >
                            Sí, vaciar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearPiezas(false)}
                            className="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700 font-semibold"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearPiezas(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-300 text-slate-600 text-[11px] font-semibold whitespace-nowrap"
                          title="Eliminar todas las piezas de esta carátula y reiniciar UT en 1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Vaciar lista</span>
                        </button>
                      )}
                    </>
                  ) : (selectedCaratula.ultimoEnsayoRegistrado || 0) > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateCaratulaAndReconcileHojas(selectedObra.id, selectedCaratula.id, {
                          ultimoEnsayoRegistrado: 0,
                        });
                        onNotify('Próximo UT reiniciado a 1');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold whitespace-nowrap"
                      title="Reiniciar el contador correlativo para que la próxima pieza sea UT Nº 1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reiniciar a UT Nº 1</span>
                    </button>
                  ) : null}
                </div>
              );
            })()}
          </div>

          {filteredPiezas.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                {selectedCaratula.piezas.length === 0
                  ? `No hay piezas cargadas en Carátula ${selectedCaratula.letra}`
                  : 'No hay piezas que coincidan con el filtro seleccionado'}
              </p>
              <p className="text-xs text-slate-500">
                {selectedCaratula.piezas.length === 0
                  ? 'Agregue una pieza manualmente arriba o importe planillas PDF / Excel / CSV.'
                  : 'Pruebe limpiando el buscador o seleccionando "Todas".'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-4 w-24">UT Nº</th>
                    <th className="py-2.5 px-4">Identificación</th>
                    <th className="py-2.5 px-4">Descripción</th>
                    <th className="py-2.5 px-4">Espesor / Lote</th>
                    <th className="py-2.5 px-4">Soldador</th>
                    <th className="py-2.5 px-4">Dictamen</th>
                    <th className="py-2.5 px-4">Fechas</th>
                    <th className="py-2.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPiezas.map((pieza, idx) => {
                    const dictamen = pieza.reportData?.resultadoEnsayo || '';
                    const fechaEval = pieza.reportData?.fechaEvaluacion || '';
                    const fechaRep =
                      pieza.reportData?.fechaReparacion || pieza.fechaReparacion || '';
                    const isCurrent = activePiezaId === pieza.id;
                    const evaluated = isPiezaEvaluada(pieza);
                    const locked = isPiezaLocked(pieza);
                    const isPlaceholder = isPendingPlaceholderIdent(pieza.identificacion);
                    const isEditingIdent = editingIdentDraft?.id === pieza.id;
                    const identInputValue = isEditingIdent
                      ? editingIdentDraft.value
                      : isPlaceholder
                      ? ''
                      : pieza.identificacion;
                    const batchTpl = pieza.batchKey
                      ? selectedCaratula.templateVariants?.[pieza.batchKey]
                      : undefined;
                    const piezaEspesor = (
                      pieza.reportData?.espesoresEvaluados ||
                      batchTpl?.espesoresEvaluados ||
                      selectedCaratula.templateDefaults?.espesoresEvaluados ||
                      ''
                    ).trim();
                    const piezaLote = (
                      pieza.lote ||
                      pieza.reportData?.lote ||
                      batchTpl?.lote ||
                      ''
                    ).trim();
                    const piezaSumLong = (
                      pieza.reportData?.sumatoriaLongitudSoldadura ||
                      batchTpl?.sumatoriaLongitudSoldadura ||
                      ''
                    ).trim();

                    return (
                      <tr
                        key={pieza.id}
                        className={`hover:bg-slate-50 transition-colors ${
                          isCurrent ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 text-center text-[11px] font-medium text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="text"
                            value={pieza.ensayoNumero}
                            disabled={locked}
                            onChange={(e) => handleUpdatePiezaUt(pieza.id, e.target.value)}
                            onBlur={() => handleCommitPiezaUt(pieza.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            placeholder="Pend."
                            aria-label={`UT Nº para ${pieza.identificacion}`}
                            title={
                              locked
                                ? `Bloqueada (APROBADO definitivo · UT Nº ${pieza.ensayoNumero || '-'})`
                                : evaluated
                                ? `Informe UT Nº ${pieza.ensayoNumero || '-'}`
                                : 'Al realizar el control se asignará el UT Nº correlativo y se ordenará en la lista'
                            }
                            className={`w-16 text-center font-mono font-bold rounded px-1.5 py-1 focus:outline-none tabular-nums border ${
                              locked
                                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 cursor-not-allowed'
                                : evaluated
                                ? 'bg-blue-50/80 border-blue-200 text-blue-800 focus:border-blue-500 focus:bg-white'
                                : 'bg-transparent border-transparent text-slate-400 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:text-slate-800'
                            }`}
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <input
                              type="text"
                              value={identInputValue}
                              disabled={locked}
                              onFocus={() =>
                                setEditingIdentDraft({
                                  id: pieza.id,
                                  value: isPlaceholder ? '' : pieza.identificacion,
                                })
                              }
                              onChange={(e) =>
                                setEditingIdentDraft({ id: pieza.id, value: e.target.value })
                              }
                              onBlur={() =>
                                handleCommitPiezaIdent(
                                  pieza.id,
                                  editingIdentDraft?.id === pieza.id
                                    ? editingIdentDraft.value
                                    : identInputValue
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  (e.currentTarget as HTMLInputElement).blur();
                                } else if (e.key === 'Escape') {
                                  setEditingIdentDraft(null);
                                  (e.currentTarget as HTMLInputElement).blur();
                                }
                              }}
                              placeholder={`${pieza.identificacion} · código`}
                              aria-label={`Identificación para ${pieza.identificacion}`}
                              title={
                                locked
                                  ? `Pieza aprobada: ${pieza.identificacion}`
                                  : isPlaceholder
                                  ? 'Escribí el código real de la pieza cuando se defina el aprovechamiento (o completalo dentro de Editar Planilla)'
                                  : 'Clic para editar la identificación de la pieza'
                              }
                              className={`w-36 rounded px-2 py-1 text-xs focus:outline-none border ${
                                locked
                                  ? 'bg-transparent border-transparent font-bold text-slate-900 cursor-not-allowed'
                                  : isPlaceholder
                                  ? 'border-dashed border-slate-300 bg-slate-50/70 text-slate-900 font-semibold placeholder:text-slate-500 placeholder:italic placeholder:font-normal hover:border-blue-400 focus:border-solid focus:border-blue-500 focus:bg-white'
                                  : 'bg-transparent border-transparent font-bold text-slate-900 hover:border-slate-300 focus:border-blue-500 focus:bg-white'
                              }`}
                            />
                            {pieza.reportData?.croquisCustomImage && (
                              <span
                                title="Esta pieza ya tiene su imagen de croquis asignada"
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5"
                              >
                                <ImagePlus className="w-2.5 h-2.5" />
                                <span>Croquis</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{pieza.descripcion}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {piezaEspesor || piezaLote ? (
                            <div className="space-y-0.5">
                              {piezaEspesor && (
                                <div className="font-mono font-semibold text-slate-800">
                                  {piezaEspesor} mm
                                </div>
                              )}
                              {(piezaLote || piezaSumLong) && (
                                <div className="text-[10.5px] text-slate-500 tabular-nums">
                                  {piezaLote ? `Lote ${piezaLote}` : ''}
                                  {piezaLote && piezaSumLong ? ' · ' : ''}
                                  {piezaSumLong ? `${piezaSumLong} mm` : ''}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {pieza.reportData?.soldadorCuno || pieza.soldadorCuno || '-'}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {dictamen === 'APROBADO' ? (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              <span className="text-emerald-700">APROBADO</span>
                              <span
                                title="Planilla bloqueada por aprobación definitiva (desbloqueable dentro de la planilla)"
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5"
                              >
                                <Lock className="w-2.5 h-2.5" />
                                <span>Bloqueada</span>
                              </span>
                            </div>
                          ) : dictamen === 'RECHAZADO' ? (
                            <span className="text-red-700">RECHAZADO</span>
                          ) : dictamen === 'CONDICIONAL' ? (
                            <span className="text-amber-700">CONDICIONAL</span>
                          ) : (
                            <span className="text-slate-400">Pendiente</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-600 whitespace-nowrap">
                          {fechaEval ? (
                            <div>Eval: {fechaEval}</div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                          {fechaRep && (
                            <div className="text-emerald-700 font-semibold">
                              Rep: {fechaRep}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPieza(selectedObra, selectedCaratula, pieza, 'preview')
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap"
                              title="Ver Vista Previa / Generar PDF"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPieza(selectedObra, selectedCaratula, pieza, 'cards')
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white font-semibold whitespace-nowrap ${
                                locked
                                  ? 'bg-slate-700 hover:bg-slate-800 dark:bg-slate-600 dark:hover:bg-slate-500'
                                  : 'bg-blue-600 hover:bg-blue-700'
                              }`}
                              title={
                                locked
                                  ? 'Abrir planilla en modo solo lectura (desbloqueable dentro)'
                                  : 'Editar planilla de ensayo'
                              }
                            >
                              {locked ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Ver Planilla</span>
                                </>
                              ) : (
                                <>
                                  <span>Editar Planilla</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => handleDeletePieza(pieza.id)}
                              title={
                                locked
                                  ? 'Protegida por aprobado definitivo (APROBADO)'
                                  : 'Eliminar pieza'
                              }
                              className={`p-1.5 rounded ${
                                locked
                                  ? 'text-slate-300 cursor-not-allowed'
                                  : 'text-slate-400 hover:text-red-600 hover:bg-red-50'
                              }`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // NIVEL 2: DENTRO DE LA OBRA — CARÁTULAS Y CONTROL / HOJAS RESUMEN
  // ============================================================================
  if (selectedObra) {
    const hojasList = [...(selectedObra.hojasResumen || [])].sort(
      (a, b) => a.numeroHoja - b.numeroHoja
    );
    const activeHoja = activeHojaId
      ? hojasList.find((h) => h.id === activeHojaId) || null
      : null;

    if (activeHoja) {
      const matchingCar = selectedObra.caratulas.find(
        (c) => c.letra.trim().toUpperCase() === activeHoja.caratulaLetra.trim().toUpperCase()
      );
      return (
        <div className="w-full pb-12 print:pb-0">
          <HojaResumenSheet
            obra={selectedObra}
            caratula={matchingCar}
            hoja={activeHoja}
            onUpdateHoja={(patch) =>
              handleUpdateHojaResumen(selectedObra.id, activeHoja.id, patch)
            }
            onUpdateCaratula={
              matchingCar
                ? (patch) => handleUpdateCaratula(selectedObra.id, matchingCar.id, patch)
                : undefined
            }
            onUpdatePieza={
              matchingCar
                ? (piezaId, fechaRep) => {
                    handleUpdateCaratula(selectedObra.id, matchingCar.id, {
                      piezas: matchingCar.piezas.map((p) =>
                        p.id !== piezaId || isPiezaLocked(p)
                          ? p
                          : {
                              ...p,
                              fechaReparacion: fechaRep,
                              reportData: p.reportData
                                ? { ...p.reportData, fechaReparacion: fechaRep }
                                : undefined,
                            }
                      ),
                    });
                  }
                : undefined
            }
            onOpenPieza={
              matchingCar
                ? (pieza) => {
                    setActiveHoja(null);
                    onOpenPieza(selectedObra, matchingCar, pieza, 'cards');
                  }
                : undefined
            }
            onClose={() => setActiveHoja(null)}
          />
        </div>
      );
    }

    const totalPiezas = selectedObra.caratulas.reduce(
      (acc, c) => acc + Math.max(c.piezas.length, c.cantidadPiezas || 0),
      0
    );

    return (
      <div className="w-full max-w-6xl mx-auto space-y-5 pb-12">
        <input
          ref={caratulaCroquisInputRef}
          type="file"
          accept="image/*,.pdf,application/pdf"
          className="hidden"
          onChange={handleCaratulaCroquisFile}
        />

        {/* Obra Header & Breadcrumb */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 card-relief">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    setActiveHoja(null);
                    setSelectedObraId(null);
                  }}
                  className="hover:text-slate-900 hover:underline font-medium"
                >
                  Obras
                </button>
                <span>/</span>
                <span className="font-semibold text-blue-700">{selectedObra.nombre}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {selectedObra.clienteLogo && (
                  <div className="h-10 max-w-[120px] px-2 py-1 rounded-lg border border-slate-200 bg-white keep-light flex items-center justify-center shrink-0">
                    <img
                      src={selectedObra.clienteLogo}
                      alt={`Logo ${selectedObra.cliente || selectedObra.nombre}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <h2 className="text-xl font-bold text-slate-900">
                      Obra: {selectedObra.nombre}
                    </h2>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {selectedObra.caratulas.length} carátulas · {totalPiezas} piezas ·{' '}
                      {hojasList.length} hojas resumen
                    </span>
                  </div>
                  {selectedObra.cliente && (
                    <p className="text-xs text-slate-500">Cliente / Ref.: {selectedObra.cliente}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Estado Selector */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                {(['PLANIFICACION', 'EN_PROCESO', 'FINALIZADA'] as ObraEstado[]).map((est) => (
                  <button
                    key={est}
                    type="button"
                    onClick={() => updateObra(selectedObra.id, (o) => ({ ...o, estado: est }))}
                    className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      selectedObra.estado === est
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ESTADO_META[est].label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveHoja(null);
                  setSelectedObraId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver a Obras</span>
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs inside Obra */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setObraDetailTab('caratulas')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  obraDetailTab === 'caratulas'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>Carátulas y Piezas</span>
              </button>
              <button
                type="button"
                onClick={() => setObraDetailTab('control')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  obraDetailTab === 'control'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-emerald-600" />
                <span>Control y Hojas Resumen ({hojasList.length})</span>
              </button>
            </div>

            {obraDetailTab === 'caratulas' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isImportingFolder}
                  onClick={() => folderObraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs"
                  title="Seleccionar una carpeta entera para reconocer croquis, carátulas y archivo logo de esta obra"
                >
                  <FolderUp className="w-4 h-4" />
                  <span>{isImportingFolder ? 'Procesando...' : 'Importar Carpeta'}</span>
                </button>
                <input
                  ref={folderObraInputRef}
                  type="file"
                  {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = '';
                    if (files.length > 0) {
                      await handleImportFolderFiles(filesToFolderItems(files), {
                        fixedObraId: selectedObra.id,
                        fallbackObraNombre: selectedObra.nombre,
                      });
                    }
                  }}
                />

                <button
                  type="button"
                  disabled={isImportingCroquis}
                  onClick={() => croquisImagesObraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-800 text-xs font-semibold whitespace-nowrap shrink-0"
                  title="Importar imágenes de croquis (formato obra-caratula-codigopieza-cant)"
                >
                  <ImagePlus className="w-4 h-4 text-emerald-600" />
                  <span>{isImportingCroquis ? 'Leyendo Img...' : 'Importar Croquis (Img)'}</span>
                </button>
                <input
                  ref={croquisImagesObraInputRef}
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.webp,.bmp"
                  multiple
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = '';
                    if (files.length > 0) {
                      await handleImportCroquisImages(files, {
                        fixedObraId: selectedObra.id,
                        fallbackObraNombre: selectedObra.nombre,
                      });
                    }
                  }}
                />

                <button
                  type="button"
                  disabled={isImportingPdfs}
                  onClick={() => pdfObraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold whitespace-nowrap shrink-0"
                  title="Importar múltiples planillas PDF reconociendo carátula, pieza, espesores y croquis"
                >
                  <FileUp className="w-4 h-4 text-blue-600" />
                  <span>{isImportingPdfs ? 'Procesando PDFs...' : 'Importar PDFs'}</span>
                </button>
                <input
                  ref={pdfObraInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  className="hidden"
                  onChange={(e) =>
                    handleImportPdfFiles(e, { fixedObraId: selectedObra.id })
                  }
                />

                <button
                  type="button"
                  onClick={() => setShowNewCaratulaForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar Carátula</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => controlFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
                  title="Cargar Carátulas, Último Ensayo y Hojas Resumen desde CSV o Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Importar CSV/Excel</span>
                </button>
                <input
                  ref={controlFileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,.txt,.tsv,.pdf,application/pdf"
                  className="hidden"
                  onChange={handleImportControlIntoSelectedObra}
                />
                <button
                  type="button"
                  onClick={() => handleSyncObraFromReports(selectedObra)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
                  title="Actualizar último ensayo y hojas resumen desde los informes cargados"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                  <span>Sincronizar desde Informes</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportObraControlCsv(selectedObra)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Exportar Control CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const defaultCar = selectedObra.caratulas[0];
                    const nextNum = defaultCar ? getNextUtNumber(defaultCar) : 1;
                    setNewHojaCaratula(defaultCar?.letra || 'A');
                    setNewHojaDesde(String(nextNum));
                    setNewHojaHasta(String(nextNum + 39));
                    setShowNewHojaForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nueva Hoja Resumen</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* TAB 2: CONTROL DE REGISTROS Y HOJAS RESUMEN */}
        {obraDetailTab === 'control' && (
          <div className="space-y-5">
            {showNewHojaForm && (
              <form
                onSubmit={handleCreateHojaManual}
                className="bg-white border border-blue-200 rounded-xl p-5 space-y-4 text-xs"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Agregar Hoja Resumen Manual en {selectedObra.nombre}
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-10 gap-3">
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Carátula</label>
                    <select
                      value={newHojaCaratula}
                      onChange={(e) => setNewHojaCaratula(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold text-slate-900 bg-white"
                    >
                      {selectedObra.caratulas.map((c) => (
                        <option key={c.id} value={c.letra}>
                          {c.letra} - {c.titulo}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Lote</label>
                    <input
                      type="text"
                      value={newHojaLote}
                      onChange={(e) => setNewHojaLote(e.target.value)}
                      placeholder="Ej. 12"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">UT Desde</label>
                    <input
                      type="number"
                      min={1}
                      value={newHojaDesde}
                      onChange={(e) => setNewHojaDesde(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-slate-900"
                      required
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">UT Hasta</label>
                    <input
                      type="number"
                      min={1}
                      value={newHojaHasta}
                      onChange={(e) => setNewHojaHasta(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-slate-900"
                      required
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Mes Registro</label>
                    <input
                      type="text"
                      value={newHojaMes}
                      onChange={(e) => setNewHojaMes(e.target.value)}
                      placeholder="nov-26"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewHojaForm(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                  >
                    Guardar Hoja Resumen
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Table: Caratula / Descripcion / Ultimo Ensayo Registrado */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      Carátulas y Último Ensayo
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Los nuevos ensayos continúan correlativos a este número
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-sky-50/70 border-b border-slate-200 text-slate-700 font-bold">
                        <th className="py-2 px-3 w-16 text-center">CARATULA</th>
                        <th className="py-2 px-3">DESCRIPCION</th>
                        <th className="py-2 px-3 w-28 text-center">ULTIMO ENSAYO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedObra.caratulas.map((car) => (
                        <tr key={car.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setPiezaSearch('');
                                setPiezaStatusFilter('TODAS');
                                setSelectedCaratulaId(car.id);
                              }}
                              className="w-7 h-7 rounded bg-slate-900 hover:bg-blue-700 dark:bg-slate-700 dark:hover:bg-blue-600 text-white font-bold text-xs inline-flex items-center justify-center"
                              title={`Ir a Lista de Piezas de Carátula ${car.letra}`}
                            >
                              {car.letra}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-slate-800 font-medium">
                            <div>{car.titulo}</div>
                            <div className="text-[10.5px] text-slate-500 mt-0.5">
                              {car.piezas.length > 0 || !car.cantidadPiezas
                                ? `${car.piezas.length} piezas`
                                : `${car.cantidadPiezas} piezas (carátula)`}
                              {car.piezas.length > 0 && car.cantidadPiezas
                                ? ` / ${car.cantidadPiezas} carátula`
                                : ''}{' '}
                              · Próximo UT Nº {getNextUtNumber(car)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="number"
                              min={0}
                              value={car.ultimoEnsayoRegistrado ? car.ultimoEnsayoRegistrado : ''}
                              onChange={(e) => {
                                const val = e.target.value.trim();
                                const parsed = val ? parseInt(val, 10) : 0;
                                handleUpdateCaratula(selectedObra.id, car.id, {
                                  ultimoEnsayoRegistrado:
                                    !isNaN(parsed) && parsed > 0 ? parsed : 0,
                                });
                              }}
                              placeholder="-"
                              className="w-16 text-center border border-slate-300 rounded px-2 py-1 font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right Table: Nº de Hoja / Caratula / Lote / Desde / Hasta / Mes de Registro */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      Hojas Resumen de Piezas Ensayadas
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Se completan automáticamente al generar informes o pueden abrirse para imprimir
                    </p>
                  </div>
                </div>

                {hojasList.length === 0 ? (
                  <div className="p-8 text-center space-y-2 text-xs">
                    <p className="font-semibold text-slate-700">
                      Aún no hay Hojas Resumen registradas en esta obra.
                    </p>
                    <p className="text-slate-500">
                      Se crearán automáticamente al emitir un informe, o puede agregar una manualmente arriba.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-sky-50/70 border-b border-slate-200 text-slate-700 font-bold">
                          <th className="py-2 px-2.5 text-center">Nº HOJA</th>
                          <th className="py-2 px-2 text-center">CAR.</th>
                          <th className="py-2 px-2 text-center">LOTE</th>
                          <th className="py-2 px-2 text-center">DESDE</th>
                          <th className="py-2 px-2 text-center">HASTA</th>
                          <th className="py-2 px-2 text-center">MES REG.</th>
                          <th className="py-2 px-2.5 text-right">ACCIONES</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {hojasList.map((hoja) => {
                          const matchCar = selectedObra.caratulas.find(
                            (c) =>
                              c.letra.trim().toUpperCase() ===
                              hoja.caratulaLetra.trim().toUpperCase()
                          );
                          const piezasCount = (matchCar?.piezas || []).filter((p) => {
                            const n = parseInt(p.ensayoNumero, 10);
                            return !isNaN(n) && n >= hoja.utDesde && n <= hoja.utHasta;
                          }).length;

                          return (
                            <tr key={hoja.id} className="hover:bg-slate-50">
                              <td className="py-2 px-2.5 text-center font-mono font-bold text-slate-900">
                                {hoja.numeroHoja}
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="text"
                                  value={hoja.caratulaLetra}
                                  onChange={(e) =>
                                    handleUpdateHojaResumen(selectedObra.id, hoja.id, {
                                      caratulaLetra: e.target.value.toUpperCase(),
                                    })
                                  }
                                  className="w-10 text-center border border-slate-200 rounded py-1 font-bold uppercase text-slate-900"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="text"
                                  value={hoja.lote}
                                  onChange={(e) =>
                                    handleUpdateHojaResumen(selectedObra.id, hoja.id, {
                                      lote: e.target.value,
                                    })
                                  }
                                  placeholder="-"
                                  className="w-14 text-center border border-slate-200 rounded py-1 text-slate-800"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={1}
                                  value={hoja.utDesde}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    if (!isNaN(val)) {
                                      handleUpdateHojaResumen(selectedObra.id, hoja.id, {
                                        utDesde: val,
                                      });
                                    }
                                  }}
                                  className="w-14 text-center border border-slate-200 rounded py-1 font-mono font-semibold text-slate-800"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={1}
                                  value={hoja.utHasta}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value, 10);
                                    if (!isNaN(val)) {
                                      handleUpdateHojaResumen(selectedObra.id, hoja.id, {
                                        utHasta: val,
                                      });
                                    }
                                  }}
                                  className="w-14 text-center border border-slate-200 rounded py-1 font-mono font-semibold text-slate-800"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="text"
                                  value={hoja.mesRegistro}
                                  onChange={(e) =>
                                    handleUpdateHojaResumen(selectedObra.id, hoja.id, {
                                      mesRegistro: e.target.value,
                                    })
                                  }
                                  placeholder="nov-26"
                                  className="w-16 text-center border border-slate-200 rounded py-1 text-slate-700"
                                />
                              </td>
                              <td className="py-2 px-2.5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setActiveHoja(hoja.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-700 dark:bg-slate-700 dark:hover:bg-blue-600 text-white font-semibold whitespace-nowrap"
                                    title={`Abrir Hoja Resumen Nº ${hoja.numeroHoja} (${piezasCount} piezas)`}
                                  >
                                    <Eye className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Hoja Resumen</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteHojaResumen(selectedObra.id, hoja.id)}
                                    title="Eliminar Hoja Resumen"
                                    className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: CARÁTULAS Y PIEZAS */}
        {obraDetailTab === 'caratulas' && (
          <>
            {/* Drag & Drop Banner for Croquis Images */}
            <div
              onDragOver={(e) => {
                if (e.dataTransfer?.types?.includes('Files')) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (!isDraggingCroquisZone) setIsDraggingCroquisZone(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingCroquisZone(false);
                }
              }}
              onDrop={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingCroquisZone(false);
                const droppedItems = await extractFilesFromDataTransfer(e.dataTransfer);
                if (droppedItems.length > 0) {
                  await handleImportFolderFiles(droppedItems, {
                    fixedObraId: selectedObra.id,
                    fallbackObraNombre: selectedObra.nombre,
                  });
                }
              }}
              onClick={() => folderObraInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  folderObraInputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                isDraggingCroquisZone
                  ? 'border-emerald-500 bg-emerald-50/70 text-emerald-900'
                  : 'border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FolderUp className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  <strong className="text-slate-800">
                    Carga por carpeta o imágenes:
                  </strong>{' '}
                  arrastrá una carpeta entera (subcarpetas por carátula, archivo{' '}
                  <span className="font-mono font-semibold text-slate-800">logo</span> y croquis) o imágenes{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {selectedObra.nombre}-A-C76522-4
                  </span>
                  .
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-teal-700">
                  {isImportingFolder ? 'Procesando carpeta...' : 'Seleccionar carpeta'}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    croquisImagesObraInputRef.current?.click();
                  }}
                  className="text-[11px] font-semibold text-emerald-700 hover:underline px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200"
                >
                  {isImportingCroquis ? 'Procesando...' : 'Solo imágenes'}
                </button>
              </div>
            </div>
            {/* Add Carátula Form */}
            {showNewCaratulaForm && (
              <form
                onSubmit={handleCreateCaratula}
                className="bg-white border border-blue-200 rounded-xl p-5 space-y-4 text-xs"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Nueva Carátula en {selectedObra.nombre}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Letra</label>
                    <input
                      type="text"
                      value={newCarLetra}
                      onChange={(e) => setNewCarLetra(e.target.value)}
                      placeholder={String.fromCharCode(65 + selectedObra.caratulas.length)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold uppercase text-slate-900"
                    />
                  </div>
                  <div className="md:col-span-6">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Descripción / Alcance
                    </label>
                    <input
                      type="text"
                      value={newCarTitulo}
                      onChange={(e) => setNewCarTitulo(e.target.value)}
                      placeholder="Ej. Cordones con soldadura P.C."
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                      required
                    />
                  </div>
                  <div className="md:col-span-4 flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setNewCarPC((v) => !v)}
                      className={`flex-1 py-2 px-2.5 rounded-lg border font-semibold ${
                        newCarPC
                          ? 'bg-blue-50 border-blue-600 text-blue-800'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      Cordones P.C.
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewCarEmpalme((v) => !v)}
                      className={`flex-1 py-2 px-2.5 rounded-lg border font-semibold ${
                        newCarEmpalme
                          ? 'bg-blue-50 border-blue-600 text-blue-800'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      Empalme a tope
                    </button>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewCaratulaForm(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                  >
                    Guardar Carátula
                  </button>
                </div>
              </form>
            )}

            {/* Carátulas List */}
            {selectedObra.caratulas.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700">
                  Esta obra aún no tiene carátulas configuradas.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewCaratulaForm(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear Primera Carátula</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {selectedObra.caratulas.map((car) => {
                  const totalCarPiezas = car.piezas.length;
                  const aprobadas = car.piezas.filter(
                    (p) => p.reportData?.resultadoEnsayo === 'APROBADO'
                  ).length;
                  const condicionales = car.piezas.filter(
                    (p) => p.reportData?.resultadoEnsayo === 'CONDICIONAL'
                  ).length;
                  const rechazadas = car.piezas.filter(
                    (p) => p.reportData?.resultadoEnsayo === 'RECHAZADO'
                  ).length;
                  const evaluadas = aprobadas + condicionales + rechazadas;
                  const pendientesCar = Math.max(0, totalCarPiezas - evaluadas);
                  const pct =
                    totalCarPiezas > 0
                      ? Math.round((evaluadas / totalCarPiezas) * 100)
                      : 0;
                  const aprobPct =
                    totalCarPiezas > 0 ? (aprobadas / totalCarPiezas) * 100 : 0;
                  const condPct =
                    totalCarPiezas > 0 ? (condicionales / totalCarPiezas) * 100 : 0;
                  const rechPct =
                    totalCarPiezas > 0 ? (rechazadas / totalCarPiezas) * 100 : 0;
                  const nextUt = getNextUtNumber(car);
                  const ultimoReg = nextUt - 1;

                  return (
                    <div
                      key={car.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4 card-float"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-bold text-sm flex items-center justify-center shrink-0">
                              {car.letra}
                            </span>
                            <div className="flex-1 min-w-0">
                              <label className="block text-[11px] font-medium text-slate-500">
                                Configuración Carátula {car.letra}
                              </label>
                              <input
                                type="text"
                                value={car.titulo}
                                onChange={(e) =>
                                  handleUpdateCaratula(selectedObra.id, car.id, {
                                    titulo: e.target.value,
                                  })
                                }
                                placeholder="Descripción de carátula..."
                                className="w-full font-bold text-sm text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none py-0.5 bg-transparent"
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteCaratula(selectedObra.id, car.id)}
                            title="Eliminar carátula"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Carátula Preset Parameters */}
                        <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-100">
                          <label className="flex items-center justify-between border border-slate-200 rounded-lg px-2.5 py-2 cursor-pointer hover:bg-slate-50">
                            <span className="font-medium text-slate-700">Cordones con P.C.</span>
                            <input
                              type="checkbox"
                              checked={car.cordonesSoldaduraPC}
                              onChange={(e) =>
                                handleUpdateCaratula(selectedObra.id, car.id, {
                                  cordonesSoldaduraPC: e.target.checked,
                                })
                              }
                              className="accent-blue-600"
                            />
                          </label>

                          <label className="flex items-center justify-between border border-slate-200 rounded-lg px-2.5 py-2 cursor-pointer hover:bg-slate-50">
                            <span className="font-medium text-slate-700">Empalme a tope</span>
                            <input
                              type="checkbox"
                              checked={car.empalmeATope}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                handleUpdateCaratula(selectedObra.id, car.id, {
                                  empalmeATope: checked,
                                  ...(!car.croquisCustomImage
                                    ? {
                                        croquisPiezaTipo: checked
                                          ? 'empalme_tope_wah'
                                          : 'custom',
                                      }
                                    : {}),
                                  ...(checked && car.numeroDetalles === 2
                                    ? { numeroDetalles: 3 }
                                    : {}),
                                });
                              }}
                              className="accent-blue-600"
                            />
                          </label>

                          <div className="col-span-2">
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Croquis predeterminado
                            </label>
                            <select
                              value={car.croquisPiezaTipo}
                              onChange={(e) => {
                                const nextTipo = e.target.value as ReportData['croquisPiezaTipo'];
                                handleUpdateCaratula(selectedObra.id, car.id, {
                                  croquisPiezaTipo: nextTipo,
                                  ...(nextTipo !== 'custom' ? { croquisCustomImage: null } : {}),
                                });
                              }}
                              className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white"
                            >
                              <option value="empalme_tope_wah">Empalme a tope WAH</option>
                              <option value="custom">Subir croquis personalizado</option>
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setUploadTargetCaratulaId(car.id);
                              caratulaCroquisInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-700 font-medium"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>
                              {car.croquisCustomImage
                                ? 'Cambiar plano PDF/imagen base'
                                : 'Asignar plano PDF/imagen base'}
                            </span>
                          </button>

                          {car.croquisCustomImage && (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              Plano cargado
                            </span>
                          )}
                        </div>

                        {(() => {
                          const carThicknesses = getCaratulaThicknessSummary(car);
                          if (carThicknesses.length === 0) return null;
                          return (
                            <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 tabular-nums">
                              <span className="font-semibold text-slate-700">Espesores: </span>
                              <span>
                                {carThicknesses
                                  .map(
                                    (t) =>
                                      `${t.espesores} mm (${
                                        t.count > 0 ? `${t.count}` : 'plantilla'
                                      }${t.lote ? ` · Lote ${t.lote}` : ''})`
                                  )
                                  .join(' · ')}
                              </span>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Progress + Footer action */}
                      <div className="pt-3 border-t border-slate-100 space-y-2.5">
                        {totalCarPiezas > 0 && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                              <span>
                                Avance: <strong className="text-slate-800">{evaluadas}</strong> /{' '}
                                {totalCarPiezas} evaluadas
                              </span>
                              <span className="font-semibold text-slate-700">{pct}%</span>
                            </div>
                            <div
                              className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex"
                              title={`${aprobadas} aprobadas · ${condicionales} condicionales · ${rechazadas} rechazadas · ${pendientesCar} pendientes`}
                            >
                              {aprobadas > 0 && (
                                <div
                                  className="h-full bg-emerald-500 transition-all duration-300"
                                  style={{ width: `${aprobPct}%` }}
                                />
                              )}
                              {condicionales > 0 && (
                                <div
                                  className="h-full bg-amber-400 transition-all duration-300"
                                  style={{ width: `${condPct}%` }}
                                />
                              )}
                              {rechazadas > 0 && (
                                <div
                                  className="h-full bg-red-500 transition-all duration-300"
                                  style={{ width: `${rechPct}%` }}
                                />
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-600 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span>{aprobadas} aprob.</span>
                              </span>
                              {condicionales > 0 && (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                                  <span>{condicionales} cond.</span>
                                </span>
                              )}
                              {rechazadas > 0 && (
                                <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                                  <span className="w-2 h-2 rounded-full bg-red-500" />
                                  <span>{rechazadas} rech.</span>
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <span className="w-2 h-2 rounded-full bg-slate-300" />
                                <span>{pendientesCar} pend.</span>
                              </span>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="text-xs text-slate-600 tabular-nums">
                            {totalCarPiezas > 0 || !car.cantidadPiezas ? (
                              <>
                                <span className="font-bold text-slate-900">{totalCarPiezas}</span> piezas
                                {car.cantidadPiezas ? (
                                  <span className="text-slate-500">
                                    {' '}
                                    ({car.cantidadPiezas} carátula)
                                  </span>
                                ) : null}
                              </>
                            ) : (
                              <>
                                <span className="font-bold text-slate-900">
                                  {car.cantidadPiezas}
                                </span>{' '}
                                piezas (carátula)
                                {car.cantidadEvaluar ? (
                                  <span className="text-slate-500">
                                    {' '}
                                    · {car.cantidadEvaluar} a eval.
                                  </span>
                                ) : null}
                              </>
                            )}
                            <span className="mx-1.5">·</span>
                            <span className="font-semibold text-emerald-700">{aprobadas}</span> aprobadas
                            <span className="mx-1.5">·</span>
                            <span title="Último ensayo registrado">
                              Último UT:{' '}
                              <strong className="font-mono text-slate-900">{ultimoReg}</strong>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onExportApprovedPdf(selectedObra, car)}
                              title={
                                aprobadas > 0
                                  ? `Exportar ${aprobadas} pieza(s) aprobada(s) en 1 archivo PDF`
                                  : 'No hay piezas con control aprobado en esta carátula'
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                                aprobadas > 0
                                  ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-400 hover:bg-slate-100'
                              }`}
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Exportar todo a PDF</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setPiezaSearch('');
                                setPiezaStatusFilter('TODAS');
                                setSelectedCaratulaId(car.id);
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                            >
                              <span>Lista de Piezas</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // ============================================================================
  // NIVEL 1: LISTADO GENERAL DE OBRAS (TARJETAS DE OBRAS)
  // ============================================================================
  const filteredObras = obras.filter((o) => {
    const matchesEstado = estadoFilter === 'TODAS' || o.estado === estadoFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      o.nombre.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (o.cliente || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesEstado && matchesSearch;
  });

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12">
      {/* Section Header & Primary CTA */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 card-relief">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <FolderKanban className="w-4 h-4 text-blue-600" />
            <span>Gestión de Obras y Carátulas END</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">Obras</h2>
          <p className="text-xs text-slate-500">
            Seleccione una obra para configurar sus carátulas, cargar la lista de piezas y emitir los informes por ultrasonido.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isImportingFolder}
            onClick={() => folderGlobalInputRef.current?.click()}
            className="inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 shadow-xs"
            title="Seleccionar una carpeta entera para reconocer automáticamente obras, carátulas, croquis, PDFs y el archivo logo"
          >
            <FolderUp className="w-4 h-4" />
            <span>{isImportingFolder ? 'Procesando carpeta...' : '+ Importar Carpeta'}</span>
          </button>
          <input
            ref={folderGlobalInputRef}
            type="file"
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            multiple
            className="hidden"
            onChange={async (e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = '';
              if (files.length > 0) {
                await handleImportFolderFiles(filesToFolderItems(files));
              }
            }}
          />

          <button
            type="button"
            disabled={isImportingCroquis}
            onClick={() => croquisImagesGlobalInputRef.current?.click()}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 shadow-xs"
            title="Subir imágenes de croquis con formato obra-caratula-codigopieza-cant (ej. PAE-A-C76522-4) para crear/vincular Obra, Carátula, Piezas y Croquis"
          >
            <ImagePlus className="w-4 h-4" />
            <span>{isImportingCroquis ? 'Leyendo Img...' : '+ Importar Croquis (Img)'}</span>
          </button>
          <input
            ref={croquisImagesGlobalInputRef}
            type="file"
            accept="image/*,.png,.jpg,.jpeg,.webp,.bmp"
            multiple
            className="hidden"
            onChange={async (e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = '';
              if (files.length > 0) {
                await handleImportCroquisImages(files);
              }
            }}
          />

          <button
            type="button"
            disabled={isImportingPdfs}
            onClick={() => pdfGlobalInputRef.current?.click()}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 shadow-xs"
            title="Subir una o varias planillas PDF (RFA-09-52-01/07) para armar Obra, Carátula, Lista de Piezas y Croquis automáticamente"
          >
            <FileUp className="w-4 h-4" />
            <span>{isImportingPdfs ? 'Leyendo PDFs...' : '+ Importar Planillas PDF'}</span>
          </button>
          <input
            ref={pdfGlobalInputRef}
            type="file"
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => handleImportPdfFiles(e)}
          />

          <button
            type="button"
            onClick={() => obraFileInputRef.current?.click()}
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 px-3 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
            title="Importar estructura de Obra y Carátulas desde CSV, Excel o PDF"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>CSV / Excel / PDF</span>
          </button>
          <input
            ref={obraFileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.txt,.tsv,.pdf,application/pdf"
            className="hidden"
            onChange={handleImportObraFile}
          />

          <button
            type="button"
            onClick={() => setShowNewObraForm((v) => !v)}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Obra</span>
          </button>
        </div>
      </div>

      {/* Global Drag & Drop Banner for Entire Folders or Croquis Images */}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes('Files')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!isDraggingCroquisZone) setIsDraggingCroquisZone(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDraggingCroquisZone(false);
          }
        }}
        onDrop={async (e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDraggingCroquisZone(false);
          const droppedItems = await extractFilesFromDataTransfer(e.dataTransfer);
          if (droppedItems.length > 0) {
            await handleImportFolderFiles(droppedItems);
          }
        }}
        onClick={() => folderGlobalInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            folderGlobalInputRef.current?.click();
          }
        }}
        className={`rounded-xl border-2 border-dashed px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
          isDraggingCroquisZone
            ? 'border-teal-500 bg-teal-50/70 text-teal-900'
            : 'border-slate-300 bg-white hover:border-teal-400 hover:bg-teal-50/25 text-slate-600'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <FolderUp className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            <strong className="text-slate-800">
              Importación automática de carpeta o croquis:
            </strong>{' '}
            arrastrá o seleccioná una carpeta entera (reconoce croquis{' '}
            <span className="font-mono font-semibold text-slate-800">
              obra-caratula-codigopieza-cant
            </span>
            , subcarpetas de carátulas, PDFs y el archivo{' '}
            <span className="font-mono font-semibold text-slate-800">logo</span>).
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-teal-700">
            {isImportingFolder ? 'Procesando carpeta...' : 'Seleccionar carpeta'}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              croquisImagesGlobalInputRef.current?.click();
            }}
            className="text-[11px] font-semibold text-emerald-700 hover:underline px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200"
          >
            {isImportingCroquis ? 'Procesando...' : 'Solo imágenes'}
          </button>
        </div>
      </div>

      {/* Create New Obra Form */}
      {showNewObraForm && (
        <form
          onSubmit={handleCreateObra}
          className="bg-white border border-blue-200 rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Agregar Nueva Obra</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Nombre de Obra *</label>
              <input
                type="text"
                value={newObraNombre}
                onChange={(e) => setNewObraNombre(e.target.value)}
                placeholder="Ej. PAE / TECPETROL"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold uppercase text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                required
              />
            </div>

            <div className="md:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Cliente / Referencia</label>
              <input
                type="text"
                value={newObraCliente}
                onChange={(e) => setNewObraCliente(e.target.value)}
                placeholder="Opcional"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Carátulas iniciales</label>
              <input
                type="text"
                value={newObraCaratulasInput}
                onChange={(e) => setNewObraCaratulasInput(e.target.value)}
                placeholder="A, B, C"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold uppercase text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Estado</label>
              <select
                value={newObraEstado}
                onChange={(e) => setNewObraEstado(e.target.value as ObraEstado)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold text-slate-800 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="PLANIFICACION">Planificación</option>
                <option value="EN_PROCESO">En proceso</option>
                <option value="FINALIZADA">Finalizada</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowNewObraForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
            >
              Crear Obra
            </button>
          </div>
        </form>
      )}

      {/* Search & Estado Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar obra o cliente..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg text-xs">
          {(
            [
              { key: 'TODAS', label: 'Todas' },
              { key: 'PLANIFICACION', label: 'Planificación' },
              { key: 'EN_PROCESO', label: 'En proceso' },
              { key: 'FINALIZADA', label: 'Finalizada' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setEstadoFilter(tab.key)}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                estadoFilter === tab.key
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <input
        ref={obraLogoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleObraLogoInputChange}
      />

      {/* Obras Cards Grid */}
      {filteredObras.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No se encontraron obras con los filtros actuales.
          </p>
          <button
            type="button"
            onClick={() => setShowNewObraForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar Obra</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredObras.map((obra) => {
            const caratulasStr =
              obra.caratulas.length > 0
                ? obra.caratulas.map((c) => c.letra).join(' - ')
                : 'Sin carátulas';
            const totalPiezas = obra.caratulas.reduce(
              (acc, c) => acc + Math.max(c.piezas.length, c.cantidadPiezas || 0),
              0
            );
            const aprobadas = obra.caratulas.reduce(
              (acc, c) =>
                acc +
                c.piezas.filter((p) => p.reportData?.resultadoEnsayo === 'APROBADO').length,
              0
            );
            const condicionales = obra.caratulas.reduce(
              (acc, c) =>
                acc +
                c.piezas.filter((p) => p.reportData?.resultadoEnsayo === 'CONDICIONAL').length,
              0
            );
            const rechazadas = obra.caratulas.reduce(
              (acc, c) =>
                acc +
                c.piezas.filter((p) => p.reportData?.resultadoEnsayo === 'RECHAZADO').length,
              0
            );
            const evaluadas = aprobadas + condicionales + rechazadas;
            const pendientesObra = Math.max(0, totalPiezas - evaluadas);
            const aprobPct = totalPiezas > 0 ? (aprobadas / totalPiezas) * 100 : 0;
            const condPct = totalPiezas > 0 ? (condicionales / totalPiezas) * 100 : 0;
            const rechPct = totalPiezas > 0 ? (rechazadas / totalPiezas) * 100 : 0;
            const isDragOver = dragOverObraId === obra.id;

            return (
              <div
                key={obra.id}
                onDragEnter={(e) => {
                  if (e.dataTransfer?.types?.includes('Files')) {
                    e.preventDefault();
                    setDragOverObraId(obra.id);
                  }
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer?.types?.includes('Files')) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'copy';
                    if (dragOverObraId !== obra.id) {
                      setDragOverObraId(obra.id);
                    }
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverObraId((prev) => (prev === obra.id ? null : prev));
                  }
                }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDragOverObraId(null);
                  const droppedItems = await extractFilesFromDataTransfer(e.dataTransfer);
                  if (droppedItems.length === 1 && !droppedItems[0].relativePath.includes('/')) {
                    const single = droppedItems[0].file;
                    if (
                      single.type.startsWith('image/') ||
                      /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(single.name)
                    ) {
                      await handleAssignObraLogo(obra.id, single);
                      return;
                    }
                  }
                  if (droppedItems.length > 0) {
                    await handleImportFolderFiles(droppedItems, {
                      fixedObraId: obra.id,
                      fallbackObraNombre: obra.nombre,
                    });
                  }
                }}
                className={`relative rounded-xl p-5 flex flex-col justify-between space-y-4 card-float ${
                  isDragOver
                    ? 'bg-blue-50/40 border-2 border-dashed border-blue-500 ring-2 ring-blue-200'
                    : 'bg-white border border-slate-200 hover:border-slate-300'
                }`}
              >
                {isDragOver && (
                  <div className="pointer-events-none absolute inset-0 z-10 rounded-xl bg-blue-600/10 backdrop-blur-[1px] flex items-center justify-center p-4">
                    <div className="bg-white border border-blue-300 shadow-md rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-blue-700">
                      <ImagePlus className="w-4 h-4 text-blue-600" />
                      <span>Soltá aquí el logo del cliente</span>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-slate-500">Obra</div>
                      <h3 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                        {obra.nombre}
                      </h3>
                      {obra.cliente && (
                        <p className="text-xs text-slate-500 truncate">{obra.cliente}</p>
                      )}
                    </div>

                    <div className="flex items-start gap-1.5 shrink-0">
                      {obra.clienteLogo ? (
                        <div className="relative group/logo h-11 max-w-[116px] min-w-[48px] px-2 py-1 rounded-lg border border-slate-200 bg-white keep-light flex items-center justify-center">
                          <button
                            type="button"
                            onClick={() => {
                              setUploadLogoTargetObraId(obra.id);
                              obraLogoInputRef.current?.click();
                            }}
                            title="Cambiar logo del cliente (o arrastrá una imagen sobre la tarjeta)"
                            className="h-full w-full flex items-center justify-center cursor-pointer"
                          >
                            <img
                              src={obra.clienteLogo}
                              alt={`Logo ${obra.cliente || obra.nombre}`}
                              className="max-h-9 max-w-[100px] object-contain"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateObra(obra.id, (o) => ({ ...o, clienteLogo: null }));
                              onNotify('Logo del cliente quitado');
                            }}
                            title="Quitar logo"
                            className="opacity-0 group-hover/logo:opacity-100 focus:opacity-100 transition-opacity absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-700 hover:bg-red-600 text-white flex items-center justify-center shadow-xs"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadLogoTargetObraId(obra.id);
                            obraLogoInputRef.current?.click();
                          }}
                          title="Arrastrá el logo del cliente sobre esta tarjeta o hacé clic para seleccionarlo"
                          className="h-9 px-2 rounded-lg border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 text-slate-400 hover:text-blue-600 transition-colors inline-flex items-center gap-1 text-[10.5px] font-medium"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Logo</span>
                        </button>
                      )}

                      {confirmDeleteObraId === obra.id ? (
                        <div className="flex items-center gap-1 text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleDeleteObra(obra.id)}
                            className="px-2 py-1 rounded bg-red-600 text-white font-semibold"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteObraId(null)}
                            className="px-2 py-1 rounded border border-slate-300 text-slate-600"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteObraId(obra.id)}
                          title="Eliminar obra"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Carátulas & Stats */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Carátulas:</span>
                      <span className="font-mono font-bold text-slate-900">{caratulasStr}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Evaluadas / Total:</span>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        {evaluadas} / {totalPiezas} ({aprobadas} ok)
                      </span>
                    </div>
                    {totalPiezas > 0 && (
                      <div className="space-y-1">
                        <div
                          className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex"
                          title={`${aprobadas} aprobadas · ${condicionales} condicionales · ${rechazadas} rechazadas · ${pendientesObra} pendientes`}
                        >
                          {aprobadas > 0 && (
                            <div
                              className="h-full bg-emerald-500 transition-all duration-300"
                              style={{ width: `${aprobPct}%` }}
                            />
                          )}
                          {condicionales > 0 && (
                            <div
                              className="h-full bg-amber-400 transition-all duration-300"
                              style={{ width: `${condPct}%` }}
                            />
                          )}
                          {rechazadas > 0 && (
                            <div
                              className="h-full bg-red-500 transition-all duration-300"
                              style={{ width: `${rechPct}%` }}
                            />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span>{aprobadas} aprob.</span>
                          </span>
                          {condicionales > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <span className="w-2 h-2 rounded-full bg-amber-400" />
                              <span>{condicionales} cond.</span>
                            </span>
                          )}
                          {rechazadas > 0 && (
                            <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                              <span className="w-2 h-2 rounded-full bg-red-500" />
                              <span>{rechazadas} rech.</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <span className="w-2 h-2 rounded-full bg-slate-300" />
                            <span>{pendientesObra} pend.</span>
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Hojas Resumen:</span>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        {(obra.hojasResumen || []).length}
                      </span>
                    </div>
                  </div>

                  {/* Estado Selector inside Card */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-500">Estado:</span>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded border ${
                          ESTADO_META[obra.estado].badgeClass
                        }`}
                      >
                        {obra.estado === 'FINALIZADA' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : obra.estado === 'EN_PROCESO' ? (
                          <Clock className="w-3 h-3" />
                        ) : (
                          <Layers className="w-3 h-3" />
                        )}
                        <span>{ESTADO_META[obra.estado].label}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg text-[10.5px]">
                      {(['PLANIFICACION', 'EN_PROCESO', 'FINALIZADA'] as ObraEstado[]).map(
                        (est) => (
                          <button
                            key={est}
                            type="button"
                            onClick={() =>
                              updateObra(obra.id, (o) => ({ ...o, estado: est }))
                            }
                            className={`py-1 px-1.5 rounded font-semibold transition-colors whitespace-nowrap truncate ${
                              obra.estado === est
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {ESTADO_META[est].label}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                {/* Primary Card Action */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveHoja(null);
                    setObraDetailTab('caratulas');
                    setSelectedCaratulaId(null);
                    setSelectedObraId(obra.id);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 text-white font-semibold py-2.5 px-4 rounded-lg text-xs transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5 text-blue-400" />
                  <span>Entrar a la Obra</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
