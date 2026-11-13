import React, { useRef, useState } from 'react';
import {
  CaratulaConfig,
  ObraEstado,
  ObraItem,
  PiezaItem,
  ReportData,
} from '../types';
import {
  downloadPiezasTemplateCsv,
  parseObraFromFile,
  parsePiezasFromFile,
  parsePiezasFromText,
  readCroquisFileAsDataUrl,
} from '../utils';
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
  FolderKanban,
  ImagePlus,
  Layers,
  Plus,
  Search,
  Settings2,
  Trash2,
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
  onNotify: (msg: string) => void;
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
  columna_laminada: 'Columna Laminada',
  columna_els: 'Columna ELS',
  viga_i: 'Viga Armada I / Doble T',
  chapa_tope: 'Unión de Chapa a Tope',
  custom: 'Plano / Croquis Personalizado',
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
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<'TODAS' | ObraEstado>('TODAS');
  const [showNewObraForm, setShowNewObraForm] = useState(false);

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
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [piezaSearch, setPiezaSearch] = useState('');
  const [confirmDeleteObraId, setConfirmDeleteObraId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const obraFileInputRef = useRef<HTMLInputElement>(null);
  const caratulaCroquisInputRef = useRef<HTMLInputElement>(null);
  const [uploadTargetCaratulaId, setUploadTargetCaratulaId] = useState<string | null>(null);

  const selectedObra = obras.find((o) => o.id === selectedObraId) || null;
  const selectedCaratula =
    selectedObra?.caratulas.find((c) => c.id === selectedCaratulaId) || null;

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
      croquisPiezaTipo: letra === 'B' ? 'chapa_tope' : 'columna_laminada',
      croquisCustomImage: null,
      numeroDetalles: letra === 'B' ? 2 : 4,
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

  const handleImportObraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsedObra = await parseObraFromFile(file);
      if (!parsedObra) {
        onNotify('No se pudieron detectar carátulas en el archivo seleccionado');
      } else {
        onChangeObras([parsedObra, ...obras]);
        onNotify(
          `Obra "${parsedObra.nombre}" importada con ${parsedObra.caratulas.length} carátula(s)`
        );
      }
    } catch (err) {
      console.error('Error importando obra desde archivo', err);
      onNotify('Error al leer el archivo de obra');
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
      croquisPiezaTipo: newCarEmpalme ? 'chapa_tope' : 'columna_laminada',
      croquisCustomImage: null,
      numeroDetalles: newCarEmpalme ? 2 : 4,
      piezas: [],
    };

    updateObra(selectedObra.id, (o) => ({
      ...o,
      caratulas: [...o.caratulas, newCar],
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
      const dataUrl = await readCroquisFileAsDataUrl(file);
      if (dataUrl) {
        handleUpdateCaratula(selectedObra.id, uploadTargetCaratulaId, {
          croquisPiezaTipo: 'custom',
          croquisCustomImage: dataUrl,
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

  const getNextUtNumber = (caratula: CaratulaConfig): number => {
    const nums = caratula.piezas
      .map((p) => parseInt(p.ensayoNumero, 10))
      .filter((n) => !isNaN(n));
    return nums.length > 0 ? Math.max(...nums) + 1 : caratula.piezas.length + 1;
  };

  const handleAddPiezaManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObra || !selectedCaratula) return;
    const ident = newPiezaId.trim();
    if (!ident) return;

    const nextUt = newPiezaUt.trim() || String(getNextUtNumber(selectedCaratula));
    const newPieza: PiezaItem = {
      id: `pieza-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      identificacion: ident,
      descripcion: newPiezaDesc.trim() || selectedCaratula.titulo,
      ensayoNumero: nextUt,
      soldadorCuno: newPiezaSoldador.trim() || undefined,
    };

    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: [...selectedCaratula.piezas, newPieza],
    });

    setNewPiezaId('');
    setNewPiezaDesc('');
    setNewPiezaUt('');
    setNewPiezaSoldador('');
    onNotify(`Pieza "${ident}" agregada (UT Nº ${nextUt})`);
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
        handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
          piezas: [...selectedCaratula.piezas, ...imported],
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
    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: [...selectedCaratula.piezas, ...imported],
    });
    setPasteText('');
    setShowPasteModal(false);
    onNotify(`Se cargaron ${imported.length} pieza(s) en Carátula ${selectedCaratula.letra}`);
  };

  const handleDeletePieza = (piezaId: string) => {
    if (!selectedObra || !selectedCaratula) return;
    handleUpdateCaratula(selectedObra.id, selectedCaratula.id, {
      piezas: selectedCaratula.piezas.filter((p) => p.id !== piezaId),
    });
    onNotify('Pieza eliminada de la lista');
  };

  // ============================================================================
  // NIVEL 3: LISTA DE PIEZAS DE UNA CARÁTULA
  // ============================================================================
  if (selectedObra && selectedCaratula) {
    const filteredPiezas = selectedCaratula.piezas.filter((p) => {
      if (!piezaSearch.trim()) return true;
      const q = piezaSearch.toLowerCase();
      return (
        p.identificacion.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        p.ensayoNumero.toLowerCase().includes(q)
      );
    });

    const approvedCount = selectedCaratula.piezas.filter(
      (p) => p.reportData?.resultadoEnsayo === 'APROBADO'
    ).length;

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
                {selectedCaratula.piezas.length} piezas · {approvedCount} aprobadas
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              {selectedCaratula.cordonesSoldaduraPC && <span>Cordones con P.C.</span>}
              {selectedCaratula.cordonesSoldaduraPC && selectedCaratula.empalmeATope && (
                <span aria-hidden="true">·</span>
              )}
              {selectedCaratula.empalmeATope && <span>Empalme a tope</span>}
              <span aria-hidden="true">·</span>
              <span>Croquis: {CROQUIS_LABELS[selectedCaratula.croquisPiezaTipo]}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCaratula.numeroDetalles} detalles</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedCaratulaId(null)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Carátulas</span>
          </button>
        </div>

        {/* Carga Manual o Desde Archivo */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Configurar Lista de Piezas a Ensayar
              </h3>
              <p className="text-xs text-slate-500">
                Agregue piezas manualmente o importe una lista desde Excel (.xlsx/.xls), CSV o TXT.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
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
            <div className="sm:col-span-4">
              <label className="block font-semibold text-slate-700 mb-1">Descripción</label>
              <input
                type="text"
                value={newPiezaDesc}
                onChange={(e) => setNewPiezaDesc(e.target.value)}
                placeholder={selectedCaratula.titulo}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">UT Nº</label>
              <input
                type="text"
                value={newPiezaUt}
                onChange={(e) => setNewPiezaUt(e.target.value)}
                placeholder={String(getNextUtNumber(selectedCaratula))}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Soldador (cuño)</label>
              <input
                type="text"
                value={newPiezaSoldador}
                onChange={(e) => setNewPiezaSoldador(e.target.value)}
                placeholder="Opcional"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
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
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={piezaSearch}
                onChange={(e) => setPiezaSearch(e.target.value)}
                placeholder="Buscar pieza o UT Nº..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="text-xs text-slate-500">
              Seleccione una pieza para abrir su Planilla Digital END Ultrasonido
            </div>
          </div>

          {filteredPiezas.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                No hay piezas cargadas en Carátula {selectedCaratula.letra}
              </p>
              <p className="text-xs text-slate-500">
                Agregue una pieza manualmente arriba o importe un archivo Excel / CSV / TXT.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-4 w-24">UT Nº</th>
                    <th className="py-2.5 px-4">Identificación</th>
                    <th className="py-2.5 px-4">Descripción</th>
                    <th className="py-2.5 px-4">Soldador</th>
                    <th className="py-2.5 px-4">Dictamen</th>
                    <th className="py-2.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPiezas.map((pieza) => {
                    const dictamen = pieza.reportData?.resultadoEnsayo || '';
                    const isCurrent = activePiezaId === pieza.id;

                    return (
                      <tr
                        key={pieza.id}
                        className={`hover:bg-slate-50 transition-colors ${
                          isCurrent ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-800 tabular-nums">
                          {pieza.ensayoNumero || '-'}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {pieza.identificacion}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{pieza.descripcion}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {pieza.reportData?.soldadorCuno || pieza.soldadorCuno || '-'}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {dictamen === 'APROBADO' ? (
                            <span className="text-emerald-700">APROBADO</span>
                          ) : dictamen === 'RECHAZADO' ? (
                            <span className="text-red-700">RECHAZADO</span>
                          ) : dictamen === 'CONDICIONAL' ? (
                            <span className="text-amber-700">CONDICIONAL</span>
                          ) : (
                            <span className="text-slate-400">Pendiente</span>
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
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold whitespace-nowrap"
                            >
                              <span>Editar Planilla</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePieza(pieza.id)}
                              title="Eliminar pieza"
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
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
  // NIVEL 2: DENTRO DE LA OBRA — CONFIGURACIÓN DE CARÁTULAS
  // ============================================================================
  if (selectedObra) {
    const totalPiezas = selectedObra.caratulas.reduce((acc, c) => acc + c.piezas.length, 0);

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
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => setSelectedObraId(null)}
                className="hover:text-slate-900 hover:underline font-medium"
              >
                Obras
              </button>
              <span>/</span>
              <span className="font-semibold text-blue-700">{selectedObra.nombre}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="text-xl font-bold text-slate-900">Obra: {selectedObra.nombre}</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {selectedObra.caratulas.length} carátulas · {totalPiezas} piezas cargadas
              </span>
            </div>
            {selectedObra.cliente && (
              <p className="text-xs text-slate-500">Cliente / Ref.: {selectedObra.cliente}</p>
            )}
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
              onClick={() => setShowNewCaratulaForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Carátula</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedObraId(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver a Obras</span>
            </button>
          </div>
        </div>

        {/* Add Carátula Form */}
        {showNewCaratulaForm && (
          <form
            onSubmit={handleCreateCaratula}
            className="bg-white border border-blue-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">Nueva Carátula en {selectedObra.nombre}</h3>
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
              const aprobadas = car.piezas.filter(
                (p) => p.reportData?.resultadoEnsayo === 'APROBADO'
              ).length;

              return (
                <div
                  key={car.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <span className="w-9 h-9 rounded-lg bg-slate-900 text-white font-bold text-sm flex items-center justify-center shrink-0">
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
                          onChange={(e) =>
                            handleUpdateCaratula(selectedObra.id, car.id, {
                              empalmeATope: e.target.checked,
                            })
                          }
                          className="accent-blue-600"
                        />
                      </label>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Croquis predeterminado
                        </label>
                        <select
                          value={car.croquisPiezaTipo}
                          onChange={(e) =>
                            handleUpdateCaratula(selectedObra.id, car.id, {
                              croquisPiezaTipo: e.target.value as ReportData['croquisPiezaTipo'],
                            })
                          }
                          className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-800 bg-white"
                        >
                          <option value="columna_laminada">Columna Laminada</option>
                          <option value="columna_els">Columna ELS</option>
                          <option value="viga_i">Viga Armada I / Doble T</option>
                          <option value="chapa_tope">Unión de Chapa a Tope</option>
                          <option value="custom">Plano Personalizado</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Sectores / Detalles
                        </label>
                        <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateCaratula(selectedObra.id, car.id, {
                                numeroDetalles: 2,
                              })
                            }
                            className={`flex-1 py-1 rounded font-semibold ${
                              car.numeroDetalles === 2
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600'
                            }`}
                          >
                            2 (A-B)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateCaratula(selectedObra.id, car.id, {
                                numeroDetalles: 4,
                              })
                            }
                            className={`flex-1 py-1 rounded font-semibold ${
                              car.numeroDetalles === 4
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600'
                            }`}
                          >
                            4 (A-D)
                          </button>
                        </div>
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
                  </div>

                  {/* Footer action */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-600 tabular-nums">
                      <span className="font-bold text-slate-900">{car.piezas.length}</span> piezas
                      <span className="mx-1.5">·</span>
                      <span className="font-semibold text-emerald-700">{aprobadas}</span> aprobadas
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPiezaSearch('');
                        setSelectedCaratulaId(car.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <span>Lista de Piezas</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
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
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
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
            onClick={() => obraFileInputRef.current?.click()}
            className="inline-flex items-center gap-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
            title="Importar estructura de Obra y Carátulas desde CSV o Excel"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Importar Obra (CSV/Excel)</span>
          </button>
          <input
            ref={obraFileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.txt,.tsv"
            className="hidden"
            onChange={handleImportObraFile}
          />

          <button
            type="button"
            onClick={() => setShowNewObraForm((v) => !v)}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Obra</span>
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
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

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
            const totalPiezas = obra.caratulas.reduce((acc, c) => acc + c.piezas.length, 0);
            const aprobadas = obra.caratulas.reduce(
              (acc, c) =>
                acc +
                c.piezas.filter((p) => p.reportData?.resultadoEnsayo === 'APROBADO').length,
              0
            );

            return (
              <div
                key={obra.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Obra</div>
                      <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                        {obra.nombre}
                      </h3>
                      {obra.cliente && (
                        <p className="text-xs text-slate-500">{obra.cliente}</p>
                      )}
                    </div>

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

                  {/* Carátulas & Stats */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Carátulas:</span>
                      <span className="font-mono font-bold text-slate-900">{caratulasStr}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Piezas / Aprobadas:</span>
                      <span className="font-mono font-semibold text-slate-700 tabular-nums">
                        {totalPiezas} / {aprobadas}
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
                    setSelectedCaratulaId(null);
                    setSelectedObraId(obra.id);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold py-2.5 px-4 rounded-lg text-xs transition-colors"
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
