import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  CaratulaConfig,
  DetailStatus,
  EnsayoRow,
  HojaResumenItem,
  ObraItem,
  PiezaItem,
  ReportData,
} from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Utility functions for CINTER Ultrasonic Inspection Report
 */

export const readCroquisFileAsDataUrl = async (file: File): Promise<string> => {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => resolve((event.target?.result as string) || '');
      reader.onerror = () => reject(new Error('No se pudo leer la imagen del croquis'));
      reader.readAsDataURL(file);
    });
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const page = await pdf.getPage(1);
  const baseViewport = page.getViewport({ scale: 1 });
  const targetMaxDim = 1800;
  const scale = Math.min(3, Math.max(1.5, targetMaxDim / Math.max(baseViewport.width, baseViewport.height)));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para renderizar el PDF');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  // Auto-trim outer white margins so PDF drawings fill the croquis area cleanly
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 4;
      if (imgData[idx] < 245 || imgData[idx + 1] < 245 || imgData[idx + 2] < 245) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX > minX && maxY > minY) {
    const pad = 16;
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

    const trimmed = document.createElement('canvas');
    trimmed.width = cropW;
    trimmed.height = cropH;
    const tCtx = trimmed.getContext('2d');
    if (tCtx) {
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, cropW, cropH);
      tCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
      return trimmed.toDataURL('image/png');
    }
  }

  return canvas.toDataURL('image/png');
};

export const getActiveDetailThicknesses = (data: ReportData): string[] => {
  const activeDetails: Array<{ status: DetailStatus; espesor: string }> = [
    { status: data.detalleAStatus, espesor: data.detalleAEspesor },
    { status: data.detalleBStatus, espesor: data.detalleBEspesor },
    ...(data.numeroDetalles === 4
      ? [
          { status: data.detalleCStatus, espesor: data.detalleCEspesor },
          { status: data.detalleDStatus, espesor: data.detalleDEspesor },
        ]
      : []),
  ];

  const unique: string[] = [];
  for (const item of activeDetails) {
    if (item.status === 'NA') continue;
    const normalized = (item.espesor || '').trim().replace(',', '.');
    if (normalized && !unique.includes(normalized)) {
      unique.push(normalized);
    }
  }

  return unique.sort((a, b) => {
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });
};

export const computeEspesoresEvaluadosFromDetalles = (data: ReportData): string => {
  return getActiveDetailThicknesses(data).join(' / ');
};

export const getMaxThicknessFromDetalles = (data: ReportData): string => {
  const thicknesses = getActiveDetailThicknesses(data);
  if (thicknesses.length === 0) return '';
  return thicknesses[thicknesses.length - 1];
};

export const hasAnyDetailLongSold = (data: ReportData): boolean => {
  const fields =
    data.numeroDetalles === 2
      ? [
          { status: data.detalleAStatus, longSold: data.detalleALongSold },
          { status: data.detalleBStatus, longSold: data.detalleBLongSold },
        ]
      : [
          { status: data.detalleAStatus, longSold: data.detalleALongSold },
          { status: data.detalleBStatus, longSold: data.detalleBLongSold },
          { status: data.detalleCStatus, longSold: data.detalleCLongSold },
          { status: data.detalleDStatus, longSold: data.detalleDLongSold },
        ];
  return fields.some((f) => f.status !== 'NA' && Boolean((f.longSold || '').trim()));
};

export const computeSumatoriaLongSold = (data: ReportData): string => {
  const fields =
    data.numeroDetalles === 2
      ? [
          { status: data.detalleAStatus, longSold: data.detalleALongSold },
          { status: data.detalleBStatus, longSold: data.detalleBLongSold },
        ]
      : [
          { status: data.detalleAStatus, longSold: data.detalleALongSold },
          { status: data.detalleBStatus, longSold: data.detalleBLongSold },
          { status: data.detalleCStatus, longSold: data.detalleCLongSold },
          { status: data.detalleDStatus, longSold: data.detalleDLongSold },
        ];

  let sum = 0;
  let hasNumeric = false;
  for (const item of fields) {
    if (item.status === 'NA') continue;
    const raw = (item.longSold || '').trim().replace(',', '.');
    if (!raw) continue;
    const val = parseFloat(raw);
    if (!isNaN(val)) {
      sum += val;
      hasNumeric = true;
    }
  }
  if (!hasNumeric) return '';
  return Number.isInteger(sum) ? sum.toString() : sum.toFixed(1);
};

export const hasEnsayoRowData = (row: EnsayoRow): boolean =>
  Boolean(
    row.lugarEnsayo?.trim() ||
      row.profundidad?.trim() ||
      row.longitudAprox?.trim() ||
      row.gradoFallas?.trim() ||
      row.confirmada ||
      row.reparacionConfirmada
  );

export const normalizeCorrelativeFallas = (rows: EnsayoRow[]): EnsayoRow[] => {
  let counter = 1;
  return rows.map((row) => {
    if (hasEnsayoRowData(row)) {
      const assigned = (counter++).toString();
      return row.numFallas === assigned ? row : { ...row, numFallas: assigned };
    }
    return row.numFallas === '' ? row : { ...row, numFallas: '' };
  });
};

type SectorKey = 'A' | 'B' | 'C' | 'D';
type SectorField = 'detalleAStatus' | 'detalleBStatus' | 'detalleCStatus' | 'detalleDStatus';

const SECTOR_FIELD_MAP: Record<SectorKey, SectorField> = {
  A: 'detalleAStatus',
  B: 'detalleBStatus',
  C: 'detalleCStatus',
  D: 'detalleDStatus',
};

export const computeShowOkStamp = (data: ReportData): boolean => {
  const activeSectors: SectorKey[] = data.numeroDetalles === 2 ? ['A', 'B'] : ['A', 'B', 'C', 'D'];
  const statuses: DetailStatus[] = activeSectors.map((sec) => data[SECTOR_FIELD_MAP[sec]]);
  const allSectorsApproved =
    statuses.every((s) => s === 'OK' || s === 'REP_OK' || s === 'NA') &&
    statuses.some((s) => s === 'OK' || s === 'REP_OK');
  const hasUnrepairedFlaw = data.tablaRegistro.some(
    (r) => hasEnsayoRowData(r) && !r.reparacionConfirmada
  );
  return allSectorsApproved && !hasUnrepairedFlaw;
};

export const syncSectorsFromTablaRegistro = (data: ReportData): ReportData => {
  const activeSectors: SectorKey[] = data.numeroDetalles === 2 ? ['A', 'B'] : ['A', 'B', 'C', 'D'];
  const flawRows = data.tablaRegistro.filter(hasEnsayoRowData);
  const anyFlawPresent = flawRows.length > 0;

  const updated: ReportData = { ...data };

  if (anyFlawPresent) {
    for (const sector of activeSectors) {
      const field = SECTOR_FIELD_MAP[sector];
      const sectorFlaws = flawRows.filter(
        (r) => r.lugarEnsayo.trim().toUpperCase() === sector
      );

      if (sectorFlaws.length > 0) {
        const allRepaired = sectorFlaws.every((r) => Boolean(r.reparacionConfirmada));
        updated[field] = allRepaired ? 'REP_OK' : 'REPARAR';
      } else if (updated[field] !== 'NA') {
        updated[field] = 'OK';
      }
    }
  } else {
    for (const sector of activeSectors) {
      const field = SECTOR_FIELD_MAP[sector];
      if (updated[field] === 'REPARAR' || updated[field] === 'REP_OK') {
        updated[field] = 'VACIO';
      }
    }
  }

  updated.showOkStampTabla1 = computeShowOkStamp(updated);
  if (updated.showOkStampTabla1) {
    updated.resultadoEnsayo = 'APROBADO';
  } else if (
    flawRows.some((r) => !r.reparacionConfirmada) &&
    updated.resultadoEnsayo === 'APROBADO'
  ) {
    updated.resultadoEnsayo = 'CONDICIONAL';
  }
  return updated;
};

export interface ThicknessRangeOption {
  thickness: string;
  inches: string;
  label: string;
  range: string;
  altRange?: string;
}

export const ESPESOR_RANGO_OPTIONS: ThicknessRangeOption[] = [
  { thickness: '7.9', inches: '5/16"', label: '7.9 mm (5/16")', range: '0 - 75', altRange: '0 - 100' },
  { thickness: '9.5', inches: '3/8"', label: '9.5 mm (3/8")', range: '0 - 100' },
  { thickness: '11.1', inches: '7/16"', label: '11.1 mm (7/16")', range: '0 - 100', altRange: '0 - 125' },
  { thickness: '12.7', inches: '1/2"', label: '12.7 mm (1/2")', range: '0 - 100', altRange: '0 - 125' },
  { thickness: '14.3', inches: '9/16"', label: '14.3 mm (9/16")', range: '0 - 125', altRange: '0 - 150' },
  { thickness: '15.9', inches: '5/8"', label: '15.9 mm (5/8")', range: '0 - 150' },
  { thickness: '17.5', inches: '11/16"', label: '17.5 mm (11/16")', range: '0 - 150', altRange: '0 - 175' },
  { thickness: '19.1', inches: '3/4"', label: '19.1 mm (3/4")', range: '0 - 175', altRange: '0 - 200' },
  { thickness: '20.6', inches: '13/16"', label: '20.6 mm (13/16")', range: '0 - 175', altRange: '0 - 200' },
  { thickness: '22.2', inches: '7/8"', label: '22.2 mm (7/8")', range: '0 - 200' },
  { thickness: '23.8', inches: '15/16"', label: '23.8 mm (15/16")', range: '0 - 200', altRange: '0 - 225' },
  { thickness: '25.4', inches: '1"', label: '25.4 mm (1")', range: '0 - 200', altRange: '0 - 225' },
  { thickness: '28.6', inches: '1-1/8"', label: '28.6 mm (1-1/8")', range: '0 - 250' },
  { thickness: '31.8', inches: '1-1/4"', label: '31.8 mm (1-1/4")', range: '0 - 250', altRange: '0 - 275' },
  { thickness: '34.9', inches: '1-3/8"', label: '34.9 mm (1-3/8")', range: '0 - 275', altRange: '0 - 300' },
  { thickness: '38.1', inches: '1-1/2"', label: '38.1 mm (1-1/2")', range: '0 - 300' },
];

export const formatSingleRange = (raw: string): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^\d+(?:[.,]\d+)?$/.test(trimmed)) {
    return `0 - ${trimmed}`;
  }
  const dashMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*-\s*(\d+(?:[.,]\d+)?)$/);
  if (dashMatch) {
    return `${dashMatch[1]} - ${dashMatch[2]}`;
  }
  return trimmed;
};

export const formatRangoAplicado = (raw: string): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const parts = trimmed
    .split('/')
    .map((p) => formatSingleRange(p))
    .filter(Boolean);
  return parts.join(' / ');
};

const extractRangeSortValue = (rangeStr: string): number => {
  const match = rangeStr.match(/-\s*(\d+(?:[.,]\d+)?)/);
  if (match) {
    const val = parseFloat(match[1].replace(',', '.'));
    return isNaN(val) ? Number.MAX_SAFE_INTEGER : val;
  }
  const num = parseFloat(rangeStr.replace(',', '.'));
  return isNaN(num) ? Number.MAX_SAFE_INTEGER : num;
};

export const getThicknessOption = (thickness: string): ThicknessRangeOption | null => {
  const normalized = (thickness || '').trim().replace(',', '.');
  return ESPESOR_RANGO_OPTIONS.find((opt) => opt.thickness === normalized) || null;
};

export const getSuggestedRangeByThickness = (thickness: string): string | null => {
  const match = getThicknessOption(thickness);
  return match ? match.range : null;
};

export const computeRangoAplicadoFromThicknesses = (thicknesses: string[]): string => {
  const uniqueRanges: string[] = [];
  for (const thickness of thicknesses) {
    const range = getSuggestedRangeByThickness(thickness);
    if (range && !uniqueRanges.includes(range)) {
      uniqueRanges.push(range);
    }
  }
  uniqueRanges.sort((a, b) => extractRangeSortValue(a) - extractRangeSortValue(b));
  return uniqueRanges.join(' / ');
};

export const getSuggestedRangoFromEspesores = (espesores: string): string | null => {
  const parts = (espesores || '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const computed = computeRangoAplicadoFromThicknesses(parts);
  return computed || null;
};

/**
 * Ganancia de exploración es siempre = ganancia de referencia + corrección por transferencia + ganancia adicional de barrido.
 */
export const calculateGananciaExploracion = (
  referencia: string,
  transferencia: string,
  barrido: string
): string => {
  const r = parseFloat((referencia || '').replace(',', '.'));
  const t = parseFloat((transferencia || '').replace(',', '.'));
  const b = parseFloat((barrido || '').replace(',', '.'));

  const valR = isNaN(r) ? 0 : r;
  const valT = isNaN(t) ? 0 : t;
  const valB = isNaN(b) ? 0 : b;

  if (!referencia && !transferencia && !barrido) return '';
  const total = valR + valT + valB;
  return Number.isInteger(total) ? total.toString() : total.toFixed(1);
};

export const buildReportForPieza = (
  obra: ObraItem,
  caratula: CaratulaConfig,
  pieza: PiezaItem,
  baseBlankReport: ReportData
): ReportData => {
  if (pieza.reportData) {
    return {
      ...pieza.reportData,
      obra: obra.nombre,
      caratula: caratula.letra,
      identificacionPieza: pieza.identificacion,
      descripcionPieza: pieza.descripcion || pieza.reportData.descripcionPieza,
      ensayoNumero: pieza.ensayoNumero || pieza.reportData.ensayoNumero,
      lote: pieza.reportData.lote ?? pieza.lote ?? '',
      fechaReparacion: pieza.reportData.fechaReparacion ?? pieza.fechaReparacion ?? '',
    };
  }

  return {
    ...baseBlankReport,
    obra: obra.nombre,
    caratula: caratula.letra,
    identificacionPieza: pieza.identificacion,
    descripcionPieza: pieza.descripcion || caratula.titulo,
    ensayoNumero: pieza.ensayoNumero,
    soldadorCuno: pieza.soldadorCuno || '',
    lote: pieza.lote || '',
    fechaReparacion: pieza.fechaReparacion || '',
    cordonesSoldaduraPC: caratula.cordonesSoldaduraPC,
    empalmeATope: caratula.empalmeATope,
    lugarEnsayoTexto:
      caratula.empalmeATope && !caratula.cordonesSoldaduraPC
        ? 'Empalme a tope'
        : baseBlankReport.lugarEnsayoTexto,
    croquisPiezaTipo: caratula.croquisPiezaTipo,
    croquisCustomImage: caratula.croquisCustomImage ?? null,
    numeroDetalles: baseBlankReport.numeroDetalles,
    indicacionesNoRelevantes: '',
    resultadoEnsayo: '',
    showOkStampTabla1: false,
    showResponsableStamp: true,
  };
};

export const MAX_PIEZAS_PER_HOJA_RESUMEN = 40;

const MONTHS_ES_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export const formatMesRegistro = (fechaStr?: string): string => {
  const raw = (fechaStr || '').trim();
  const match = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if (match) {
    const monthNum = parseInt(match[2], 10);
    const yearRaw = match[3];
    const yy = yearRaw.length === 4 ? yearRaw.slice(2) : yearRaw.padStart(2, '0');
    if (monthNum >= 1 && monthNum <= 12) {
      return `${MONTHS_ES_SHORT[monthNum - 1]}-${yy}`;
    }
  }
  const now = new Date();
  const mm = MONTHS_ES_SHORT[now.getMonth()];
  const yy = String(now.getFullYear()).slice(2);
  return `${mm}-${yy}`;
};

export const getNextUtForCaratula = (caratula: CaratulaConfig): number => {
  const maxPiezaUt = caratula.piezas
    .map((p) => parseInt(p.ensayoNumero, 10))
    .filter((n) => !isNaN(n))
    .reduce((acc, n) => Math.max(acc, n), 0);
  const lastRegistered = Number(caratula.ultimoEnsayoRegistrado || 0);
  const baseline = Math.max(isNaN(lastRegistered) ? 0 : lastRegistered, maxPiezaUt);
  return baseline + 1;
};

export const hasPiezaRepairs = (report?: ReportData): boolean => {
  if (!report) return false;
  const rowRepaired = Array.isArray(report.tablaRegistro)
    ? report.tablaRegistro.some((r) => Boolean(r.reparacionConfirmada))
    : false;
  const detailRepaired =
    report.detalleAStatus === 'REP_OK' ||
    report.detalleBStatus === 'REP_OK' ||
    report.detalleCStatus === 'REP_OK' ||
    report.detalleDStatus === 'REP_OK';
  return rowRepaired || detailRepaired;
};

export const getEffectiveFechaReparacion = (pieza: PiezaItem): string => {
  const explicit = (pieza.reportData?.fechaReparacion || pieza.fechaReparacion || '').trim();
  if (explicit) return explicit;
  if (hasPiezaRepairs(pieza.reportData) && pieza.reportData?.fechaAprobacion) {
    return pieza.reportData.fechaAprobacion;
  }
  return '';
};

export const syncObraWithReportUpdate = (
  obra: ObraItem,
  caratulaId: string,
  utStr: string,
  report: ReportData,
  shouldRegisterHoja: boolean
): ObraItem => {
  const caratula = obra.caratulas.find((c) => c.id === caratulaId);
  if (!caratula) return obra;

  const utNum = parseInt((utStr || report.ensayoNumero || '').trim(), 10);
  let nextCaratulas = obra.caratulas;

  if (!isNaN(utNum) && utNum > 0) {
    const currentLast = Number(caratula.ultimoEnsayoRegistrado || 0);
    if (utNum > currentLast) {
      nextCaratulas = obra.caratulas.map((c) =>
        c.id === caratulaId ? { ...c, ultimoEnsayoRegistrado: utNum } : c
      );
    }
  }

  let nextHojas = Array.isArray(obra.hojasResumen) ? [...obra.hojasResumen] : [];

  if (shouldRegisterHoja && !isNaN(utNum) && utNum > 0) {
    const letraNorm = caratula.letra.trim().toUpperCase();
    const loteNorm = (report.lote || '').trim();
    const mesRegistro = formatMesRegistro(report.fechaEvaluacion || report.fechaAprobacion);

    const alreadyCovered = nextHojas.some(
      (h) =>
        h.caratulaLetra.trim().toUpperCase() === letraNorm &&
        utNum >= h.utDesde &&
        utNum <= h.utHasta &&
        (!loteNorm || !h.lote || h.lote.trim() === loteNorm)
    );

    if (!alreadyCovered) {
      // Look for an open sheet for the same Caratula (and matching Lote if provided) with room (< 40)
      const candidateIdx = nextHojas
        .map((h, idx) => ({ h, idx }))
        .filter(({ h }) => {
          if (h.caratulaLetra.trim().toUpperCase() !== letraNorm) return false;
          const hLote = (h.lote || '').trim();
          if (loteNorm && hLote && hLote !== loteNorm) return false;
          const nextDesde = Math.min(h.utDesde, utNum);
          const nextHasta = Math.max(h.utHasta, utNum);
          return nextHasta - nextDesde + 1 <= MAX_PIEZAS_PER_HOJA_RESUMEN;
        })
        .sort((a, b) => b.h.numeroHoja - a.h.numeroHoja)[0]?.idx;

      if (candidateIdx !== undefined) {
        const target = nextHojas[candidateIdx];
        const nextDesde = Math.min(target.utDesde, utNum);
        const nextHasta = Math.max(target.utHasta, utNum);
        nextHojas[candidateIdx] = {
          ...target,
          utDesde: nextDesde,
          utHasta: nextHasta,
          lote: target.lote || loteNorm,
          mesRegistro: target.mesRegistro || mesRegistro,
        };
      } else {
        const maxHojaNum = nextHojas.reduce((m, h) => Math.max(m, h.numeroHoja), 0);
        const lastSameCarLote = nextHojas
          .filter((h) => h.caratulaLetra.trim().toUpperCase() === letraNorm && h.lote)
          .slice(-1)[0]?.lote;

        const newHoja: HojaResumenItem = {
          id: `hoja-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          numeroHoja: maxHojaNum + 1,
          caratulaLetra: caratula.letra,
          lote: loteNorm || lastSameCarLote || '',
          utDesde: utNum,
          utHasta: utNum,
          mesRegistro,
          tipoPieza: caratula.titulo,
        };
        nextHojas.push(newHoja);
      }
    }
  }

  if (nextCaratulas === obra.caratulas && nextHojas.length === (obra.hojasResumen?.length ?? 0)) {
    // Compare shallow equality on hojasResumen items to avoid unnecessary re-renders
    const prevHojas = obra.hojasResumen || [];
    const hojasIdentical =
      prevHojas.length === nextHojas.length &&
      prevHojas.every(
        (h, i) =>
          h.utDesde === nextHojas[i].utDesde &&
          h.utHasta === nextHojas[i].utHasta &&
          h.lote === nextHojas[i].lote &&
          h.mesRegistro === nextHojas[i].mesRegistro
      );
    if (hojasIdentical) return obra;
  }

  return {
    ...obra,
    caratulas: nextCaratulas,
    hojasResumen: nextHojas,
  };
};

const normalizeHeaderKey = (val: unknown): string =>
  String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const mapRowsToPiezas = (
  rows: unknown[][],
  defaultDescripcion: string,
  startingUtNumber: number
): PiezaItem[] => {
  const cleanRows = rows
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
    .filter((r) => r.some((cell) => cell.length > 0));

  if (cleanRows.length === 0) return [];

  const firstRowNorm = cleanRows[0].map(normalizeHeaderKey);
  const idIdx = firstRowNorm.findIndex((h) =>
    ['identificacion', 'pieza', 'codigo', 'id', 'marca', 'elemento'].some((k) =>
      h.includes(k)
    )
  );
  const descIdx = firstRowNorm.findIndex((h) =>
    ['descripcion', 'detalle', 'nombre', 'tipo'].some((k) => h.includes(k))
  );
  const utIdx = firstRowNorm.findIndex((h) =>
    ['ut', 'ensayo', 'nro', 'numero'].some((k) => h === k || h.includes(k))
  );
  const soldIdx = firstRowNorm.findIndex((h) =>
    ['soldador', 'cuno'].some((k) => h.includes(k))
  );

  const hasHeader = idIdx !== -1 || descIdx !== -1 || utIdx !== -1;
  const dataRows = hasHeader ? cleanRows.slice(1) : cleanRows;

  let nextUt = startingUtNumber;
  const result: PiezaItem[] = [];

  dataRows.forEach((cols, idx) => {
    const colId = idIdx !== -1 ? cols[idIdx] : cols[0];
    const ident = (colId || '').trim();
    if (!ident) return;

    const colDesc = descIdx !== -1 ? cols[descIdx] : cols[1];
    const colUt = utIdx !== -1 ? cols[utIdx] : cols[2];
    const colSold = soldIdx !== -1 ? cols[soldIdx] : cols[3];

    const ensayoNum = (colUt || '').trim() || String(nextUt++);
    result.push({
      id: `pieza-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      identificacion: ident,
      descripcion: (colDesc || '').trim() || defaultDescripcion,
      ensayoNumero: ensayoNum,
      soldadorCuno: (colSold || '').trim() || undefined,
    });
  });

  return result;
};

export const parsePiezasFromText = (
  text: string,
  defaultDescripcion: string,
  startingUtNumber: number
): PiezaItem[] => {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows = lines.map((line) => {
    if (line.includes('\t')) return line.split('\t');
    if (line.includes(';')) return line.split(';');
    if (line.includes(',')) return line.split(',');
    return [line];
  });

  return mapRowsToPiezas(rows, defaultDescripcion, startingUtNumber);
};

export const parsePiezasFromFile = async (
  file: File,
  defaultDescripcion: string,
  startingUtNumber: number
): Promise<PiezaItem[]> => {
  const name = file.name.toLowerCase();

  if (name.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.piezas) ? parsed.piezas : [];
    let nextUt = startingUtNumber;
    return arr
      .filter((item: any) => item && (item.identificacion || item.identificacionPieza || item.pieza))
      .map((item: any, idx: number) => ({
        id: `pieza-${Date.now()}-${idx}`,
        identificacion: String(item.identificacion || item.identificacionPieza || item.pieza).trim(),
        descripcion: String(item.descripcion || item.descripcionPieza || defaultDescripcion).trim(),
        ensayoNumero: String(item.ensayoNumero || item.ut || nextUt++).trim(),
        soldadorCuno: item.soldadorCuno ? String(item.soldadorCuno).trim() : undefined,
      }));
  }

  if (name.endsWith('.txt') || name.endsWith('.tsv') || name.endsWith('.csv')) {
    const text = await file.text();
    return parsePiezasFromText(text, defaultDescripcion, startingUtNumber);
  }

  // Excel (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  return mapRowsToPiezas(rows, defaultDescripcion, startingUtNumber);
};

export const downloadPiezasTemplateCsv = (caratulaLetra: string, defaultDesc: string) => {
  const sampleRows = [
    ['Identificacion', 'Descripcion', 'UT Nro', 'Soldador'],
    ['C41000/1', defaultDesc || 'Columna Laminada', '1', 'SANDOVAL (23)'],
    ['C41000/2', defaultDesc || 'Columna Laminada', '2', 'SANDOVAL (23)'],
    ['C41000/3', defaultDesc || 'Columna Laminada', '3', ''],
  ];
  const csv = sampleRows.map((r) => r.join(';')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Plantilla_Piezas_Caratula_${caratulaLetra || 'A'}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

export const parseObraFromFile = async (file: File): Promise<ObraItem | null> => {
  const name = file.name.toLowerCase();
  let rows: string[][] = [];

  if (name.endsWith('.csv') || name.endsWith('.txt') || name.endsWith('.tsv')) {
    const rawText = (await file.text()).replace(/^\uFEFF/, '');
    const lines = rawText.split(/\r?\n/);
    const sample = lines.slice(0, 5).join('\n');
    const delimiter = sample.includes(';') ? ';' : sample.includes('\t') ? '\t' : ',';
    rows = lines.map((line) => line.split(delimiter).map((c) => c.trim()));
  } else {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return null;
    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
    rows = rawRows.map((r) =>
      Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []
    );
  }

  if (rows.length === 0) return null;

  // Find header row with CARATULA and DESCRIPCION (+ optional ULTIMO ENSAYO & right-side HOJAS table)
  let headerRowIdx = -1;
  let carCol = 0;
  let descCol = 1;
  let ultCol = -1;
  let hojaCol = -1;
  let hojaCarCol = -1;
  let loteCol = -1;
  let desdeCol = -1;
  let hastaCol = -1;
  let mesCol = -1;

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const norm = rows[i].map(normalizeHeaderKey);
    const cIdx = norm.findIndex((h) => h === 'caratula' || h.startsWith('caratula'));
    const dIdx = norm.findIndex((h) => h.includes('descripcion') || h.includes('detalle'));
    if (cIdx !== -1 && dIdx !== -1) {
      headerRowIdx = i;
      carCol = cIdx;
      descCol = dIdx;
      ultCol = norm.findIndex((h) => h.includes('ultimo') && h.includes('ensayo'));
      if (ultCol === -1) {
        ultCol = norm.findIndex((h) => h.includes('ultimo'));
      }

      hojaCol = norm.findIndex(
        (h) => h.includes('hoja') || h === 'n de hoja' || h === 'nro de hoja'
      );
      if (hojaCol !== -1) {
        for (let col = hojaCol + 1; col < norm.length; col++) {
          const cell = norm[col];
          if (hojaCarCol === -1 && (cell === 'caratula' || cell.startsWith('caratula'))) {
            hojaCarCol = col;
          } else if (loteCol === -1 && cell.includes('lote')) {
            loteCol = col;
          } else if (mesCol === -1 && cell.includes('mes')) {
            mesCol = col;
          } else if (desdeCol === -1 && cell.includes('registro') && cell.includes('ut')) {
            desdeCol = col;
            hastaCol = col + 1;
          }
        }
        // Check sub-header row (i + 1) for DESDE / HASTA
        const subNorm = (rows[i + 1] || []).map(normalizeHeaderKey);
        const subDesde = subNorm.findIndex((h, idx) => idx > hojaCol && h === 'desde');
        const subHasta = subNorm.findIndex((h, idx) => idx > hojaCol && h === 'hasta');
        if (subDesde !== -1) desdeCol = subDesde;
        if (subHasta !== -1) hastaCol = subHasta;
      }
      break;
    }
  }

  // Obra name: first non-empty cell before header row, or filename fallback
  let obraNombre = '';
  const limitRow = headerRowIdx > 0 ? headerRowIdx : Math.min(rows.length, 3);
  for (let i = 0; i < limitRow; i++) {
    const firstNonEmpty = rows[i].find((c) => c.length > 0);
    if (firstNonEmpty) {
      obraNombre = firstNonEmpty.toUpperCase();
      break;
    }
  }
  if (!obraNombre) {
    obraNombre = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').toUpperCase();
  }

  // Collect carátulas & merge continuation description rows (e.g. "(HEB300)", "(e= 4,8 y 9,5 mm)")
  const collected: Array<{
    letra: string;
    descParts: string[];
    ultimoEnsayo?: number;
  }> = [];
  const hojasResumen: HojaResumenItem[] = [];
  const startDataIdx = headerRowIdx !== -1 ? headerRowIdx + 1 : 1;

  for (let i = startDataIdx; i < rows.length; i++) {
    const row = rows[i];
    const carRaw = (row[carCol] || '').trim().toUpperCase();
    const descRaw = (row[descCol] || '').trim();
    const carNorm = normalizeHeaderKey(carRaw);

    if (carNorm !== 'desde' && carNorm !== 'hasta') {
      if (carRaw && /^[A-Z0-9]{1,4}$/.test(carRaw)) {
        const ultRaw = ultCol !== -1 ? (row[ultCol] || '').trim() : '';
        const ultParsed = ultRaw ? parseInt(ultRaw, 10) : NaN;
        collected.push({
          letra: carRaw,
          descParts: descRaw ? [descRaw] : [],
          ultimoEnsayo: !isNaN(ultParsed) && ultParsed > 0 ? ultParsed : undefined,
        });
      } else if (!carRaw && descRaw && collected.length > 0) {
        collected[collected.length - 1].descParts.push(descRaw);
      }
    }

    // Parse right-hand Hojas Resumen table if present
    if (hojaCol !== -1) {
      const hojaNumRaw = (row[hojaCol] || '').trim();
      const hojaNum = parseInt(hojaNumRaw, 10);
      const hojaCar = hojaCarCol !== -1 ? (row[hojaCarCol] || '').trim().toUpperCase() : '';
      const loteVal = loteCol !== -1 ? (row[loteCol] || '').trim() : '';
      const desdeRaw = desdeCol !== -1 ? (row[desdeCol] || '').trim() : '';
      const hastaRaw = hastaCol !== -1 ? (row[hastaCol] || '').trim() : '';
      const mesVal = mesCol !== -1 ? (row[mesCol] || '').trim() : '';

      const desdeNum = parseInt(desdeRaw, 10);
      const hastaNum = parseInt(hastaRaw, 10);

      if (!isNaN(hojaNum) && (hojaCar || !isNaN(desdeNum) || !isNaN(hastaNum))) {
        hojasResumen.push({
          id: `hoja-${Date.now()}-${i}-${hojaNum}`,
          numeroHoja: hojaNum,
          caratulaLetra: hojaCar,
          lote: loteVal,
          utDesde: !isNaN(desdeNum) ? desdeNum : !isNaN(hastaNum) ? hastaNum : 1,
          utHasta: !isNaN(hastaNum) ? hastaNum : !isNaN(desdeNum) ? desdeNum : 1,
          mesRegistro: mesVal,
        });
      }
    }
  }

  if (collected.length === 0) return null;

  const caratulas: CaratulaConfig[] = collected.map((item, idx) => {
    const titulo = item.descParts.join(' ').trim() || `Alcance Carátula ${item.letra}`;
    const lower = normalizeHeaderKey(titulo);
    const isEmpalme = lower.includes('empalme') || lower.includes('tope');
    const isPC =
      lower.includes('pc') ||
      lower.includes('p.c') ||
      lower.includes('cordon') ||
      !isEmpalme;

    const maxHastaInHojas = hojasResumen
      .filter((h) => h.caratulaLetra === item.letra)
      .reduce((max, h) => Math.max(max, h.utHasta), 0);

    const ultimoEnsayoRegistrado = Math.max(item.ultimoEnsayo || 0, maxHastaInHojas) || undefined;

    return {
      id: `car-${Date.now()}-${idx}`,
      letra: item.letra,
      titulo,
      cordonesSoldaduraPC: isPC,
      empalmeATope: isEmpalme,
      croquisPiezaTipo: isEmpalme ? 'chapa_tope' : 'columna_laminada',
      croquisCustomImage: null,
      numeroDetalles: isEmpalme ? 2 : 4,
      ultimoEnsayoRegistrado,
      piezas: [],
    };
  });

  // Attach default tipoPieza to imported hojasResumen from matching caratula
  const enrichedHojas = hojasResumen.map((h) => {
    const matchingCar = caratulas.find((c) => c.letra === h.caratulaLetra);
    return {
      ...h,
      tipoPieza: matchingCar?.titulo || '',
    };
  });

  const hasExistingActivity =
    caratulas.some((c) => (c.ultimoEnsayoRegistrado || 0) > 0) || enrichedHojas.length > 0;

  const today = new Date().toLocaleDateString('es-AR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return {
    id: `obra-${Date.now()}`,
    nombre: obraNombre,
    estado: hasExistingActivity ? 'EN_PROCESO' : 'PLANIFICACION',
    fechaCreacion: today,
    caratulas,
    hojasResumen: enrichedHojas,
  };
};

export const exportObraControlCsv = (obra: ObraItem) => {
  const hojas = [...(obra.hojasResumen || [])].sort((a, b) => a.numeroHoja - b.numeroHoja);
  const maxRows = Math.max(obra.caratulas.length, hojas.length, 6);

  const lines: string[] = [];
  lines.push(`${obra.nombre};;;;;;;;;;;;;;;`);
  lines.push(';;;;;;;;;;;;;;;');
  lines.push(
    'CARATULA;DESCRIPCION;ULTIMO ENSAYO REGISTRADO;;;Nº DE HOJA;CARATULA;LOTE;Nº DE REGISTRO DE UT;;MES DE REGISTRO'
  );
  lines.push(';;;;;;;;DESDE;HASTA;');

  for (let i = 0; i < maxRows; i++) {
    const car = obra.caratulas[i];
    const hoja = hojas[i];

    const leftCar = car ? car.letra : '';
    const leftDesc = car ? car.titulo.replace(/;/g, ',') : '';
    const leftUlt =
      car && car.ultimoEnsayoRegistrado ? String(car.ultimoEnsayoRegistrado) : '';

    const rightHoja = hoja ? String(hoja.numeroHoja) : String(i + 1);
    const rightCar = hoja ? hoja.caratulaLetra : '';
    const rightLote = hoja ? hoja.lote : '';
    const rightDesde = hoja ? String(hoja.utDesde) : '';
    const rightHasta = hoja ? String(hoja.utHasta) : '';
    const rightMes = hoja ? hoja.mesRegistro : '';

    lines.push(
      `${leftCar};${leftDesc};${leftUlt};;;${rightHoja};${rightCar};${rightLote};${rightDesde};${rightHasta};${rightMes}`
    );
  }

  const csv = lines.join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Control_Registros_${obra.nombre.replace(/\s+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

interface PdfTextCell {
  str: string;
  x: number;
  y: number;
}

interface PdfTextRow {
  y: number;
  items: PdfTextCell[];
  text: string;
}

const extractPdfTextRows = async (page: pdfjsLib.PDFPageProxy): Promise<PdfTextRow[]> => {
  const tc = await page.getTextContent();
  const cells: PdfTextCell[] = [];
  for (const rawItem of tc.items) {
    if (!('str' in rawItem) || !('transform' in rawItem)) continue;
    const str = (rawItem.str || '').replace(/\s+/g, ' ').trim();
    if (!str) continue;
    const transform = rawItem.transform as number[];
    cells.push({
      str,
      x: transform[4] ?? 0,
      y: transform[5] ?? 0,
    });
  }

  // Group into horizontal lines by y coordinate (top to bottom)
  cells.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfTextRow[] = [];
  for (const cell of cells) {
    const existing = rows.find((r) => Math.abs(r.y - cell.y) <= 3.5);
    if (existing) {
      existing.items.push(cell);
    } else {
      rows.push({ y: cell.y, items: [cell], text: '' });
    }
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => {
      const sorted = [...r.items].sort((a, b) => a.x - b.x);
      return {
        y: r.y,
        items: sorted,
        text: sorted.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim(),
      };
    });
};

const extractPage2CroquisImage = async (
  page: pdfjsLib.PDFPageProxy,
  page2Rows: PdfTextRow[],
  hasMultiZoneOrEF: boolean
): Promise<string | null> => {
  const baseViewport = page.getViewport({ scale: 1 });
  const targetWidth = 1150;
  const scale = Math.min(2.2, Math.max(1.4, targetWidth / baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  // Determine vertical crop bounds in PDF coordinates (bottom-left origin)
  const descRow = page2Rows.find((r) => normalizeHeaderKey(r.text).startsWith('descripcion:'));
  const palpadorBottomRow = page2Rows.find((r) => {
    const n = normalizeHeaderKey(r.text);
    return n.includes('aceptable') && r.y > baseViewport.height * 0.55;
  });

  // Find drawing top candidate right below Descripción / Palpador normal box
  let topPdfY = baseViewport.height * 0.71;
  if (descRow && palpadorBottomRow) {
    topPdfY = Math.min(descRow.y - 22, palpadorBottomRow.y - 10);
  } else if (descRow) {
    topPdfY = descRow.y - 22;
  }

  // Ensure any diagram label like ZONA 1 stays inside the top crop
  const zonaTopRow = page2Rows.find(
    (r) => normalizeHeaderKey(r.text).includes('zona 1') && r.y < (descRow?.y ?? 650)
  );
  if (zonaTopRow && topPdfY < zonaTopRow.y + 14) {
    topPdfY = zonaTopRow.y + 14;
  }

  // Find footer box top (Espesor Ala / Sumatoria)
  const footerTopRow = page2Rows
    .filter((r) => {
      const n = normalizeHeaderKey(r.text);
      return (n.includes('espesor ala') || n.includes('sumatoria longitud')) && r.y < baseViewport.height * 0.25;
    })
    .sort((a, b) => b.y - a.y)[0];

  let bottomPdfY = footerTopRow ? footerTopRow.y + 19 : baseViewport.height * 0.13;

  // For single-zone drawings with redundant bottom A..D empty boxes, crop just above that row
  if (!hasMultiZoneOrEF) {
    const bottomDetailRows = page2Rows.filter((r) =>
      /\b[A-D]\s*\(\s*e\s*=/i.test(r.text) && r.y < baseViewport.height * 0.42
    );
    if (bottomDetailRows.length > 0) {
      const maxLabelY = Math.max(...bottomDetailRows.map((r) => r.y));
      const minLabelY = Math.min(...bottomDetailRows.map((r) => r.y));
      if (maxLabelY - minLabelY < 16 && maxLabelY > bottomPdfY + 40) {
        bottomPdfY = maxLabelY + 14;
      }
    }
  }

  // Convert PDF crop rectangle [46 .. width-46, bottomPdfY .. topPdfY] to canvas pixels
  const leftPx = Math.max(0, Math.round(46 * scale));
  const rightPx = Math.min(canvas.width, Math.round((baseViewport.width - 46) * scale));
  const topPx = Math.max(0, Math.round((baseViewport.height - topPdfY) * scale));
  const bottomPx = Math.min(canvas.height, Math.round((baseViewport.height - bottomPdfY) * scale));

  if (rightPx <= leftPx + 40 || bottomPx <= topPx + 40) {
    return canvas.toDataURL('image/png');
  }

  const cropW = rightPx - leftPx;
  const cropH = bottomPx - topPx;
  const imgData = ctx.getImageData(leftPx, topPx, cropW, cropH).data;

  let minX = cropW;
  let minY = cropH;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < cropH; y++) {
    const rowOffset = y * cropW * 4;
    for (let x = 0; x < cropW; x++) {
      const idx = rowOffset + x * 4;
      if (imgData[idx] < 245 || imgData[idx + 1] < 245 || imgData[idx + 2] < 245) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX > minX && maxY > minY) {
    const pad = 14;
    const tx = Math.max(0, leftPx + minX - pad);
    const ty = Math.max(0, topPx + minY - pad);
    const tw = Math.min(canvas.width - tx, maxX - minX + 1 + pad * 2);
    const th = Math.min(canvas.height - ty, maxY - minY + 1 + pad * 2);

    const trimmed = document.createElement('canvas');
    trimmed.width = tw;
    trimmed.height = th;
    const tCtx = trimmed.getContext('2d');
    if (tCtx) {
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, tw, th);
      tCtx.drawImage(canvas, tx, ty, tw, th, 0, 0, tw, th);
      return trimmed.toDataURL('image/png');
    }
  }

  const fallback = document.createElement('canvas');
  fallback.width = cropW;
  fallback.height = cropH;
  const fCtx = fallback.getContext('2d');
  if (fCtx) {
    fCtx.fillStyle = '#ffffff';
    fCtx.fillRect(0, 0, cropW, cropH);
    fCtx.drawImage(canvas, leftPx, topPx, cropW, cropH, 0, 0, cropW, cropH);
    return fallback.toDataURL('image/png');
  }

  return canvas.toDataURL('image/png');
};

const inferCroquisPresetFromDesc = (
  descripcion: string,
  empalmeATope: boolean
): ReportData['croquisPiezaTipo'] => {
  const norm = normalizeHeaderKey(descripcion);
  if (empalmeATope || norm.includes('tope') || norm.includes('chapa')) return 'chapa_tope';
  if (norm.includes('els')) return 'columna_els';
  if (norm.includes('viga')) return 'viga_i';
  return 'columna_laminada';
};

export interface ParsedPdfPlanillaResult {
  fileName: string;
  obra: string;
  caratula: string;
  identificacionPieza: string;
  descripcionPieza: string;
  ensayoNumero: string;
  soldadorCuno: string;
  lote: string;
  cordonesSoldaduraPC: boolean;
  empalmeATope: boolean;
  espesoresEvaluados: string;
  reportData: ReportData;
}

export const parseCinterPdfPlanilla = async (
  file: File,
  baseBlankReport: ReportData
): Promise<ParsedPdfPlanillaResult | null> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  if (pdf.numPages < 1) return null;

  const page1 = await pdf.getPage(1);
  const page1Rows = await extractPdfTextRows(page1);
  const page2 = pdf.numPages >= 2 ? await pdf.getPage(2) : null;
  const page2Rows = page2 ? await extractPdfTextRows(page2) : [];

  const page1FullText = page1Rows.map((r) => r.text).join('\n');
  const page2FullText = page2Rows.map((r) => r.text).join('\n');

  let obra = '';
  let caratula = '';
  let codigoDoc = baseBlankReport.codigoDoc;
  let fechaFormatoPlanilla = baseBlankReport.fechaFormatoPlanilla;
  let emisor = baseBlankReport.emisor;
  let instrumento: ReportData['instrumento'] = '';
  let gananciaReferencia = '';
  let gananciaExploracion = '';
  let correccionTransferencia = '';
  let gananciaBarrido = '';
  let rangoAplicado = '';
  let soldadorCuno = '';
  let operadorMSRSA = baseBlankReport.operadorMSRSA;
  let ensayoNumero = '';
  let identificacionPieza = '';
  let descripcionPieza = '';
  let cordonesSoldaduraPC = true;
  let empalmeATope = false;
  let espesoresEvaluados = '';
  let resultadoEnsayo: ReportData['resultadoEnsayo'] = '';
  let fechaEvaluacion = '';
  let fechaAprobacion = '';

  // Header metadata
  const codeMatch = page1FullText.match(/C[oó]digo:\s*([A-Z0-9-/.]+)/i);
  if (codeMatch) codigoDoc = codeMatch[1].trim();
  const emisorMatch = page1FullText.match(/Emisor:\s*([A-Z0-9]+)/i);
  if (emisorMatch) emisor = emisorMatch[1].trim();
  const dateFmtMatch = page1FullText.match(/planilla\s+(\d{2}\/\d{2}\/\d{4})/i);
  if (dateFmtMatch) fechaFormatoPlanilla = dateFmtMatch[1].trim();

  // Obra & Carátula row
  for (const row of page1Rows) {
    const norm = normalizeHeaderKey(row.text);
    if (norm.includes('caratula') || /\bobra:/.test(norm)) {
      const carM = row.text.match(/car[aá]tula:\s*([A-Z0-9]{1,4})/i);
      if (carM) caratula = carM[1].toUpperCase();
      const obraM = row.text.match(/\bobra:\s*([A-Z0-9._\-\s]+)$/i);
      if (obraM) obra = obraM[1].trim().toUpperCase();
    }

    if (norm.startsWith('instrumento') && norm.includes('usm')) {
      const usm36Item = row.items.find((it) => normalizeHeaderKey(it.str).includes('usm36'));
      const usm100Item = row.items.find((it) => normalizeHeaderKey(it.str).includes('usm100'));
      const xMark = row.items.find((it) => it.str.trim().toUpperCase() === 'X');
      if (xMark && usm36Item && usm100Item) {
        instrumento = xMark.x < usm100Item.x ? 'USM36' : 'USM100';
      }
    }

    if (norm.includes('ganancia de referencia')) {
      const m = row.text.match(/Ganancia de referencia:\s*([0-9.,]+)\s*dB/i);
      if (m) gananciaReferencia = m[1].replace(',', '.');
    }
    if (norm.includes('correccion por transferencia')) {
      const m = row.text.match(/Correcci[oó]n por transferencia:\s*([0-9.,]+)\s*dB/i);
      if (m) correccionTransferencia = m[1].replace(',', '.');
      const mExp = row.text.match(/Ganancia de exploraci[oó]n:\s*([0-9.,]+)\s*dB/i);
      if (mExp) gananciaExploracion = mExp[1].replace(',', '.');
    }
    if (norm.includes('ganancia adicional de barrido')) {
      const m = row.text.match(/Ganancia adicional de barrido:\s*([0-9.,]+)\s*dB/i);
      if (m) gananciaBarrido = m[1].replace(',', '.');
      const mRango = row.text.match(/Rango aplicado\s*\(mm\):\s*(.+)$/i);
      if (mRango && mRango[1].trim()) {
        rangoAplicado = formatRangoAplicado(mRango[1].trim());
      }
    }

    if (norm.includes('soldador')) {
      const m = row.text.match(/Soldador\s*\(cu[nñ]o\):\s*(.+)$/i);
      if (m) soldadorCuno = m[1].trim();
    }
    if (norm.includes('operador')) {
      const m = row.text.match(/arco sumergido:\s*(.+)$/i);
      if (m) operadorMSRSA = m[1].trim();
    }

    if (norm.includes('identificacion pieza') || norm.includes('ensayo n')) {
      const idItem = row.items.find((it) =>
        normalizeHeaderKey(it.str).includes('identificacion')
      );
      const ensayoItem = row.items.find((it) => normalizeHeaderKey(it.str).includes('ensayo'));
      if (ensayoItem && idItem) {
        const between = row.items
          .filter((it) => it.x > ensayoItem.x && it.x < idItem.x)
          .map((it) => it.str)
          .join(' ')
          .trim();
        if (/^\d+$/.test(between)) {
          ensayoNumero = between;
        }
      }
      const idMatch = row.text.match(
        /Identificaci[oó]n\s*(?:pieza)?:\s*(.+?)(?=\s+Descripci[oó]n|$)/i
      );
      if (idMatch) identificacionPieza = idMatch[1].trim();
      const descMatch = row.text.match(/Descripci[oó]n\s*(?:pieza)?:\s*(.+)$/i);
      if (descMatch) descripcionPieza = descMatch[1].trim();
    }

    if (norm.includes('fecha evaluacion')) {
      const ensM = row.text.match(/Ensayo\s*:\s*(APROBADO|RECHAZADO|CONDICIONAL)/i);
      if (ensM) resultadoEnsayo = ensM[1].toUpperCase() as ReportData['resultadoEnsayo'];
      const feM = row.text.match(/Fecha evaluaci[oó]n:\s*(\d{2}\/\d{2}\/\d{2,4})/i);
      if (feM) fechaEvaluacion = feM[1];
    }
    if (norm.includes('fecha aprobacion')) {
      const faM = row.text.match(/Fecha aprobaci[oó]n:\s*(\d{2}\/\d{2}\/\d{2,4})/i);
      if (faM) fechaAprobacion = faM[1];
    }
  }

  // LUGAR DE ENSAYO & Espesores evaluados (mm)
  const lugarHeaderRow = page1Rows.find((r) => {
    const n = normalizeHeaderKey(r.text);
    return n.includes('cordones') || n.includes('empalme') || n.includes('espesores evaluados');
  });
  const tablaRegistroRow = page1Rows.find((r) =>
    normalizeHeaderKey(r.text).includes('tabla registro')
  );

  if (lugarHeaderRow) {
    const normLugar = normalizeHeaderKey(lugarHeaderRow.text);
    const hasCordonesCol = normLugar.includes('cordones') || normLugar.includes('pc');
    const hasEmpalmeCol = normLugar.includes('empalme') || normLugar.includes('tope');
    const espItem = lugarHeaderRow.items.find((it) =>
      normalizeHeaderKey(it.str).includes('espesores')
    );
    const espMinX = espItem ? espItem.x - 30 : 410;

    const valueRows = page1Rows.filter(
      (r) =>
        r.y < lugarHeaderRow.y - 4 &&
        r.y > (tablaRegistroRow ? tablaRegistroRow.y + 4 : lugarHeaderRow.y - 45)
    );

    const espParts: string[] = [];
    let hasX = false;
    for (const vr of valueRows) {
      for (const it of vr.items) {
        if (normalizeHeaderKey(it.str) === '(mm)') continue;
        if (it.x >= espMinX) {
          espParts.push(it.str);
        } else if (it.str.trim().toUpperCase() === 'X') {
          hasX = true;
        }
      }
    }

    if (espParts.length > 0) {
      espesoresEvaluados = espParts.join(' ').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
    }

    if (hasCordonesCol && !hasEmpalmeCol) {
      cordonesSoldaduraPC = hasX || true;
      empalmeATope = false;
    } else if (hasEmpalmeCol && !hasCordonesCol) {
      cordonesSoldaduraPC = false;
      empalmeATope = hasX || true;
    }
  }

  // Page 2 fallbacks & footer fields (Espesor Ala, Espesor Placa, Sumatoria, Detalles A-D)
  let espesorAla = '';
  let espesorPlaca = '';
  let sumatoriaLongitudSoldadura = '';

  if (page2Rows.length > 0) {
    for (const row of page2Rows) {
      const norm = normalizeHeaderKey(row.text);
      if (!identificacionPieza && norm.startsWith('identificacion:')) {
        const idM = row.text.match(/Identificaci[oó]n:\s*(.+?)(?=\s*\(UT|$)/i);
        if (idM) identificacionPieza = idM[1].trim();
      }
      if (!ensayoNumero && norm.includes('ut n')) {
        const utM = row.text.match(/\(UT\s*N[º°]?\s*(\d+)\s*\)/i);
        if (utM) ensayoNumero = utM[1];
      }
      if (!descripcionPieza && norm.startsWith('descripcion:')) {
        const dM = row.text.match(/Descripci[oó]n:\s*(.+)$/i);
        if (dM) descripcionPieza = dM[1].trim();
      }
      if (norm.includes('espesor ala')) {
        const alaM = row.text.match(
          /Espesor Ala\s*\(\s*mm\s*\)\s*:\s*(.+?)(?=\s+Espesor Placa|$)/i
        );
        if (alaM) {
          espesorAla = alaM[1].replace(/[–—]/g, '-').trim();
        }
        const placaM = row.text.match(/Espesor Placa\s*\(\s*mm\s*\)\s*:\s*(.+)$/i);
        if (placaM) {
          espesorPlaca = placaM[1].replace(/[–—]/g, '-').trim();
        }
      }
      if (norm.includes('sumatoria longitud')) {
        const sumM = row.text.match(/Sumatoria longitud[^:]*:\s*([0-9.,]+)/i);
        if (sumM) sumatoriaLongitudSoldadura = sumM[1].replace(',', '.');
      }
    }
  }

  // Fallback identification from filename (e.g. PC_C41000.pdf -> C41000)
  if (!identificacionPieza) {
    const cleanName = file.name.replace(/\.pdf$/i, '').replace(/^(PC|TOPE)[_-]+/i, '');
    identificacionPieza = cleanName || file.name.replace(/\.pdf$/i, '');
  }
  if (!descripcionPieza) {
    descripcionPieza = 'Columna Laminada';
  }
  if (!caratula) {
    caratula = 'A';
  }

  // Parse detail thicknesses A..D from Page 2
  const detailThickness: Partial<Record<'A' | 'B' | 'C' | 'D', string>> = {};
  const detailRegex = /\b([A-D])\s*\(\s*e\s*=\s*([0-9.,]+)\s*mm\s*\)/gi;
  let dMatch: RegExpExecArray | null;
  while ((dMatch = detailRegex.exec(page2FullText)) !== null) {
    const letter = dMatch[1].toUpperCase() as 'A' | 'B' | 'C' | 'D';
    const val = dMatch[2].replace(',', '.');
    if (!detailThickness[letter]) {
      detailThickness[letter] = val;
    }
  }

  const hasMultiZoneOrEF =
    /\bZONA\s*[12]\b/i.test(page2FullText) ||
    /\b[EF]\s*\(\s*e\s*=/i.test(page2FullText);

  const hasCOrD = Boolean(detailThickness.C || detailThickness.D) || hasMultiZoneOrEF;
  const numeroDetalles: 2 | 4 =
    detailThickness.A && detailThickness.B && !hasCOrD ? 2 : 4;

  // Suggest rangoAplicado from exact thickness match if not already set in PDF
  if (!rangoAplicado && espesoresEvaluados) {
    const suggested = getSuggestedRangoFromEspesores(espesoresEvaluados);
    if (suggested) {
      rangoAplicado = suggested;
    }
  }

  // Extract CAD croquis image from Page 2
  const croquisCustomImage = page2
    ? await extractPage2CroquisImage(page2, page2Rows, hasMultiZoneOrEF)
    : null;

  const fallbackEsp =
    detailThickness.A ||
    (espesoresEvaluados && !espesoresEvaluados.includes('-') ? espesoresEvaluados : '');

  const reportData: ReportData = {
    ...baseBlankReport,
    codigoDoc,
    fechaFormatoPlanilla,
    emisor,
    obra,
    caratula,
    instrumento,
    gananciaReferencia,
    gananciaExploracion,
    correccionTransferencia,
    gananciaBarrido,
    rangoAplicado,
    soldadorCuno,
    operadorMSRSA,
    ensayoNumero,
    identificacionPieza,
    descripcionPieza,
    cordonesSoldaduraPC,
    empalmeATope,
    lugarEnsayoTexto:
      empalmeATope && !cordonesSoldaduraPC ? 'Empalme a tope' : 'Cordones de soldadura con PC',
    espesoresEvaluados,
    resultadoEnsayo,
    fechaEvaluacion,
    fechaAprobacion,
    showOkStampTabla1: resultadoEnsayo === 'APROBADO',
    showResponsableStamp: Boolean(resultadoEnsayo),
    indicacionesNoRelevantes: resultadoEnsayo === 'APROBADO' ? 'SI' : '',
    croquisPiezaTipo: croquisCustomImage
      ? 'custom'
      : inferCroquisPresetFromDesc(descripcionPieza, empalmeATope),
    croquisCustomImage,
    croquisTransform: { x: 0, y: 0, scale: 1 },
    croquisAnnotations: [],
    numeroDetalles,
    detalleAEspesor: detailThickness.A || fallbackEsp,
    detalleBEspesor: detailThickness.B || fallbackEsp,
    detalleCEspesor: detailThickness.C || (numeroDetalles === 4 ? fallbackEsp : ''),
    detalleDEspesor: detailThickness.D || (numeroDetalles === 4 ? fallbackEsp : ''),
    detalleAStatus: 'VACIO',
    detalleBStatus: 'VACIO',
    detalleCStatus: 'VACIO',
    detalleDStatus: 'VACIO',
    espesorAla,
    espesorPlaca,
    sumatoriaLongitudSoldadura,
  };

  return {
    fileName: file.name,
    obra,
    caratula,
    identificacionPieza,
    descripcionPieza,
    ensayoNumero,
    soldadorCuno,
    lote: '',
    cordonesSoldaduraPC,
    empalmeATope,
    espesoresEvaluados,
    reportData,
  };
};

export interface BatchPdfImportOutcome {
  updatedObras: ObraItem[];
  addedCount: number;
  updatedCount: number;
  createdObras: string[];
  createdCaratulas: string[];
  targetObraId: string | null;
  targetCaratulaId: string | null;
}

export const applyImportedPdfsToObras = (
  currentObras: ObraItem[],
  parsedItems: ParsedPdfPlanillaResult[],
  options?: {
    fixedObraId?: string;
    fixedCaratulaId?: string;
  }
): BatchPdfImportOutcome => {
  let nextObras = [...currentObras];
  let addedCount = 0;
  let updatedCount = 0;
  const createdObras: string[] = [];
  const createdCaratulas: string[] = [];
  const touchedObraIds = new Set<string>();
  const touchedCaratulaIds = new Set<string>();

  const today = new Date().toLocaleDateString('es-AR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  for (const item of parsedItems) {
    // 1. Resolve target Obra
    let obraIdx = -1;
    if (options?.fixedObraId) {
      obraIdx = nextObras.findIndex((o) => o.id === options.fixedObraId);
    }
    if (obraIdx === -1 && item.obra) {
      obraIdx = nextObras.findIndex(
        (o) => o.nombre.trim().toUpperCase() === item.obra.trim().toUpperCase()
      );
    }
    if (obraIdx === -1) {
      const obraName = item.obra || 'OBRA IMPORTADA';
      const newObra: ObraItem = {
        id: `obra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nombre: obraName,
        estado: 'EN_PROCESO',
        fechaCreacion: today,
        caratulas: [],
        hojasResumen: [],
      };
      nextObras = [newObra, ...nextObras];
      obraIdx = 0;
      createdObras.push(obraName);
    }

    const targetObra = nextObras[obraIdx];
    touchedObraIds.add(targetObra.id);

    // 2. Resolve target Carátula
    let carIdx = -1;
    if (options?.fixedCaratulaId && options?.fixedObraId === targetObra.id) {
      carIdx = targetObra.caratulas.findIndex((c) => c.id === options.fixedCaratulaId);
    }
    if (carIdx === -1) {
      const carLetter = (item.caratula || 'A').trim().toUpperCase();
      carIdx = targetObra.caratulas.findIndex(
        (c) => c.letra.trim().toUpperCase() === carLetter
      );
      if (carIdx === -1) {
        const newCar: CaratulaConfig = {
          id: `car-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          letra: carLetter,
          titulo: item.cordonesSoldaduraPC
            ? 'Cordones con soldadura P.C.'
            : item.empalmeATope
            ? 'Empalme a tope'
            : `Alcance Carátula ${carLetter}`,
          cordonesSoldaduraPC: item.cordonesSoldaduraPC,
          empalmeATope: item.empalmeATope,
          croquisPiezaTipo: inferCroquisPresetFromDesc(item.descripcionPieza, item.empalmeATope),
          croquisCustomImage: null,
          numeroDetalles: item.reportData.numeroDetalles,
          piezas: [],
        };
        targetObra.caratulas = [...targetObra.caratulas, newCar];
        carIdx = targetObra.caratulas.length - 1;
        createdCaratulas.push(`${targetObra.nombre}-${carLetter}`);
      }
    }

    const targetCar = targetObra.caratulas[carIdx];
    touchedCaratulaIds.add(targetCar.id);

    // 3. Match existing Pieza by identificación or append new one
    const existingPiezaIdx = targetCar.piezas.findIndex(
      (p) =>
        p.identificacion.trim().toUpperCase() ===
        item.identificacionPieza.trim().toUpperCase()
    );

    if (existingPiezaIdx !== -1) {
      const existing = targetCar.piezas[existingPiezaIdx];
      const assignedUt =
        item.ensayoNumero ||
        existing.ensayoNumero ||
        String(getNextUtForCaratula(targetCar));

      const mergedReport: ReportData = {
        ...item.reportData,
        ...(existing.reportData || {}),
        obra: targetObra.nombre,
        caratula: targetCar.letra,
        identificacionPieza: item.identificacionPieza,
        descripcionPieza:
          existing.reportData?.descripcionPieza || item.descripcionPieza,
        ensayoNumero: assignedUt,
        espesoresEvaluados:
          item.reportData.espesoresEvaluados || existing.reportData?.espesoresEvaluados || '',
        espesorAla: item.reportData.espesorAla || existing.reportData?.espesorAla || '',
        espesorPlaca:
          item.reportData.espesorPlaca || existing.reportData?.espesorPlaca || '',
        sumatoriaLongitudSoldadura:
          item.reportData.sumatoriaLongitudSoldadura ||
          existing.reportData?.sumatoriaLongitudSoldadura ||
          '',
        croquisPiezaTipo: item.reportData.croquisCustomImage
          ? 'custom'
          : existing.reportData?.croquisPiezaTipo || item.reportData.croquisPiezaTipo,
        croquisCustomImage:
          item.reportData.croquisCustomImage ||
          existing.reportData?.croquisCustomImage ||
          null,
        numeroDetalles: item.reportData.numeroDetalles,
        detalleAEspesor:
          item.reportData.detalleAEspesor || existing.reportData?.detalleAEspesor || '',
        detalleBEspesor:
          item.reportData.detalleBEspesor || existing.reportData?.detalleBEspesor || '',
        detalleCEspesor:
          item.reportData.detalleCEspesor || existing.reportData?.detalleCEspesor || '',
        detalleDEspesor:
          item.reportData.detalleDEspesor || existing.reportData?.detalleDEspesor || '',
      };

      const nextPiezas = targetCar.piezas.map((p, idx) =>
        idx === existingPiezaIdx
          ? {
              ...p,
              descripcion: item.descripcionPieza || p.descripcion,
              ensayoNumero: assignedUt,
              reportData: mergedReport,
            }
          : p
      );

      targetObra.caratulas[carIdx] = {
        ...targetCar,
        piezas: nextPiezas,
      };
      updatedCount++;
    } else {
      const assignedUt =
        item.ensayoNumero || String(getNextUtForCaratula(targetCar));
      const newPieza: PiezaItem = {
        id: `pieza-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        identificacion: item.identificacionPieza,
        descripcion: item.descripcionPieza,
        ensayoNumero: assignedUt,
        soldadorCuno: item.soldadorCuno || undefined,
        reportData: {
          ...item.reportData,
          obra: targetObra.nombre,
          caratula: targetCar.letra,
          ensayoNumero: assignedUt,
        },
      };

      const utNum = parseInt(assignedUt, 10);
      const nextUltimo =
        !isNaN(utNum) && utNum > (targetCar.ultimoEnsayoRegistrado || 0)
          ? utNum
          : targetCar.ultimoEnsayoRegistrado;

      targetObra.caratulas[carIdx] = {
        ...targetCar,
        ultimoEnsayoRegistrado: nextUltimo,
        piezas: [...targetCar.piezas, newPieza],
      };
      addedCount++;
    }

    nextObras[obraIdx] = {
      ...targetObra,
      caratulas: [...targetObra.caratulas],
    };
  }

  return {
    updatedObras: nextObras,
    addedCount,
    updatedCount,
    createdObras,
    createdCaratulas,
    targetObraId: touchedObraIds.size === 1 ? Array.from(touchedObraIds)[0] : null,
    targetCaratulaId:
      touchedCaratulaIds.size === 1 ? Array.from(touchedCaratulaIds)[0] : null,
  };
};

