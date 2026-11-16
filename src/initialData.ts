import { ReportData, EnsayoRow, ReparacionRow, ObraItem } from './types';

const generateEmptyRows = (count: number): EnsayoRow[] => {
  return Array.from({ length: count }, (_, index) => ({
    id: `ensayo-${index + 1}`,
    lugarEnsayo: '',
    numFallas: '',
    profundidad: '',
    longitudAprox: '',
    gradoFallas: '',
  }));
};

const generateEmptyReparacionRows = (count: number): ReparacionRow[] => {
  return Array.from({ length: count }, (_, index) => ({
    id: `rep-${index + 1}`,
    numFallas: '',
    profundidad: '',
    longitudAprox: '',
    gradoFallas: '',
  }));
};

export const modeloActualizadoReport: ReportData = {
  tituloDoc: 'ENSAYO NO DESTRUCTIVO – MÉTODO ULTRASONIDO',
  codigoDoc: 'RFA-09-52-01/07',
  fechaFormatoPlanilla: '06/03/2026',
  emisor: 'MA',
  revisoFecha: '',
  revisoFirma: '',
  aproboFecha: '',
  aproboFirma: '',

  caratula: 'A',
  obra: 'PAE',

  instrumento: '',
  instrumentoOtroNombre: '',
  gananciaReferencia: '',
  gananciaExploracion: '',
  correccionTransferencia: '',
  rangoAplicado: '0 - 200',
  gananciaBarrido: '',

  soldadorCuno: '',
  operadorMSRSA: 'no aplicable',

  ensayoNumero: '',
  identificacionPieza: 'C41000/1',
  descripcionPieza: 'Columna Laminada',

  lugarEnsayoTexto: 'Cordones de soldadura con PC',
  cordonesSoldaduraPC: true,
  empalmeATope: false,
  espesoresEvaluados: '22.2',

  tablaRegistro: generateEmptyRows(16),
  tablaReparaciones: generateEmptyReparacionRows(16),

  indicacionesNoRelevantes: '',
  observacionesTextoAdicional: '',
  showOkStampTabla1: false,

  resultadoEnsayo: '',
  fechaEvaluacion: '',
  fechaAprobacion: '',

  responsableNombre: 'Carlos Morelli',
  responsableNivel: 'Nivel 2 Ultrasonido',
  responsableCertificacion: 'IRAM NM ISO 9712 01/2608-R24',
  responsableFirma: 'carlos_morelli',
  showResponsableStamp: false,

  croquisPiezaTipo: 'columna_laminada',
  croquisCustomImage: null,
  croquisTransform: { x: 0, y: 0, scale: 1 },
  croquisAnnotations: [],
  palpadorNormalEvaluacion: '',
  numeroDetalles: 4,
  detalleAEspesor: '22.2',
  detalleAStatus: 'VACIO',
  detalleALongSold: '',
  detalleBEspesor: '22.2',
  detalleBStatus: 'VACIO',
  detalleBLongSold: '',
  detalleCEspesor: '22.2',
  detalleCStatus: 'VACIO',
  detalleCLongSold: '',
  detalleDEspesor: '22.2',
  detalleDStatus: 'VACIO',
  detalleDLongSold: '',
  espesorAla: '22.5',
  espesorPlaca: '22.2',
  sumatoriaLongitudSoldadura: '1200',
};

export const sampleComaReport: ReportData = {
  tituloDoc: 'ENSAYO NO DESTRUCTIVO – MÉTODO ULTRASONIDO',
  codigoDoc: 'RFA-09-52-01/07',
  fechaFormatoPlanilla: '06/03/2026',
  emisor: 'MA',
  revisoFecha: '',
  revisoFirma: '',
  aproboFecha: '',
  aproboFirma: '',

  caratula: 'A',
  obra: 'PAE',

  instrumento: 'USM100',
  instrumentoOtroNombre: '',
  gananciaReferencia: '52',
  gananciaExploracion: '58',
  correccionTransferencia: '2',
  rangoAplicado: '0 - 60',
  gananciaBarrido: '4',

  soldadorCuno: 'SANDOVAL (23)',
  operadorMSRSA: 'no aplicable',

  ensayoNumero: '1',
  identificacionPieza: 'C41000/1',
  descripcionPieza: 'Columna Laminada',

  lugarEnsayoTexto: 'Cordones de soldadura con PC',
  cordonesSoldaduraPC: true,
  empalmeATope: false,
  espesoresEvaluados: '22.2',

  tablaRegistro: generateEmptyRows(16),
  tablaReparaciones: generateEmptyReparacionRows(16),

  indicacionesNoRelevantes: 'SI',
  observacionesTextoAdicional: '',
  showOkStampTabla1: true,

  resultadoEnsayo: 'APROBADO',
  fechaEvaluacion: '12/03/26',
  fechaAprobacion: '12/03/26',

  responsableNombre: 'Carlos Morelli',
  responsableNivel: 'Nivel 2 Ultrasonido',
  responsableCertificacion: 'IRAM NM ISO 9712 01/2608-R24',
  responsableFirma: 'carlos_morelli',
  showResponsableStamp: true,

  croquisPiezaTipo: 'columna_laminada',
  croquisCustomImage: null,
  croquisTransform: { x: 0, y: 0, scale: 1 },
  croquisAnnotations: [],
  palpadorNormalEvaluacion: 'aceptable',
  numeroDetalles: 4,
  detalleAEspesor: '22.2',
  detalleAStatus: 'OK',
  detalleALongSold: '',
  detalleBEspesor: '22.2',
  detalleBStatus: 'OK',
  detalleBLongSold: '',
  detalleCEspesor: '22.2',
  detalleCStatus: 'OK',
  detalleCLongSold: '',
  detalleDEspesor: '22.2',
  detalleDStatus: 'OK',
  detalleDLongSold: '',
  espesorAla: '22.5',
  espesorPlaca: '22.2',
  sumatoriaLongitudSoldadura: '1200',
};

export const blankReport: ReportData = {
  tituloDoc: 'ENSAYO NO DESTRUCTIVO – MÉTODO ULTRASONIDO',
  codigoDoc: 'RFA-09-52-01/07',
  fechaFormatoPlanilla: '06/03/2026',
  emisor: 'MA',
  revisoFecha: '',
  revisoFirma: '',
  aproboFecha: '',
  aproboFirma: '',

  caratula: '',
  obra: '',

  instrumento: 'USM100',
  instrumentoOtroNombre: '',
  gananciaReferencia: '',
  gananciaExploracion: '',
  correccionTransferencia: '',
  rangoAplicado: '',
  gananciaBarrido: '',

  soldadorCuno: '',
  operadorMSRSA: 'no aplicable',

  ensayoNumero: '1',
  identificacionPieza: '',
  descripcionPieza: '',

  lugarEnsayoTexto: 'Cordones de soldadura con PC',
  cordonesSoldaduraPC: true,
  empalmeATope: false,
  espesoresEvaluados: '',

  tablaRegistro: generateEmptyRows(16),
  tablaReparaciones: generateEmptyReparacionRows(16),

  indicacionesNoRelevantes: 'SI',
  observacionesTextoAdicional: '',
  showOkStampTabla1: false,

  resultadoEnsayo: 'APROBADO',
  fechaEvaluacion: new Date().toLocaleDateString('es-AR', { year: '2-digit', month: '2-digit', day: '2-digit' }),
  fechaAprobacion: new Date().toLocaleDateString('es-AR', { year: '2-digit', month: '2-digit', day: '2-digit' }),

  responsableNombre: 'Carlos Morelli',
  responsableNivel: 'Nivel 2 Ultrasonido',
  responsableCertificacion: 'IRAM NM ISO 9712 01/2608-R24',
  responsableFirma: 'carlos_morelli',
  showResponsableStamp: true,

  croquisPiezaTipo: 'columna_laminada',
  croquisCustomImage: null,
  croquisTransform: { x: 0, y: 0, scale: 1 },
  croquisAnnotations: [],
  palpadorNormalEvaluacion: 'aceptable',
  numeroDetalles: 4,
  detalleAEspesor: '',
  detalleAStatus: 'VACIO',
  detalleALongSold: '',
  detalleBEspesor: '',
  detalleBStatus: 'VACIO',
  detalleBLongSold: '',
  detalleCEspesor: '',
  detalleCStatus: 'VACIO',
  detalleCLongSold: '',
  detalleDEspesor: '',
  detalleDStatus: 'VACIO',
  detalleDLongSold: '',
  espesorAla: '',
  espesorPlaca: '',
  sumatoriaLongitudSoldadura: '',
};

export const initialObras: ObraItem[] = [
  {
    id: 'obra-pae',
    nombre: 'PAE',
    cliente: 'Pan American Energy',
    estado: 'EN_PROCESO',
    fechaCreacion: '06/03/2026',
    caratulas: [
      {
        id: 'car-pae-a',
        letra: 'A',
        titulo: 'Cordones con soldadura P.C.',
        cordonesSoldaduraPC: true,
        empalmeATope: false,
        croquisPiezaTipo: 'columna_laminada',
        croquisCustomImage: null,
        numeroDetalles: 4,
        piezas: [
          {
            id: 'pieza-pae-a-1',
            identificacion: 'C41000/1',
            descripcion: 'Columna Laminada',
            ensayoNumero: '1',
            soldadorCuno: '',
            reportData: {
              ...modeloActualizadoReport,
              ensayoNumero: '1',
            },
          },
        ],
      },
      {
        id: 'car-pae-b',
        letra: 'B',
        titulo: 'Empalme a tope de columnas laminadas',
        cordonesSoldaduraPC: false,
        empalmeATope: true,
        croquisPiezaTipo: 'chapa_tope',
        croquisCustomImage: null,
        numeroDetalles: 2,
        piezas: [],
      },
      {
        id: 'car-pae-c',
        letra: 'C',
        titulo: 'Vigas armadas / Almas y alas con P.C.',
        cordonesSoldaduraPC: true,
        empalmeATope: false,
        croquisPiezaTipo: 'viga_i',
        croquisCustomImage: null,
        numeroDetalles: 4,
        piezas: [],
      },
    ],
  },
];
