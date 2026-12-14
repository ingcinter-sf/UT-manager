export interface EnsayoRow {
  id: string;
  lugarEnsayo: string;
  numFallas: string;
  profundidad: string;
  longitudAprox: string;
  gradoFallas: string;
  confirmada?: boolean;
  reparacionConfirmada?: boolean;
  soldadorCuno?: string;
}

export interface ReparacionRow {
  id: string;
  numFallas: string;
  profundidad: string;
  longitudAprox: string;
  gradoFallas: string;
}

export interface DrawingAnnotation {
  id: string;
  type: 'circle' | 'arrow' | 'text' | 'badge';
  x: number;
  y: number;
  label?: string;
  color?: string;
}

export type DetailStatus = 'VACIO' | 'OK' | 'REPARAR' | 'REP_OK' | 'NA';

export interface ExtraDetailZone {
  espesor: string;
  status: DetailStatus;
  longSold?: string;
}

export interface ReportData {
  // Header Meta
  tituloDoc: string;
  codigoDoc: string;
  fechaFormatoPlanilla: string;
  emisor: string;
  revisoFecha: string;
  revisoFirma: string;
  aproboFecha: string;
  aproboFirma: string;

  // Carátula & Obra
  caratula: string;
  obra: string;

  // Instrumento y Sensibilidad
  instrumento: 'USM36' | 'USM100' | 'OTRO' | '';
  instrumentoOtroNombre: string;
  gananciaReferencia: string;
  gananciaExploracion: string;
  correccionTransferencia: string;
  rangoAplicado: string;
  gananciaBarrido: string;

  // Soldador
  soldadorCuno: string;
  soldadoresInvolucrados?: string[];
  soldadoresUnidadesEditadas?: Record<string, SoldadorUnitOverride>;
  operadorMSRSA: string;

  // Ensayo & Pieza
  ensayoNumero: string;
  identificacionPieza: string;
  descripcionPieza: string;

  // Lugar de ensayo
  lugarEnsayoTexto: string;
  cordonesSoldaduraPC: boolean;
  empalmeATope?: boolean;
  espesoresEvaluados: string;

  // Tablas
  tablaRegistro: EnsayoRow[];
  tablaReparaciones: ReparacionRow[];

  // Observaciones
  indicacionesNoRelevantes: 'SI' | 'NO' | '';
  observacionesTextoAdicional: string;
  showOkStampTabla1: boolean;

  // Footer Evaluación
  resultadoEnsayo: 'APROBADO' | 'RECHAZADO' | 'CONDICIONAL' | '';
  fechaEvaluacion: string;
  fechaAprobacion: string;
  fechaReparacion?: string;
  lote?: string;

  // Responsable
  responsableNombre: string;
  responsableNivel: string;
  responsableCertificacion: string;
  responsableFirma: string; // Base64 or preset key
  showResponsableStamp: boolean;

  // Página 2 - Croquis y datos adicionales
  croquisPiezaTipo: 'empalme_tope_wah' | 'custom';
  croquisCustomImage: string | null;
  croquisTransform?: {
    x: number;
    y: number;
    scale: number;
  };
  croquisAnnotations: DrawingAnnotation[];
  palpadorNormalEvaluacion: 'aceptable' | 'no_aceptable' | '';
  numeroDetalles: number;
  detallesActivos?: string[];
  detallesExtra?: Record<string, ExtraDetailZone>;
  detalleAEspesor: string;
  detalleAStatus: DetailStatus;
  detalleALongSold?: string;
  detalleBEspesor: string;
  detalleBStatus: DetailStatus;
  detalleBLongSold?: string;
  detalleCEspesor: string;
  detalleCStatus: DetailStatus;
  detalleCLongSold?: string;
  detalleDEspesor: string;
  detalleDStatus: DetailStatus;
  detalleDLongSold?: string;
  espesorAla: string;
  espesorPlaca: string;
  sumatoriaLongitudSoldadura: string;
}

export type ObraEstado = 'PLANIFICACION' | 'EN_PROCESO' | 'FINALIZADA';

export interface PiezaItem {
  id: string;
  identificacion: string;
  descripcion: string;
  ensayoNumero: string;
  soldadorCuno?: string;
  lote?: string;
  batchKey?: string;
  fechaReparacion?: string;
  reportData?: ReportData;
}

export interface HojaResumenItem {
  id: string;
  numeroHoja: number;
  caratulaLetra: string;
  lote: string;
  utDesde: number;
  utHasta: number;
  mesRegistro: string;
  tipoPieza?: string;
  cantidad?: string;
  cantidadEvaluar?: string;
}

export interface CaratulaConfig {
  id: string;
  letra: string;
  titulo: string;
  cordonesSoldaduraPC: boolean;
  empalmeATope: boolean;
  croquisPiezaTipo: ReportData['croquisPiezaTipo'];
  croquisCustomImage?: string | null;
  numeroDetalles: number;
  ultimoEnsayoRegistrado?: number;
  cantidadPiezas?: number;
  cantidadEvaluar?: number;
  loteQuantities?: Record<string, number>;
  loteEvalQuantities?: Record<string, number>;
  templateDefaults?: Partial<ReportData>;
  templateVariants?: Record<string, Partial<ReportData>>;
  piezas: PiezaItem[];
}

export interface ObraItem {
  id: string;
  nombre: string;
  cliente?: string;
  clienteLogo?: string | null;
  estado: ObraEstado;
  fechaCreacion: string;
  caratulas: CaratulaConfig[];
  hojasResumen?: HojaResumenItem[];
}

export interface SoldadorOption {
  nombre: string;
  cuno: string;
  label: string;
}

export interface SoldadorUnitOverride {
  aprobadas: number;
  rechazadas: number;
  fecha?: string;
  notas?: string;
}

export interface SoldadorManualRecord {
  id: string;
  soldadorLabel: string;
  fecha: string;
  obraNombre: string;
  caratulaLetra?: string;
  identificacionPieza: string;
  ensayoNumero?: string;
  longitudEvaluadaMm: number;
  aprobadas: number;
  rechazadas: number;
  notas?: string;
  updatedAt: string;
}
