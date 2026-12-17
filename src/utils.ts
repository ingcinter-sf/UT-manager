import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';
import './pdfWorkerInit';
import {
  CaratulaConfig,
  DetailStatus,
  EnsayoRow,
  ExtraDetailZone,
  HojaResumenItem,
  ObraItem,
  PiezaItem,
  ReportData,
  SoldadorManualRecord,
  SoldadorOption,
} from './types';
import { blankReport } from './initialData';
export type { SoldadorOption } from './types';

/**
 * Utility functions for CINTER Ultrasonic Inspection Report
 */

export const canvasToCompactDataUrl = (canvas: HTMLCanvasElement): string => {
  try {
    const webp = canvas.toDataURL('image/webp', 0.9);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
  } catch {
    // Fallback to PNG if WebP encoding is unsupported
  }
  return canvas.toDataURL('image/png');
};

export const readClientLogoFileAsDataUrl = async (file: File): Promise<string> => {
  const isImageMime = file.type.startsWith('image/');
  const isImageExt = /\.(png|jpe?g|webp|svg|gif|bmp)$/i.test(file.name);
  if (!isImageMime && !isImageExt) {
    throw new Error('El archivo debe ser una imagen (PNG, JPG, WebP o SVG)');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve((event.target?.result as string) || '');
    reader.onerror = () => reject(new Error('No se pudo leer la imagen del logo'));
    reader.readAsDataURL(file);
  });

  if (!rawDataUrl) {
    throw new Error('Imagen vacía');
  }

  // Keep SVG as-is (vector & compact)
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    return rawDataUrl;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo decodificar la imagen'));
      el.src = rawDataUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return rawDataUrl;

    const maxDim = 280;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvasToCompactDataUrl(canvas);
  } catch {
    return rawDataUrl;
  }
};

const trimCanvasWhiteMargins = (
  canvas: HTMLCanvasElement,
  pad = 12
): HTMLCanvasElement => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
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
    const cropX = Math.max(0, minX - pad);
    const cropY = Math.max(0, minY - pad);
    const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

    if (cropW < width - 4 || cropH < height - 4) {
      const trimmed = document.createElement('canvas');
      trimmed.width = cropW;
      trimmed.height = cropH;
      const tCtx = trimmed.getContext('2d');
      if (tCtx) {
        tCtx.fillStyle = '#ffffff';
        tCtx.fillRect(0, 0, cropW, cropH);
        tCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
        return trimmed;
      }
    }
  }
  return canvas;
};

interface CroquisCanvasRenderOutcome {
  imageDataUrl: string;
  detailThicknesses: Record<string, string>;
  detailLetters: DetailLetter[];
}

const renderNonCinterCroquisFileToCleanDataUrl = async (
  file: File
): Promise<CroquisCanvasRenderOutcome> => {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isPdf) {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => resolve((event.target?.result as string) || '');
      reader.onerror = () => reject(new Error('No se pudo leer la imagen del croquis'));
      reader.readAsDataURL(file);
    });
    if (!rawDataUrl) {
      return { imageDataUrl: rawDataUrl, detailThicknesses: {}, detailLetters: [] };
    }

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('No se pudo decodificar la imagen'));
        el.src = rawDataUrl;
      });
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      const maxDim = 1600;
      const scale = srcW > 0 && srcH > 0 ? Math.min(1, maxDim / Math.max(srcW, srcH)) : 1;
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx && canvas.width > 80 && canvas.height > 80) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const cleanRes = cleanCroquisImageCanvasWithDetails(
          ctx,
          0,
          0,
          canvas.width,
          canvas.height
        );
        const outCanvas = cleanRes.changed ? trimCanvasWhiteMargins(canvas, 12) : canvas;
        return {
          imageDataUrl: canvasToCompactDataUrl(outCanvas),
          detailThicknesses: cleanRes.detailThicknesses,
          detailLetters: cleanRes.detailLetters,
        };
      }
    } catch {
      // Fallback to raw image data URL if canvas processing fails
    }
    return { imageDataUrl: rawDataUrl, detailThicknesses: {}, detailLetters: [] };
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  const candidatePageNum = pdf.numPages >= 2 ? 2 : 1;
  const candidatePage = await pdf.getPage(candidatePageNum);
  const candidateRows = await extractPdfTextRows(candidatePage);
  const candidateFullText = candidateRows.map((r) => r.text).join('\n');
  const isCinterCroquisPage =
    /Croquis de pieza ensayada/i.test(candidateFullText) ||
    (/Espesor\s+(?:Ala|alma|Placa)/i.test(candidateFullText) &&
      !/TABLA REGISTRO DE INDICACIONES/i.test(candidateFullText));
  if (isCinterCroquisPage) {
    const hasMultiZone =
      /\bZONA\s*[12]\b/i.test(candidateFullText) ||
      /\b[EF]\s*\(\s*e\s*=/i.test(candidateFullText);
    const extracted = await extractPage2CroquisImage(candidatePage, candidateRows, hasMultiZone);
    if (extracted) {
      return { imageDataUrl: extracted, detailThicknesses: {}, detailLetters: [] };
    }
  }

  const page = await pdf.getPage(1);
  const baseViewport = page.getViewport({ scale: 1 });
  const targetMaxDim = 1600;
  const scale = Math.min(2.5, Math.max(1.5, targetMaxDim / Math.max(baseViewport.width, baseViewport.height)));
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

  // Remove top-right Evaluación/Palpador box & isolated A..L stamp rectangles when present in 1-page croquis PDFs
  const cleanRes = cleanCroquisImageCanvasWithDetails(ctx, 0, 0, canvas.width, canvas.height);
  const trimmed = trimCanvasWhiteMargins(canvas, 16);

  return {
    imageDataUrl: canvasToCompactDataUrl(trimmed),
    detailThicknesses: cleanRes.detailThicknesses,
    detailLetters: cleanRes.detailLetters,
  };
};

export const readCroquisFileAsDataUrl = async (file: File): Promise<string> => {
  const res = await renderNonCinterCroquisFileToCleanDataUrl(file);
  return res.imageDataUrl;
};

export type DetailLetter = string;

export const CORE_DETAIL_LETTERS = ['A', 'B', 'C', 'D'] as const;
export const EXTENDED_DETAIL_LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
] as const;

export const isCoreDetailLetter = (
  letter: string
): letter is 'A' | 'B' | 'C' | 'D' =>
  letter === 'A' || letter === 'B' || letter === 'C' || letter === 'D';

export const getActiveDetailLetters = (data: ReportData): DetailLetter[] => {
  if (Array.isArray(data.detallesActivos) && data.detallesActivos.length > 0) {
    const normalized = Array.from(
      new Set(
        data.detallesActivos
          .map((l) => String(l || '').trim().toUpperCase())
          .filter(Boolean)
      )
    );
    const ordered = EXTENDED_DETAIL_LETTERS.filter((l) => normalized.includes(l));
    const extras = normalized.filter(
      (l) => !(EXTENDED_DETAIL_LETTERS as readonly string[]).includes(l)
    );
    const combined = [...ordered, ...extras];
    if (combined.length > 0) return combined;
  }
  const count = data.numeroDetalles || 4;
  return EXTENDED_DETAIL_LETTERS.slice(
    0,
    Math.min(EXTENDED_DETAIL_LETTERS.length, Math.max(1, count))
  );
};

export const getNextAvailableZoneLetter = (activeLetters: string[]): string | null => {
  const normalized = activeLetters.map((l) => l.trim().toUpperCase());
  let maxIdx = -1;
  for (const l of normalized) {
    const idx = (EXTENDED_DETAIL_LETTERS as readonly string[]).indexOf(l);
    if (idx > maxIdx) maxIdx = idx;
  }
  for (let i = maxIdx + 1; i < EXTENDED_DETAIL_LETTERS.length; i++) {
    const candidate = EXTENDED_DETAIL_LETTERS[i];
    if (!normalized.includes(candidate)) return candidate;
  }
  for (const candidate of EXTENDED_DETAIL_LETTERS) {
    if (!normalized.includes(candidate)) return candidate;
  }
  return null;
};

const DETAIL_THICKNESS_FIELD: Record<
  'A' | 'B' | 'C' | 'D',
  'detalleAEspesor' | 'detalleBEspesor' | 'detalleCEspesor' | 'detalleDEspesor'
> = {
  A: 'detalleAEspesor',
  B: 'detalleBEspesor',
  C: 'detalleCEspesor',
  D: 'detalleDEspesor',
};

const DETAIL_LONGSOLD_FIELD: Record<
  'A' | 'B' | 'C' | 'D',
  'detalleALongSold' | 'detalleBLongSold' | 'detalleCLongSold' | 'detalleDLongSold'
> = {
  A: 'detalleALongSold',
  B: 'detalleBLongSold',
  C: 'detalleCLongSold',
  D: 'detalleDLongSold',
};

type SectorKey = 'A' | 'B' | 'C' | 'D';
type SectorField = 'detalleAStatus' | 'detalleBStatus' | 'detalleCStatus' | 'detalleDStatus';

const SECTOR_FIELD_MAP: Record<SectorKey, SectorField> = {
  A: 'detalleAStatus',
  B: 'detalleBStatus',
  C: 'detalleCStatus',
  D: 'detalleDStatus',
};

export const getDetailZoneData = (
  data: ReportData,
  letter: string
): { espesor: string; status: DetailStatus; longSold: string } => {
  const key = letter.trim().toUpperCase();
  if (isCoreDetailLetter(key)) {
    return {
      espesor: data[DETAIL_THICKNESS_FIELD[key]] || '',
      status: data[SECTOR_FIELD_MAP[key]] || 'VACIO',
      longSold: data[DETAIL_LONGSOLD_FIELD[key]] || '',
    };
  }
  const extra = data.detallesExtra?.[key];
  return {
    espesor: extra?.espesor || '',
    status: extra?.status || 'VACIO',
    longSold: extra?.longSold || '',
  };
};

export const buildDetailZonePatch = (
  data: ReportData,
  letter: string,
  patch: Partial<ExtraDetailZone>
): Partial<ReportData> => {
  const key = letter.trim().toUpperCase();
  if (isCoreDetailLetter(key)) {
    const out: Partial<ReportData> = {};
    if (patch.espesor !== undefined) out[DETAIL_THICKNESS_FIELD[key]] = patch.espesor;
    if (patch.status !== undefined) out[SECTOR_FIELD_MAP[key]] = patch.status;
    if (patch.longSold !== undefined) out[DETAIL_LONGSOLD_FIELD[key]] = patch.longSold;
    return out;
  }
  const prev = data.detallesExtra?.[key] || { espesor: '', status: 'VACIO' as DetailStatus, longSold: '' };
  return {
    detallesExtra: {
      ...(data.detallesExtra || {}),
      [key]: { ...prev, ...patch },
    },
  };
};

export const getActiveDetailThicknesses = (data: ReportData): string[] => {
  const activeDetails = getActiveDetailLetters(data).map((letter) =>
    getDetailZoneData(data, letter)
  );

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
  const fields = getActiveDetailLetters(data).map((letter) =>
    getDetailZoneData(data, letter)
  );
  return fields.some((f) => f.status !== 'NA' && Boolean((f.longSold || '').trim()));
};

export const computeSumatoriaLongSold = (data: ReportData): string => {
  const fields = getActiveDetailLetters(data).map((letter) =>
    getDetailZoneData(data, letter)
  );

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

export const computeShowOkStamp = (data: ReportData): boolean => {
  const activeSectors = getActiveDetailLetters(data);
  const statuses: DetailStatus[] = activeSectors.map(
    (sec) => getDetailZoneData(data, sec).status
  );
  const allSectorsApproved =
    statuses.every((s) => s === 'OK' || s === 'REP_OK' || s === 'NA') &&
    statuses.some((s) => s === 'OK' || s === 'REP_OK');
  const hasUnrepairedFlaw = data.tablaRegistro.some(
    (r) => hasEnsayoRowData(r) && !r.reparacionConfirmada
  );
  return allSectorsApproved && !hasUnrepairedFlaw;
};

export const syncSectorsFromTablaRegistro = (data: ReportData): ReportData => {
  const activeSectors = getActiveDetailLetters(data);
  const flawRows = data.tablaRegistro.filter(hasEnsayoRowData);
  const anyFlawPresent = flawRows.length > 0;

  let updated: ReportData = {
    ...data,
    ...(data.detallesExtra ? { detallesExtra: { ...data.detallesExtra } } : {}),
  };

  if (anyFlawPresent) {
    for (const sector of activeSectors) {
      const current = getDetailZoneData(updated, sector);
      const sectorFlaws = flawRows.filter(
        (r) => r.lugarEnsayo.trim().toUpperCase() === sector
      );

      let nextStatus = current.status;
      if (sectorFlaws.length > 0) {
        const allRepaired = sectorFlaws.every((r) => Boolean(r.reparacionConfirmada));
        nextStatus = allRepaired ? 'REP_OK' : 'REPARAR';
      } else if (current.status !== 'NA') {
        nextStatus = 'OK';
      }
      if (nextStatus !== current.status) {
        updated = { ...updated, ...buildDetailZonePatch(updated, sector, { status: nextStatus }) };
      }
    }
  } else {
    for (const sector of activeSectors) {
      const current = getDetailZoneData(updated, sector);
      if (current.status === 'REPARAR' || current.status === 'REP_OK') {
        updated = { ...updated, ...buildDetailZonePatch(updated, sector, { status: 'VACIO' }) };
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

export const createSoldadorOption = (nombre: string, cuno: string): SoldadorOption => {
  const cleanNombre = nombre.trim();
  const cleanCuno = cuno.trim();
  const label = cleanCuno ? `${cleanNombre} (${cleanCuno})` : cleanNombre;
  return { nombre: cleanNombre, cuno: cleanCuno, label };
};

export const SOLDADORES_CALIFICADOS: SoldadorOption[] = [
  { nombre: 'Arce Daniel', cuno: '10', label: 'Arce Daniel (10)' },
  { nombre: 'Echevarria Dardo', cuno: '12', label: 'Echevarria Dardo (12)' },
  { nombre: 'Jazmín Cristian', cuno: '13', label: 'Jazmín Cristian (13)' },
  { nombre: 'Sierra Ariel', cuno: '16', label: 'Sierra Ariel (16)' },
  { nombre: 'Sosa Gustavo', cuno: '24', label: 'Sosa Gustavo (24)' },
  { nombre: 'Vaes Manuel', cuno: '25', label: 'Vaes Manuel (25)' },
  { nombre: 'Messina Alberto', cuno: '27', label: 'Messina Alberto (27)' },
  { nombre: 'Zuvinikar Martín', cuno: '30', label: 'Zuvinikar Martín (30)' },
  { nombre: 'Limberti Javier', cuno: '39', label: 'Limberti Javier (39)' },
  { nombre: 'Salazar Alfredo', cuno: '41', label: 'Salazar Alfredo (41)' },
  { nombre: 'Uliambre Darío', cuno: '60', label: 'Uliambre Darío (60)' },
  { nombre: 'Valli Javier', cuno: '62', label: 'Valli Javier (62)' },
  { nombre: 'Pautasso Guillermo', cuno: '65', label: 'Pautasso Guillermo (65)' },
  { nombre: 'Vaez Maximiliano', cuno: '66', label: 'Vaez Maximiliano (66)' },
  { nombre: 'Santamaria Jorge', cuno: '67', label: 'Santamaria Jorge (67)' },
  { nombre: 'Sañudo Walter', cuno: '93', label: 'Sañudo Walter (93)' },
  { nombre: 'Franco Diego', cuno: '118', label: 'Franco Diego (118)' },
  { nombre: 'Messina Hernán', cuno: '126', label: 'Messina Hernán (126)' },
  { nombre: 'Vallejos Luis', cuno: '128', label: 'Vallejos Luis (128)' },
  { nombre: 'Vaez Dario', cuno: '131', label: 'Vaez Dario (131)' },
  { nombre: 'Esquivel Santos', cuno: '134', label: 'Esquivel Santos (134)' },
  { nombre: 'Tomba Luis', cuno: '135', label: 'Tomba Luis (135)' },
  { nombre: 'Castelari Juan', cuno: '139', label: 'Castelari Juan (139)' },
  { nombre: 'Chávez Guillermo', cuno: '148', label: 'Chávez Guillermo (148)' },
  { nombre: 'Musuruana José', cuno: '149', label: 'Musuruana José (149)' },
  { nombre: 'Ardiles Mauro', cuno: '153', label: 'Ardiles Mauro (153)' },
  { nombre: 'Ceballos Maximiliano', cuno: '160', label: 'Ceballos Maximiliano (160)' },
];

export const getActiveSoldadoresRoster = (
  customSoldadores: SoldadorOption[] = [],
  removedSoldadores: string[] = []
): SoldadorOption[] => {
  const removedSet = new Set(removedSoldadores.map((s) => s.trim()));
  const map = new Map<string, SoldadorOption>();
  for (const s of SOLDADORES_CALIFICADOS) {
    if (!removedSet.has(s.label)) {
      map.set(s.label, s);
    }
  }
  for (const s of customSoldadores) {
    if (!removedSet.has(s.label)) {
      map.set(s.label, s);
    }
  }
  return Array.from(map.values());
};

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

const parseNumericThicknessValue = (raw: string): number | null => {
  const cleaned = (raw || '')
    .trim()
    .replace(/,/g, '.')
    .replace(/\s*mm$/i, '')
    .trim();
  if (!cleaned) return null;

  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = parseFloat(cleaned);
    return isFinite(val) && val > 0 && val <= 500 ? val : null;
  }

  const rangeMatch = cleaned.match(/^(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)$/);
  if (rangeMatch) {
    const v1 = parseFloat(rangeMatch[1]);
    const v2 = parseFloat(rangeMatch[2]);
    const maxVal = Math.max(v1, v2);
    return isFinite(maxVal) && maxVal > 0 && maxVal <= 500 ? maxVal : null;
  }

  return null;
};

export const getThicknessOption = (thickness: string): ThicknessRangeOption | null => {
  const normalized = (thickness || '')
    .trim()
    .replace(/,/g, '.')
    .replace(/\s*mm$/i, '')
    .trim();
  if (!normalized) return null;
  const exact = ESPESOR_RANGO_OPTIONS.find((opt) => opt.thickness === normalized);
  if (exact) return exact;
  if (/^\d+(?:\.\d+)?$/.test(normalized)) {
    const num = parseFloat(normalized);
    if (isFinite(num)) {
      return (
        ESPESOR_RANGO_OPTIONS.find((opt) => Math.abs(parseFloat(opt.thickness) - num) < 0.001) ||
        null
      );
    }
  }
  return null;
};

export const computeRangeByFormula = (thickness: string): string | null => {
  const val = parseNumericThicknessValue(thickness);
  if (val === null) return null;
  const upper = Math.max(25, Math.ceil((val * 8 - 1e-6) / 25) * 25);
  return `0 - ${upper}`;
};

export const getSuggestedRangeByThickness = (thickness: string): string | null => {
  const match = getThicknessOption(thickness);
  if (match) return match.range;
  return computeRangeByFormula(thickness);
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

export const normalizeCroquisPiezaTipo = (
  tipo: string | undefined,
  empalmeATope?: boolean,
  hasCustomImage?: boolean
): ReportData['croquisPiezaTipo'] => {
  if (hasCustomImage) return 'custom';
  if (tipo === 'empalme_tope_wah') return 'empalme_tope_wah';
  if (tipo === 'custom') return 'custom';
  if (tipo === 'chapa_tope' || empalmeATope) return 'empalme_tope_wah';
  return 'custom';
};

export const isPendingPlaceholderIdent = (ident?: string): boolean =>
  /^Pendiente\s*#\d+$/i.test((ident || '').trim());

export interface CaratulaThicknessSummaryItem {
  batchKey: string;
  espesores: string;
  lote: string;
  count: number;
  sumatoriaLongitud?: string;
}

export const getCaratulaThicknessSummary = (
  caratula: CaratulaConfig
): CaratulaThicknessSummaryItem[] => {
  const byKey = new Map<string, CaratulaThicknessSummaryItem>();
  const variants = caratula.templateVariants || {};

  for (const p of caratula.piezas) {
    const vTpl = p.batchKey ? variants[p.batchKey] : undefined;
    const esp = (
      p.reportData?.espesoresEvaluados ||
      vTpl?.espesoresEvaluados ||
      caratula.templateDefaults?.espesoresEvaluados ||
      ''
    ).trim();
    const lote = (p.lote || p.reportData?.lote || vTpl?.lote || '').trim();
    const sum = (
      p.reportData?.sumatoriaLongitudSoldadura ||
      vTpl?.sumatoriaLongitudSoldadura ||
      ''
    ).trim();
    const key = p.batchKey || `${esp}::${lote}`;
    if (!esp && !vTpl) continue;
    const prev = byKey.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      byKey.set(key, {
        batchKey: key,
        espesores: esp,
        lote,
        count: 1,
        ...(sum ? { sumatoriaLongitud: sum } : {}),
      });
    }
  }

  for (const [bKey, tpl] of Object.entries(variants)) {
    const esp = (tpl.espesoresEvaluados || '').trim();
    if (!esp) continue;
    if (!byKey.has(bKey)) {
      const lote = (tpl.lote || '').trim();
      byKey.set(bKey, {
        batchKey: bKey,
        espesores: esp,
        lote,
        count: 0,
        ...(tpl.sumatoriaLongitudSoldadura
          ? { sumatoriaLongitud: tpl.sumatoriaLongitudSoldadura }
          : {}),
      });
    }
  }

  if (byKey.size === 0 && caratula.templateDefaults?.espesoresEvaluados) {
    byKey.set('__default__', {
      batchKey: '__default__',
      espesores: caratula.templateDefaults.espesoresEvaluados.trim(),
      lote: (caratula.templateDefaults.lote || '').trim(),
      count: caratula.piezas.length || caratula.cantidadPiezas || 0,
      ...(caratula.templateDefaults.sumatoriaLongitudSoldadura
        ? { sumatoriaLongitud: caratula.templateDefaults.sumatoriaLongitudSoldadura }
        : {}),
    });
  }

  return Array.from(byKey.values());
};

export const buildReportForPieza = (
  obra: ObraItem,
  caratula: CaratulaConfig,
  pieza: PiezaItem,
  baseBlankReport: ReportData
): ReportData => {
  if (pieza.reportData) {
    const resolvedEmpalme = pieza.reportData.empalmeATope ?? caratula.empalmeATope;
    const resolvedSoldadores = getReportSoldadores(pieza.reportData);
    const resolvedSoldadorStr =
      resolvedSoldadores.length > 0
        ? formatSoldadoresLabel(resolvedSoldadores)
        : pieza.reportData.soldadorCuno || pieza.soldadorCuno || '';
    const resolvedIdent = isPendingPlaceholderIdent(pieza.identificacion)
      ? (pieza.reportData.identificacionPieza || '').trim()
      : pieza.identificacion;
    return {
      ...pieza.reportData,
      obra: obra.nombre,
      caratula: caratula.letra,
      identificacionPieza: resolvedIdent,
      descripcionPieza: pieza.descripcion || pieza.reportData.descripcionPieza,
      ensayoNumero: pieza.ensayoNumero || pieza.reportData.ensayoNumero,
      soldadorCuno: resolvedSoldadorStr,
      soldadoresInvolucrados:
        resolvedSoldadores.length > 0
          ? resolvedSoldadores
          : parseSoldadoresFromString(resolvedSoldadorStr),
      lote: pieza.reportData.lote ?? pieza.lote ?? '',
      fechaReparacion: pieza.reportData.fechaReparacion ?? pieza.fechaReparacion ?? '',
      croquisPiezaTipo: normalizeCroquisPiezaTipo(
        pieza.reportData.croquisPiezaTipo,
        resolvedEmpalme,
        Boolean(pieza.reportData.croquisCustomImage)
      ),
    };
  }

  const tpl =
    (pieza.batchKey && caratula.templateVariants?.[pieza.batchKey]) ||
    caratula.templateDefaults;
  const initialSoldadores = parseSoldadoresFromString(pieza.soldadorCuno);
  const baseDetails =
    caratula.numeroDetalles || tpl?.numeroDetalles || (caratula.empalmeATope ? 3 : baseBlankReport.numeroDetalles);
  const resolvedIdent = isPendingPlaceholderIdent(pieza.identificacion)
    ? ''
    : pieza.identificacion;
  return {
    ...baseBlankReport,
    ...(tpl || {}),
    obra: obra.nombre,
    caratula: caratula.letra,
    identificacionPieza: resolvedIdent,
    descripcionPieza: pieza.descripcion || tpl?.descripcionPieza || caratula.titulo,
    ensayoNumero: pieza.ensayoNumero,
    soldadorCuno:
      initialSoldadores.length > 0
        ? formatSoldadoresLabel(initialSoldadores)
        : pieza.soldadorCuno || '',
    soldadoresInvolucrados: initialSoldadores,
    lote: pieza.lote || tpl?.lote || '',
    fechaReparacion: pieza.fechaReparacion || '',
    cordonesSoldaduraPC: caratula.cordonesSoldaduraPC,
    empalmeATope: caratula.empalmeATope,
    lugarEnsayoTexto:
      caratula.empalmeATope && !caratula.cordonesSoldaduraPC
        ? 'Empalme a tope'
        : caratula.cordonesSoldaduraPC && !caratula.empalmeATope
        ? 'Cordones de soldadura con PC'
        : tpl?.lugarEnsayoTexto || baseBlankReport.lugarEnsayoTexto,
    croquisPiezaTipo: normalizeCroquisPiezaTipo(
      tpl?.croquisCustomImage ? 'custom' : caratula.croquisPiezaTipo,
      caratula.empalmeATope,
      Boolean(tpl?.croquisCustomImage || caratula.croquisCustomImage)
    ),
    croquisCustomImage: tpl?.croquisCustomImage ?? caratula.croquisCustomImage ?? null,
    numeroDetalles: baseDetails,
    indicacionesNoRelevantes: 'SI',
    palpadorNormalEvaluacion: 'aceptable',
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

export const isReportEvaluado = (r?: ReportData): boolean => {
  if (!r) return false;
  if (r.resultadoEnsayo) return true;
  if ((r.fechaEvaluacion || '').trim()) return true;
  const activeEvaluated = getActiveDetailLetters(r).some((sec) => {
    const st = getDetailZoneData(r, sec).status;
    return st === 'OK' || st === 'REPARAR' || st === 'REP_OK';
  });
  if (activeEvaluated) return true;
  if (
    r.detalleAStatus === 'OK' ||
    r.detalleAStatus === 'REPARAR' ||
    r.detalleAStatus === 'REP_OK' ||
    r.detalleBStatus === 'OK' ||
    r.detalleBStatus === 'REPARAR' ||
    r.detalleBStatus === 'REP_OK' ||
    r.detalleCStatus === 'OK' ||
    r.detalleCStatus === 'REPARAR' ||
    r.detalleCStatus === 'REP_OK' ||
    r.detalleDStatus === 'OK' ||
    r.detalleDStatus === 'REPARAR' ||
    r.detalleDStatus === 'REP_OK'
  ) {
    return true;
  }
  if (Array.isArray(r.tablaRegistro) && r.tablaRegistro.some(hasEnsayoRowData)) {
    return true;
  }
  return false;
};

export const isPiezaEvaluada = (pieza: PiezaItem): boolean =>
  isReportEvaluado(pieza.reportData);

export const isPiezaLocked = (pieza?: PiezaItem | null): boolean =>
  pieza?.reportData?.resultadoEnsayo === 'APROBADO';

export const sortPiezasForCaratula = (piezas: PiezaItem[]): PiezaItem[] => {
  return piezas
    .map((p, idx) => ({ p, idx }))
    .sort((a, b) => {
      const aEval = isPiezaEvaluada(a.p);
      const bEval = isPiezaEvaluada(b.p);
      if (aEval !== bEval) return aEval ? -1 : 1;

      if (aEval && bEval) {
        const na = parseInt((a.p.ensayoNumero || '').trim(), 10);
        const nb = parseInt((b.p.ensayoNumero || '').trim(), 10);
        const aHasNum = !isNaN(na);
        const bHasNum = !isNaN(nb);
        if (aHasNum && bHasNum && na !== nb) return na - nb;
        if (aHasNum !== bHasNum) return aHasNum ? -1 : 1;
      }

      return a.idx - b.idx;
    })
    .map((item) => item.p);
};

export const getNextUtForCaratula = (
  caratula: CaratulaConfig,
  obra?: ObraItem
): number => {
  const evaluatedPiezas = caratula.piezas.filter(isPiezaEvaluada);
  const evalUts = evaluatedPiezas
    .map((p) => parseInt(p.ensayoNumero, 10))
    .filter((n) => !isNaN(n) && n > 0);
  const maxEvaluatedUt = evalUts.reduce((acc, n) => Math.max(acc, n), 0);
  const minEvaluatedUt = evalUts.length > 0 ? Math.min(...evalUts) : 0;

  const letraNorm = caratula.letra.trim().toUpperCase();
  const matchingHojas = (obra?.hojasResumen || []).filter(
    (h) => h.caratulaLetra.trim().toUpperCase() === letraNorm
  );
  // Only count hojas that precede the current piece range as historical priors;
  // sheets overlapping current evaluated pieces reflect live/stale ranges and must not inflate next UT.
  const maxHistoricalHojaUt =
    caratula.ultimoEnsayoRegistrado === 0
      ? 0
      : (minEvaluatedUt > 0
          ? matchingHojas.filter((h) => (h.utHasta || 0) < minEvaluatedUt)
          : matchingHojas
        ).reduce((acc, h) => Math.max(acc, h.utHasta || 0), 0);

  const lastRegistered = Number(caratula.ultimoEnsayoRegistrado || 0);
  const isInflatedByPending =
    caratula.piezas.length > 0 && evaluatedPiezas.length === 0 && maxHistoricalHojaUt === 0;

  const baseline =
    evaluatedPiezas.length > 0
      ? Math.max(maxEvaluatedUt, maxHistoricalHojaUt)
      : Math.max(
          maxHistoricalHojaUt,
          isInflatedByPending || isNaN(lastRegistered) ? 0 : lastRegistered
        );
  return baseline + 1;
};

export const reconcileCaratulaHojasResumen = (
  obra: ObraItem,
  caratula: CaratulaConfig
): HojaResumenItem[] => {
  const existingHojas = Array.isArray(obra.hojasResumen) ? obra.hojasResumen : [];
  const letraNorm = caratula.letra.trim().toUpperCase();
  const evalUts = caratula.piezas
    .filter(isPiezaEvaluada)
    .map((p) => parseInt(p.ensayoNumero, 10))
    .filter((n) => !isNaN(n) && n > 0);

  if (evalUts.length === 0) {
    if (caratula.ultimoEnsayoRegistrado === 0) {
      return existingHojas.filter(
        (h) => h.caratulaLetra.trim().toUpperCase() !== letraNorm
      );
    }
    return existingHojas;
  }

  const minEvalUt = Math.min(...evalUts);
  const maxEvalUt = Math.max(...evalUts);

  const nextHojas: HojaResumenItem[] = [];
  for (const h of existingHojas) {
    if (h.caratulaLetra.trim().toUpperCase() !== letraNorm) {
      nextHojas.push(h);
      continue;
    }
    // Keep strictly historical prior sheets untouched
    if ((h.utHasta || 0) < minEvalUt) {
      nextHojas.push(h);
      continue;
    }
    // Drop sheets whose entire range sits above remaining evaluated UTs
    if ((h.utDesde || 0) > maxEvalUt) {
      continue;
    }
    // Clamp overlapping sheet upper bound to maxEvalUt
    const clampedHasta = Math.min(h.utHasta || maxEvalUt, maxEvalUt);
    if (clampedHasta >= (h.utDesde || 1)) {
      nextHojas.push(
        clampedHasta === h.utHasta ? h : { ...h, utHasta: clampedHasta }
      );
    }
  }
  return nextHojas;
};

export const syncCaratulaAfterPiezaControl = (
  caratula: CaratulaConfig,
  editedPiezaId: string | null,
  obra?: ObraItem
): CaratulaConfig => {
  let workingPiezas = [...caratula.piezas];
  const targetPieza = editedPiezaId
    ? workingPiezas.find((p) => p.id === editedPiezaId)
    : undefined;

  // Ensure an evaluated piece always has a valid correlative UT Nº
  if (targetPieza && isPiezaEvaluada(targetPieza) && !(targetPieza.ensayoNumero || '').trim()) {
    const othersOnly: CaratulaConfig = {
      ...caratula,
      piezas: workingPiezas.filter((p) => p.id !== targetPieza.id),
    };
    const nextUt = String(getNextUtForCaratula(othersOnly, obra));
    workingPiezas = workingPiezas.map((p) =>
      p.id === targetPieza.id
        ? {
            ...p,
            ensayoNumero: nextUt,
            reportData: p.reportData ? { ...p.reportData, ensayoNumero: nextUt } : undefined,
          }
        : p
    );
  }

  // Clear colliding provisional UT Nº on any un-evaluated pending pieces
  const resolvedTarget = editedPiezaId
    ? workingPiezas.find((p) => p.id === editedPiezaId)
    : undefined;
  const claimedUt = (resolvedTarget?.ensayoNumero || '').trim();

  if (resolvedTarget && claimedUt) {
    workingPiezas = workingPiezas.map((p) => {
      if (p.id === resolvedTarget.id) return p;
      if (!isPiezaEvaluada(p) && (p.ensayoNumero || '').trim() === claimedUt) {
        return {
          ...p,
          ensayoNumero: '',
          reportData: p.reportData ? { ...p.reportData, ensayoNumero: '' } : undefined,
        };
      }
      return p;
    });
  }

  const sortedPiezas = sortPiezasForCaratula(workingPiezas);
  const evaluated = sortedPiezas.filter(isPiezaEvaluada);
  const evalUts = evaluated
    .map((p) => parseInt(p.ensayoNumero, 10))
    .filter((n) => !isNaN(n) && n > 0);
  const maxEvalUt = evalUts.reduce((acc, n) => Math.max(acc, n), 0);
  const minEvalUt = evalUts.length > 0 ? Math.min(...evalUts) : 0;

  const letraNorm = caratula.letra.trim().toUpperCase();
  const matchingHojas = (obra?.hojasResumen || []).filter(
    (h) => h.caratulaLetra.trim().toUpperCase() === letraNorm
  );
  const maxHistoricalHojaUt =
    caratula.ultimoEnsayoRegistrado === 0
      ? 0
      : (minEvalUt > 0
          ? matchingHojas.filter((h) => (h.utHasta || 0) < minEvalUt)
          : matchingHojas
        ).reduce((acc, h) => Math.max(acc, h.utHasta || 0), 0);

  const nextUltimo =
    evaluated.length > 0 || maxHistoricalHojaUt > 0
      ? Math.max(maxEvalUt, maxHistoricalHojaUt)
      : caratula.ultimoEnsayoRegistrado === 0
      ? 0
      : maxEvalUt;

  return {
    ...caratula,
    piezas: sortedPiezas,
    ultimoEnsayoRegistrado: nextUltimo,
  };
};

export const hasPiezaRepairs = (report?: ReportData): boolean => {
  if (!report) return false;
  const rowRepaired = Array.isArray(report.tablaRegistro)
    ? report.tablaRegistro.some((r) => Boolean(r.reparacionConfirmada))
    : false;
  const extraRepaired = report.detallesExtra
    ? Object.values(report.detallesExtra).some((d) => d.status === 'REP_OK')
    : false;
  const detailRepaired =
    report.detalleAStatus === 'REP_OK' ||
    report.detalleBStatus === 'REP_OK' ||
    report.detalleCStatus === 'REP_OK' ||
    report.detalleDStatus === 'REP_OK' ||
    extraRepaired;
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

  if ((isReportEvaluado(report) || shouldRegisterHoja) && !isNaN(utNum) && utNum > 0) {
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
  _startingUtNumber: number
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

  const result: PiezaItem[] = [];

  dataRows.forEach((cols, idx) => {
    const colId = idIdx !== -1 ? cols[idIdx] : cols[0];
    const ident = (colId || '').trim();
    if (!ident) return;

    const colDesc = descIdx !== -1 ? cols[descIdx] : cols[1];
    const colUt = utIdx !== -1 ? cols[utIdx] : cols[2];
    const colSold = soldIdx !== -1 ? cols[soldIdx] : cols[3];

    const ensayoNum = (colUt || '').trim();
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
    return arr
      .filter((item: any) => item && (item.identificacion || item.identificacionPieza || item.pieza))
      .map((item: any, idx: number) => ({
        id: `pieza-${Date.now()}-${idx}`,
        identificacion: String(item.identificacion || item.identificacionPieza || item.pieza).trim(),
        descripcion: String(item.descripcion || item.descripcionPieza || defaultDescripcion).trim(),
        ensayoNumero: String(item.ensayoNumero || item.ut || '').trim(),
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

export const isGenericCaratulaTitle = (titulo?: string): boolean => {
  const n = normalizeHeaderKey(titulo || '');
  return (
    !n ||
    n.startsWith('alcance caratula') ||
    n === 'empalme a tope' ||
    n === 'cordones con soldadura p.c.' ||
    n === 'cordones con soldadura pc' ||
    n === 'cordones de soldadura con pc' ||
    n === 'soldaduras con pc' ||
    n === 'tope'
  );
};

const sumLoteMap = (map?: Record<string, number>): number | undefined => {
  if (!map) return undefined;
  const vals = Object.values(map).filter((v) => typeof v === 'number' && !isNaN(v) && v > 0);
  if (vals.length === 0) return undefined;
  return vals.reduce((acc, v) => acc + v, 0);
};

const GENERIC_CONTROL_FILENAMES = new Set([
  'control',
  'registro',
  'registros',
  'ultimos registros',
  'ultimos registros ut',
  'caratula',
  'caratulas',
  'planilla',
  'planillas',
  'indice',
  'lista',
  'listado',
  'hoja',
  'hojas',
  'resumen',
  'reporte',
  'reportes',
  'obra',
  'obras',
  'libro1',
  'sheet1',
]);

const GENERIC_PREHEADER_CELLS = new Set([
  'cinter',
  'cinter srl',
  'cinter s a',
  'control',
  'control de registros',
  'control de registros ut',
  'registro',
  'registros',
  'ensayo',
  'ensayos',
  'ensayo no destructivo',
  'ensayo no destructivo metodo ultrasonido',
  'metodo ultrasonido',
  'ultrasonido',
  'end',
  'ut',
  'caratulas',
  'indice',
  'pagina',
    'hoja',
  'fecha',
  'codigo',
  'emisor',
  'reviso',
  'aprobo',
  'firma',
  'obra',
  'listado de caratulas',
  'resumen de caratulas',
  'control de caratulas',
  'planilla de control',
]);

const cleanControlFilenameToObra = (filename: string): string => {
  const stem = filename
    .replace(/\.[^.]+$/, '')
    .replace(/_[0-9a-f]{8}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const norm = normalizeHeaderKey(stem);
  if (!norm || GENERIC_CONTROL_FILENAMES.has(norm)) return '';
  const stripped = stem
    .replace(/^(?:obra|control(?:\s+de)?\s+registros?)\s+/i, '')
    .trim();
  const strippedNorm = normalizeHeaderKey(stripped);
  if (!strippedNorm || GENERIC_CONTROL_FILENAMES.has(strippedNorm)) return '';
  return stripped.toUpperCase();
};

const GENERIC_CARATULA_TOKENS = new Set([
  'NA',
  'UT',
  'SN',
  'NO',
  'SI',
  'OK',
  'PC',
  'DESDE',
  'HASTA',
]);

const isValidCaratulaId = (val: string): boolean => {
  const clean = val.trim().toUpperCase();
  return Boolean(clean) && /^(?:[A-Z]|[A-Z]\d)$/.test(clean) && !GENERIC_CARATULA_TOKENS.has(clean);
};

const parseControlSheetRows = (
  rows: string[][],
  fallbackFileName: string,
  options?: { fallbackToFilename?: boolean; sheetName?: string }
): ObraItem | null => {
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

  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const rawRow = rows[i];
    const norm = rawRow.map(normalizeHeaderKey);
    const looksLikeCoverForm = norm.some(
      (h) => h.includes('cantidad a evaluar') || h === 'n lote' || h === 'nro lote'
    );
    if (looksLikeCoverForm) continue;

    const cIdx = norm.findIndex((h) => {
      const clean = h.replace(/[:.\-]+$/, '').trim();
      return clean === 'caratula' || clean === 'caratulas';
    });
    const dIdx = norm.findIndex(
      (h, idx) =>
        idx !== cIdx &&
        (h.includes('descripcion') ||
          h.includes('detalle') ||
          h.includes('tipo pieza') ||
          h.includes('tipo de pieza') ||
          h.includes('designacion') ||
          h.includes('elemento') ||
          h.includes('alcance'))
    );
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

  if (headerRowIdx === -1) return null;

  // Obra name: explicit OBRA label first, then first non-generic cell before header row, then sheet/filename fallback
  const stripTrailingPunct = (val: string) =>
    val.replace(/[:.\-=\s]+$/g, '').replace(/^[:.\-=\s]+/g, '').trim();

  let obraNombre = '';
  for (let i = 0; i < headerRowIdx; i++) {
    const row = rows[i];
    for (let j = 0; j < row.length; j++) {
      const cell = (row[j] || '').trim();
      if (!cell) continue;
      const cellNorm = normalizeHeaderKey(cell);
      if (/^obra(?:\s*[:=\-]|$|\s)/.test(cellNorm)) {
        const inline = cell.replace(/^obra\s*[:=\-]?\s*/i, '').trim();
        const inlineClean = stripTrailingPunct(normalizeHeaderKey(inline));
        if (inline && inlineClean && !GENERIC_PREHEADER_CELLS.has(inlineClean)) {
          obraNombre = inline.toUpperCase();
          break;
        }
        const nextCell = row.slice(j + 1).find((c) => c.trim().length > 0);
        const nextClean = nextCell ? stripTrailingPunct(normalizeHeaderKey(nextCell)) : '';
        if (nextCell && nextClean && !GENERIC_PREHEADER_CELLS.has(nextClean)) {
          obraNombre = nextCell.trim().toUpperCase();
          break;
        }
      }
    }
    if (obraNombre) break;
  }

  if (!obraNombre) {
    for (let i = 0; i < headerRowIdx; i++) {
      const firstNonEmpty = rows[i].find((c) => {
        const t = c.trim();
        if (!t) return false;
        const n = stripTrailingPunct(normalizeHeaderKey(t));
        if (!n || GENERIC_PREHEADER_CELLS.has(n)) return false;
        if (
          /^(?:fecha|c[oó]digo|p[aá]gina|emisor|revis[oó]|aprob[oó])\s*:/i.test(t) ||
          /^p[aá]gina\s+\d+/i.test(t) ||
          /^rfa[-\s]/i.test(t) ||
          /^\d{2}\/\d{2}\/\d{2,4}$/.test(t)
        ) {
          return false;
        }
        return true;
      });
      if (firstNonEmpty) {
        obraNombre = firstNonEmpty.replace(/^OBRA\s*[:=\-]?\s*/i, '').trim().toUpperCase();
        break;
      }
    }
  }

  if (!obraNombre && options?.sheetName) {
    const sheetNorm = normalizeHeaderKey(options.sheetName);
    if (
      sheetNorm &&
      !/^(hoja|sheet)\s*\d*$/.test(sheetNorm) &&
      !GENERIC_CONTROL_FILENAMES.has(sheetNorm)
    ) {
      obraNombre = options.sheetName.trim().toUpperCase();
    }
  }

  if (!obraNombre) {
    const fromFilename = cleanControlFilenameToObra(fallbackFileName);
    if (fromFilename) {
      obraNombre = fromFilename;
    } else if (options?.fallbackToFilename !== false) {
      obraNombre = fallbackFileName
        .replace(/\.[^.]+$/, '')
        .replace(/_[0-9a-f]{8}$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim()
        .toUpperCase();
    }
  }

  // Collect carátulas & merge continuation description rows (e.g. "(HEB300)", "(e= 4,8 y 9,5 mm)")
  const collected: Array<{
    letra: string;
    descParts: string[];
    ultimoEnsayo?: number;
  }> = [];
  const hojasResumen: HojaResumenItem[] = [];
  const startDataIdx = headerRowIdx + 1;
  const maxDescCol =
    ultCol > descCol
      ? ultCol
      : hojaCol > descCol
      ? hojaCol
      : descCol + 3;

  for (let i = startDataIdx; i < rows.length; i++) {
    const row = rows[i];
    const joinedRowText = row.join(' ').trim();
    if (
      /(?:^|\s)obra\s*[:=\-]/i.test(joinedRowText) ||
      /^(?:c[oó]digo|fecha|emisor|revis[oó]|aprob[oó])\s*:/i.test(joinedRowText) ||
      /^p[aá]gina\s+\d+/i.test(joinedRowText) ||
      /^rfa[-\s]/i.test(joinedRowText)
    ) {
      continue;
    }

    const rawCarCell = (row[carCol] || '').trim().toUpperCase();
    const carRaw = rawCarCell
      .replace(/^CAR[AÁ]TULA\s*[:.-]?\s*/i, '')
      .replace(/[.)\-:]+$/, '')
      .trim();
    let descRaw = (row[descCol] || '').trim();
    if (!descRaw && carRaw) {
      for (let c = descCol + 1; c < Math.min(row.length, maxDescCol); c++) {
        if ((row[c] || '').trim()) {
          descRaw = row[c].trim();
          break;
        }
      }
    }
    const carNorm = normalizeHeaderKey(carRaw);
    const matchesObraToken = carRaw.length > 1 && Boolean(obraNombre) && obraNombre.includes(carRaw);

    if (carNorm !== 'desde' && carNorm !== 'hasta' && !matchesObraToken) {
      if (isValidCaratulaId(carRaw)) {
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
      const hojaCarRaw = (hojaCarCol !== -1 ? row[hojaCarCol] || '' : '')
        .trim()
        .toUpperCase()
        .replace(/^CAR[AÁ]TULA\s*[:.-]?\s*/i, '')
        .trim();
      const hojaCar = isValidCaratulaId(hojaCarRaw) ? hojaCarRaw : '';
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
      croquisPiezaTipo: isEmpalme ? 'empalme_tope_wah' : 'custom',
      croquisCustomImage: null,
      numeroDetalles: isEmpalme ? 3 : 4,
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

const buildCaratulaLoteKey = (lote: string, docName: string): string => {
  const cleanLote = lote.trim() || 'SN';
  const stem = docName
    .replace(/\.[^.]+$/, '')
    .replace(/_[0-9a-f]{8}$/i, '')
    .replace(/[\s_-]+/g, '_')
    .toUpperCase();
  return stem ? `${cleanLote}::${stem}` : lote.trim() || '__default__';
};

const extractBatchSignature = (docName: string, lote: string): string => {
  const cleanStem = docName
    .replace(/\.[^.]+$/, '')
    .replace(/_[0-9a-f]{8}$/i, '')
    .replace(/[\s-]+/g, '_')
    .toUpperCase();
  const loteSuffixMatch = cleanStem.match(/(?:^|_)LOTE_(\d+(?:_\d+)?)(?:$|_)/);
  if (loteSuffixMatch) {
    return `LOTE_${loteSuffixMatch[1]}`;
  }
  const cleanLote = lote.trim();
  if (cleanLote) {
    return `LOTE_${cleanLote.replace(/[\s-]+/g, '_').toUpperCase()}`;
  }
  return cleanStem || 'DEFAULT';
};

const createPendingBatchPiezas = (
  count: number,
  descripcion: string,
  lote: string,
  batchKey: string
): PiezaItem[] => {
  const safeCount = Math.min(Math.max(0, count), 500);
  const stamp = Date.now();
  return Array.from({ length: safeCount }, (_, idx) => ({
    id: `pieza-${stamp}-${batchKey}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    identificacion: `Pendiente #${idx + 1}`,
    descripcion,
    ensayoNumero: '',
    ...(lote.trim() ? { lote: lote.trim() } : {}),
    batchKey,
  }));
};

const parseExcelCaratulaCoverSheet = (
  rows: string[][],
  fallbackFileName: string,
  sheetKey?: string,
  options?: { fallbackToFilename?: boolean }
): ObraItem | null => {
  if (rows.length === 0) return null;
  const topRows = rows.slice(0, 20);
  const topNormText = normalizeHeaderKey(topRows.map((r) => r.join(' ')).join('\n'));
  const isCover =
    topNormText.includes('caratula') &&
    (topNormText.includes('tipo pieza') ||
      (topNormText.includes('cantidad') &&
        (topNormText.includes('tope') || topNormText.includes('soldaduras con pc'))));
  if (!isCover) return null;

  let obraNombre = '';
  let caratulaLetra = '';
  let lote = '';
  let tipoPieza = '';
  let cantidad = 0;
  let cantidadEvaluar = 0;
  let hasTopeX = false;
  let hasPcX = false;

  const findNextNonEmpty = (row: string[], startIdx: number): string => {
    for (let j = startIdx + 1; j < row.length; j++) {
      const v = (row[j] || '').trim();
      if (v) return v;
    }
    return '';
  };

  for (let i = 0; i < topRows.length; i++) {
    const row = topRows[i];
    for (let j = 0; j < row.length; j++) {
      const cell = (row[j] || '').trim();
      if (!cell) continue;
      const norm = normalizeHeaderKey(cell).replace(/[:º°.\s]+/g, ' ').trim();

      if (!obraNombre && (norm === 'obra' || norm.startsWith('obra '))) {
        const inlineM = cell.match(/^obra\s*:\s*(.+)$/i);
        const raw = inlineM ? inlineM[1].trim() : findNextNonEmpty(row, j);
        if (raw && !normalizeHeaderKey(raw).includes('hoja')) {
          obraNombre = raw.toUpperCase();
        }
      }

      if (norm === 'tope' || norm.includes('tope')) {
        const prev = j > 0 ? (row[j - 1] || '').trim().toUpperCase() : '';
        if (prev === 'X' || /^\[\s*X\s*\]\s*TOPE/i.test(cell) || /^X\s+TOPE/i.test(cell)) {
          hasTopeX = true;
        }
      }
      if (norm.includes('soldaduras con pc')) {
        const prev = j > 0 ? (row[j - 1] || '').trim().toUpperCase() : '';
        if (
          prev === 'X' ||
          /^\[\s*X\s*\]\s*SOLDADURAS/i.test(cell) ||
          /^X\s+SOLDADURAS/i.test(cell)
        ) {
          hasPcX = true;
        }
      }

      if (!caratulaLetra && (norm === 'caratula' || norm.startsWith('caratula '))) {
        const colonIdx = cell.indexOf(':');
        const afterColon = colonIdx !== -1 ? cell.slice(colonIdx + 1).trim() : '';
        const raw = afterColon || findNextNonEmpty(row, j);
        const cleaned = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        if (cleaned && isValidCaratulaId(cleaned) && cleaned !== 'TOPE') {
          caratulaLetra = cleaned;
        }
      }

      if (!lote && (norm === 'n lote' || norm === 'nro lote' || norm === 'lote' || norm.includes('lote'))) {
        const colonIdx = cell.indexOf(':');
        const afterColon = colonIdx !== -1 ? cell.slice(colonIdx + 1).trim() : '';
        const raw = afterColon || findNextNonEmpty(row, j);
        if (raw && !normalizeHeaderKey(raw).includes('tipo pieza')) {
          lote = raw;
        }
      }

      if (!tipoPieza && norm.includes('tipo pieza')) {
        const colonIdx = cell.indexOf(':');
        const afterColon = colonIdx !== -1 ? cell.slice(colonIdx + 1).trim() : '';
        const raw = afterColon || findNextNonEmpty(row, j);
        if (raw && !/^\d+$/.test(raw)) {
          tipoPieza = raw;
        }
      }

      if (norm === 'cantidad' || (norm.startsWith('cantidad ') && !norm.includes('evaluar'))) {
        const colonIdx = cell.indexOf(':');
        const afterColon = colonIdx !== -1 ? cell.slice(colonIdx + 1).trim() : '';
        const raw = afterColon || findNextNonEmpty(row, j);
        const num = parseInt(raw, 10);
        if (!isNaN(num) && num > 0) cantidad = num;
      }

      if (norm.includes('cantidad a evaluar')) {
        const colonIdx = cell.indexOf(':');
        const afterColon = colonIdx !== -1 ? cell.slice(colonIdx + 1).trim() : '';
        const raw = afterColon || findNextNonEmpty(row, j);
        const num = parseInt(raw, 10);
        if (!isNaN(num) && num > 0) cantidadEvaluar = num;
      }
    }
  }

  if (!caratulaLetra) return null;
  if (!obraNombre && options?.fallbackToFilename !== false) {
    obraNombre = fallbackFileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').toUpperCase();
  }

  const lowerTipo = normalizeHeaderKey(tipoPieza);
  let empalmeATope = hasTopeX;
  let cordonesSoldaduraPC = hasPcX;
  if (!hasTopeX && !hasPcX) {
    if (lowerTipo.includes('empalme') || lowerTipo.includes('tope')) {
      empalmeATope = true;
    } else if (lowerTipo.includes('pc') || lowerTipo.includes('p.c') || lowerTipo.includes('cordon')) {
      cordonesSoldaduraPC = true;
    }
  }

  const titulo =
    tipoPieza ||
    (empalmeATope && !cordonesSoldaduraPC
      ? 'Empalme a tope'
      : cordonesSoldaduraPC && !empalmeATope
      ? 'Cordones con soldadura P.C.'
      : `Alcance Carátula ${caratulaLetra}`);

  const docRef = sheetKey ? `${fallbackFileName}_${sheetKey}` : fallbackFileName;
  const loteKey = buildCaratulaLoteKey(lote, docRef);
  const batchKey = extractBatchSignature(docRef, lote);
  const pendingPiezas =
    cantidad > 0 ? createPendingBatchPiezas(cantidad, tipoPieza || titulo, lote, batchKey) : [];
  const today = new Date().toLocaleDateString('es-AR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return {
    id: `obra-${Date.now()}`,
    nombre: obraNombre,
    estado: 'PLANIFICACION',
    fechaCreacion: today,
    caratulas: [
      {
        id: `car-${Date.now()}-0`,
        letra: caratulaLetra,
        titulo,
        cordonesSoldaduraPC,
        empalmeATope,
        croquisPiezaTipo: empalmeATope && !cordonesSoldaduraPC ? 'empalme_tope_wah' : 'custom',
        croquisCustomImage: null,
        numeroDetalles: empalmeATope && !cordonesSoldaduraPC ? 3 : 4,
        ...(cantidad > 0
          ? { cantidadPiezas: cantidad, loteQuantities: { [loteKey]: cantidad } }
          : {}),
        ...(cantidadEvaluar > 0
          ? { cantidadEvaluar, loteEvalQuantities: { [loteKey]: cantidadEvaluar } }
          : {}),
        piezas: pendingPiezas,
      },
    ],
    hojasResumen: [],
  };
};

export const parseCaratulaCoverFromPdf = async (
  file: File,
  options?: { fallbackToFilename?: boolean }
): Promise<ObraItem | null> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  if (pdf.numPages < 1) return null;

  const page1 = await pdf.getPage(1);
  const page1Rows = await extractPdfTextRows(page1);
  if (page1Rows.length === 0) return null;

  const fullText = page1Rows.map((r) => r.text).join('\n');
  const normFull = normalizeHeaderKey(fullText);

  // Exclude UT planillas and non-cover PDFs
  if (
    normFull.includes('planilla registro perteneciente') ||
    normFull.includes('tabla registro ensayo') ||
    normFull.includes('rfa 09 52')
  ) {
    return null;
  }

  const hasCoverMarkers =
    normFull.includes('caratula') &&
    (normFull.includes('tipo pieza') ||
      (normFull.includes('cantidad') &&
        (normFull.includes('tope') ||
          normFull.includes('soldaduras con pc') ||
          normFull.includes('ut n'))));
  if (!hasCoverMarkers) return null;

  const allItems = page1Rows.flatMap((r) => r.items);
  const normLabel = (val: string) =>
    normalizeHeaderKey(val).replace(/[:º°.\s]+/g, ' ').trim();

  // 1. Top OBRA:
  let obraNombre = '';
  const hojaHeader = allItems.find((it) => {
    const n = normLabel(it.str);
    return it.y > 740 && (n === 'n de hoja' || n === 'nro de hoja' || n.includes('de hoja'));
  });
  const obraLabel = allItems.find((it) => {
    const n = normLabel(it.str);
    return it.y > 680 && (n === 'obra' || n.startsWith('obra '));
  });
  if (obraLabel) {
    const colonIdx = obraLabel.str.indexOf(':');
    const inlineVal = colonIdx !== -1 ? obraLabel.str.slice(colonIdx + 1).trim() : '';
    if (inlineVal && !normalizeHeaderKey(inlineVal).includes('hoja')) {
      obraNombre = inlineVal.toUpperCase();
    } else {
      const rightCells = allItems
        .filter(
          (c) =>
            Math.abs(c.y - obraLabel.y) <= 8 &&
            c.x >= obraLabel.x + Math.min(obraLabel.w * 0.75, 18) &&
            c.x < (hojaHeader ? hojaHeader.x - 10 : 500)
        )
        .sort((a, b) => a.x - b.x);
      if (rightCells.length > 0) {
        obraNombre = rightCells.map((c) => c.str).join(' ').trim().toUpperCase();
      }
    }
  }

  // 2. [X] TOPE vs [X] SOLDADURAS CON PC row
  const topeCell = allItems.find((it) => it.y > 680 && normLabel(it.str) === 'tope');
  const soldPcCell = allItems.find(
    (it) => it.y > 680 && normLabel(it.str).includes('soldaduras con pc')
  );
  const topePcRowY = topeCell?.y ?? soldPcCell?.y ?? 758;
  let hasTopeX = false;
  let hasPcX = false;

  for (const it of allItems) {
    if (Math.abs(it.y - topePcRowY) > 10) continue;
    const upper = it.str.trim().toUpperCase();
    if (upper === 'X') {
      if (topeCell && it.x < topeCell.x + 8 && it.x >= topeCell.x - 45) {
        hasTopeX = true;
      } else if (
        soldPcCell &&
        it.x >= (topeCell ? topeCell.x + topeCell.w : 190) &&
        it.x < soldPcCell.x + 8
      ) {
        hasPcX = true;
      }
    } else if (/^X\s+TOPE\b/i.test(upper)) {
      hasTopeX = true;
    } else if (/^X\s+SOLDADURAS\s+CON\s+PC/i.test(upper)) {
      hasPcX = true;
    }
  }

  // 3. Locate CARATULA / LOTE / TIPO PIEZA / CANTIDAD / Table Header anchors
  const caratulaLbl = allItems.find((it) => {
    const n = normLabel(it.str);
    return it.y < topePcRowY - 5 && it.y > 620 && (n === 'caratula' || n.startsWith('caratula '));
  });
  const loteLbl = allItems.find((it) => {
    const n = normLabel(it.str);
    return (
      it.y < topePcRowY - 5 &&
      it.y > 620 &&
      (n === 'n lote' || n === 'nro lote' || n === 'lote' || n.endsWith(' lote'))
    );
  });
  const tipoLbl = allItems.find((it) => {
    const n = normLabel(it.str);
    return it.y < topePcRowY - 5 && it.y > 620 && n.includes('tipo pieza');
  });
  const cantLbl = allItems.find((it) => {
    const n = normLabel(it.str);
    return (
      it.y < (caratulaLbl?.y ?? topePcRowY) - 5 &&
      it.y > 620 &&
      (n === 'cantidad' || (n.startsWith('cantidad ') && !n.includes('evaluar')))
    );
  });
  const cantEvalLbl = allItems.find((it) => {
    const n = normLabel(it.str);
    return it.y < (caratulaLbl?.y ?? topePcRowY) - 5 && it.y > 620 && n.includes('cantidad a evaluar');
  });
  const tableHeaderPieza = allItems.find(
    (it) => it.y < topePcRowY && it.y > 600 && normLabel(it.str) === 'pieza'
  );
  const tableHeaderUt = allItems.find(
    (it) =>
      it.y < topePcRowY &&
      it.y > 600 &&
      (normLabel(it.str) === 'ut n' || normLabel(it.str) === 'ut nro')
  );

  const carRowY = caratulaLbl?.y ?? loteLbl?.y ?? tipoLbl?.y ?? 743;
  const cantRowY = cantLbl?.y ?? cantEvalLbl?.y ?? carRowY - 17;
  const tableHeaderY = tableHeaderPieza?.y ?? tableHeaderUt?.y ?? cantRowY - 25;

  const isHeaderLabelCell = (it: PdfTextCell) => {
    const n = normLabel(it.str);
    return (
      n.startsWith('caratula') ||
      n === 'n lote' ||
      n === 'nro lote' ||
      n === 'lote' ||
      n.startsWith('tipo pieza') ||
      n.startsWith('cantidad') ||
      n.startsWith('obra') ||
      n === 'tope' ||
      n.includes('soldaduras con pc') ||
      n === 'ut' ||
      n === 'ut n' ||
      n === 'pieza'
    );
  };

  const readBoundedSlot = (
    lbl: PdfTextCell | undefined,
    maxX: number,
    rowY: number,
    minY: number,
    maxY: number
  ): string => {
    if (!lbl) return '';
    const colonIdx = lbl.str.indexOf(':');
    if (colonIdx !== -1) {
      const inline = lbl.str.slice(colonIdx + 1).trim();
      if (inline) return inline;
    }
    const minX = lbl.x + Math.min(lbl.w * 0.75, 18);
    const matching = allItems
      .filter(
        (c) =>
          c !== lbl &&
          Math.abs(c.y - rowY) <= 8 &&
          c.y >= minY &&
          c.y <= maxY &&
          c.x >= minX &&
          c.x < maxX &&
          !isHeaderLabelCell(c)
      )
      .sort((a, b) => a.x - b.x);
    return matching.map((c) => c.str).join(' ').replace(/\s+/g, ' ').trim();
  };

  const carMaxX = loteLbl ? loteLbl.x - 4 : tipoLbl ? tipoLbl.x - 4 : 300;
  const loteMaxX = tipoLbl ? tipoLbl.x - 4 : 400;
  const rawCar = readBoundedSlot(caratulaLbl, carMaxX, carRowY, cantRowY + 5, topePcRowY - 5);
  const rawLote = readBoundedSlot(loteLbl, loteMaxX, carRowY, cantRowY + 5, topePcRowY - 5);
  const rawTipo = readBoundedSlot(tipoLbl, 999, carRowY, cantRowY + 5, topePcRowY - 5);

  const cantMaxX = cantEvalLbl ? cantEvalLbl.x - 4 : 300;
  const rawCant = readBoundedSlot(cantLbl, cantMaxX, cantRowY, tableHeaderY + 5, carRowY - 5);
  const rawCantEval = readBoundedSlot(cantEvalLbl, 999, cantRowY, tableHeaderY + 5, carRowY - 5);

  const caratulaLetra = rawCar.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!caratulaLetra || !isValidCaratulaId(caratulaLetra)) {
    return null;
  }

  let tipoPieza = rawTipo.replace(/^[:\s-]+/, '').trim();
  const normTipo = normalizeHeaderKey(tipoPieza);
  if (
    /^\d+$/.test(tipoPieza) ||
    normTipo.includes('corresponde mes') ||
    /^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i.test(
      normTipo
    )
  ) {
    tipoPieza = '';
  }

  const cantNumMatch = rawCant.match(/\d+/);
  const cantEvalMatch = rawCantEval.match(/\d+/);
  const cantidad = cantNumMatch ? parseInt(cantNumMatch[0], 10) : 0;
  const cantidadEvaluar = cantEvalMatch ? parseInt(cantEvalMatch[0], 10) : 0;

  // 4. Optional listed pieces table between tableHeaderY and footer
  const footerCells = allItems.filter((it) => {
    if (it.y > 400) return false;
    const n = normalizeHeaderKey(it.str);
    return n.includes('corresponde mes') || n.includes('cantidades parciales') || n.startsWith('obra');
  });
  const footerTopY = footerCells.length > 0 ? Math.max(...footerCells.map((c) => c.y)) + 8 : 190;

  const resHeader = allItems.find(
    (it) => Math.abs(it.y - tableHeaderY) <= 8 && normalizeHeaderKey(it.str) === 'resultado'
  );
  const fechaEvalHeader = allItems.find(
    (it) => Math.abs(it.y - tableHeaderY) <= 8 && normalizeHeaderKey(it.str).includes('fecha evaluacion')
  );
  const fechaRepHeader = allItems.find(
    (it) => Math.abs(it.y - tableHeaderY) <= 8 && normalizeHeaderKey(it.str).includes('fecha reparacion')
  );

  let empalmeATope = hasTopeX;
  let cordonesSoldaduraPC = hasPcX;
  if (!hasTopeX && !hasPcX) {
    if (normTipo.includes('empalme') || normTipo.includes('tope')) {
      empalmeATope = true;
    } else if (normTipo.includes('pc') || normTipo.includes('p.c') || normTipo.includes('cordon')) {
      cordonesSoldaduraPC = true;
    }
  }

  const titulo =
    tipoPieza ||
    (empalmeATope && !cordonesSoldaduraPC
      ? 'Empalme a tope'
      : cordonesSoldaduraPC && !empalmeATope
      ? 'Cordones con soldadura P.C.'
      : `Alcance Carátula ${caratulaLetra}`);

  const piezas: PiezaItem[] = [];
  if (tableHeaderPieza) {
    const utX = tableHeaderUt?.x ?? 115;
    const piezaX = tableHeaderPieza.x - 25;
    const resX = resHeader ? resHeader.x - 15 : 260;
    const feX = fechaEvalHeader ? fechaEvalHeader.x - 10 : 345;
    const frX = fechaRepHeader ? fechaRepHeader.x - 10 : 460;

    for (const row of page1Rows) {
      if (row.y >= tableHeaderY - 8 || row.y <= footerTopY) continue;
      const piezaText = row.items
        .filter((it) => it.x >= piezaX && it.x < resX)
        .map((it) => it.str)
        .join(' ')
        .trim();
      if (!piezaText || /^[_-\s]+$/.test(piezaText)) continue;

      const utText = row.items
        .filter((it) => it.x >= utX - 20 && it.x < piezaX)
        .map((it) => it.str)
        .join(' ')
        .trim();
      const resText = row.items
        .filter((it) => it.x >= resX && it.x < feX)
        .map((it) => it.str)
        .join(' ')
        .trim()
        .toUpperCase();
      const feText = row.items
        .filter((it) => it.x >= feX && it.x < frX)
        .map((it) => it.str)
        .join(' ')
        .trim();
      const frText = row.items
        .filter((it) => it.x >= frX)
        .map((it) => it.str)
        .join(' ')
        .trim();

      const validRes =
        resText === 'APROBADO' || resText === 'RECHAZADO' || resText === 'CONDICIONAL'
          ? (resText as ReportData['resultadoEnsayo'])
          : '';

      piezas.push({
        id: `pieza-${Date.now()}-${piezas.length}`,
        identificacion: piezaText,
        descripcion: tipoPieza || titulo,
        ensayoNumero: /^\d+$/.test(utText) ? utText : '',
        lote: rawLote || undefined,
        fechaReparacion: frText || undefined,
        ...(validRes || feText
          ? {
              reportData: {
                ...blankReport,
                obra: obraNombre || 'OBRA IMPORTADA',
                caratula: caratulaLetra,
                identificacionPieza: piezaText,
                descripcionPieza: tipoPieza || titulo,
                ensayoNumero: /^\d+$/.test(utText) ? utText : '',
                cordonesSoldaduraPC,
                empalmeATope,
                resultadoEnsayo: validRes,
                fechaEvaluacion: feText,
                fechaAprobacion: validRes === 'APROBADO' ? feText : '',
                lote: rawLote || '',
                fechaReparacion: frText || '',
                croquisPiezaTipo:
                  empalmeATope && !cordonesSoldaduraPC ? 'empalme_tope_wah' : 'custom',
                numeroDetalles: empalmeATope && !cordonesSoldaduraPC ? 3 : 4,
              },
            }
          : {}),
      });
    }
  }

  const maxUt = piezas.reduce((max, p) => {
    const n = parseInt(p.ensayoNumero, 10);
    return !isNaN(n) && n > max ? n : max;
  }, 0);

  if (!obraNombre && options?.fallbackToFilename !== false) {
    obraNombre = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').toUpperCase();
  }

  const loteKey = buildCaratulaLoteKey(rawLote, file.name);
  const batchKey = extractBatchSignature(file.name, rawLote);
  if (cantidad > piezas.length && cantidad <= 500) {
    const remaining = cantidad - piezas.length;
    piezas.push(
      ...createPendingBatchPiezas(remaining, tipoPieza || titulo, rawLote, batchKey)
    );
  }
  const today = new Date().toLocaleDateString('es-AR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return {
    id: `obra-${Date.now()}`,
    nombre: obraNombre,
    estado: maxUt > 0 || piezas.some((p) => p.reportData?.resultadoEnsayo) ? 'EN_PROCESO' : 'PLANIFICACION',
    fechaCreacion: today,
    caratulas: [
      {
        id: `car-${Date.now()}-0`,
        letra: caratulaLetra,
        titulo,
        cordonesSoldaduraPC,
        empalmeATope,
        croquisPiezaTipo: empalmeATope && !cordonesSoldaduraPC ? 'empalme_tope_wah' : 'custom',
        croquisCustomImage: null,
        numeroDetalles: empalmeATope && !cordonesSoldaduraPC ? 3 : 4,
        ...(maxUt > 0 ? { ultimoEnsayoRegistrado: maxUt } : {}),
        ...(cantidad > 0
          ? { cantidadPiezas: cantidad, loteQuantities: { [loteKey]: cantidad } }
          : {}),
        ...(cantidadEvaluar > 0
          ? { cantidadEvaluar, loteEvalQuantities: { [loteKey]: cantidadEvaluar } }
          : {}),
        piezas,
      },
    ],
    hojasResumen: [],
  };
};

export const parseControlSheetFromPdf = async (
  file: File,
  options?: { fallbackToFilename?: boolean }
): Promise<ObraItem | null> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  if (pdf.numPages < 1) return null;

  const page1 = await pdf.getPage(1);
  const page1Rows = await extractPdfTextRows(page1);
  if (page1Rows.length === 0) return null;

  const fullText = page1Rows.map((r) => r.text).join('\n');
  const normFull = normalizeHeaderKey(fullText);

  if (
    normFull.includes('planilla registro perteneciente') ||
    normFull.includes('tabla registro ensayo') ||
    normFull.includes('rfa 09 52')
  ) {
    return null;
  }

  // Exclude standard UT/TOPE cover form
  if (
    normFull.includes('caratula') &&
    (normFull.includes('cantidad a evaluar') ||
      normFull.includes('soldaduras con pc') ||
      (normFull.includes('tipo pieza') && normFull.includes('tope')))
  ) {
    return null;
  }

  // Locate header band (allowing <= 10pt Y offset when merged cells center CARATULA and DESCRIPCION slightly differently)
  let headerRowIdx = -1;
  let headerBandItems: PdfTextCell[] = [];
  const isDescHeaderStr = (n: string) =>
    n.includes('descripcion') ||
    n.includes('detalle') ||
    n.includes('tipo pieza') ||
    n.includes('tipo de pieza') ||
    n.includes('designacion') ||
    n.includes('elemento') ||
    n.includes('alcance');

  for (let i = 0; i < Math.min(page1Rows.length, 30); i++) {
    const bandRows = page1Rows.filter((r) => Math.abs(r.y - page1Rows[i].y) <= 10);
    const bandItems = bandRows.flatMap((r) => r.items).sort((a, b) => a.x - b.x);
    const bandNorm = normalizeHeaderKey(bandItems.map((it) => it.str).join(' '));
    const hasCar = /\bcaratula\b/.test(bandNorm);
    const hasDesc = isDescHeaderStr(bandNorm);
    if (hasCar && hasDesc) {
      headerRowIdx = page1Rows.findIndex((r) => r === bandRows[bandRows.length - 1]);
      if (headerRowIdx === -1) headerRowIdx = i;
      headerBandItems = bandItems;
      break;
    }
  }
  if (headerRowIdx === -1) return null;

  const headerItems = headerBandItems;
  const descItem = headerItems.find((it) => {
    const n = normalizeHeaderKey(it.str);
    return (
      isDescHeaderStr(n) ||
      n === 'tipo'
    );
  });
  if (!descItem) return null;

  const carItem =
    headerItems.find(
      (it) => it.x < descItem.x && normalizeHeaderKey(it.str).startsWith('caratula')
    ) || headerItems.find((it) => normalizeHeaderKey(it.str).startsWith('caratula'));
  if (!carItem) return null;
  if (carItem.str.trim().endsWith(':') && descItem.str.trim().endsWith(':')) {
    return null;
  }

  const ultItem = headerItems.find(
    (it) => it.x > descItem.x && normalizeHeaderKey(it.str).includes('ultimo')
  );
  const hojaItem = headerItems.find(
    (it) => it.x > descItem.x && normalizeHeaderKey(it.str).includes('hoja')
  );
  const hojaCarItem = hojaItem
    ? headerItems.find(
        (it) => it.x > hojaItem.x && normalizeHeaderKey(it.str).startsWith('caratula')
      )
    : undefined;
  const loteItem = hojaItem
    ? headerItems.find((it) => it.x > hojaItem.x && normalizeHeaderKey(it.str).includes('lote'))
    : undefined;
  const mesItem = hojaItem
    ? headerItems.find((it) => it.x > hojaItem.x && normalizeHeaderKey(it.str).includes('mes'))
    : undefined;

  let desdeItem: PdfTextCell | undefined;
  let hastaItem: PdfTextCell | undefined;
  const subRow = page1Rows[headerRowIdx + 1];
  if (subRow && hojaItem) {
    const subNorm = normalizeHeaderKey(subRow.text);
    if (subNorm.includes('desde') || subNorm.includes('hasta')) {
      desdeItem = subRow.items.find(
        (it) => it.x > hojaItem.x && normalizeHeaderKey(it.str) === 'desde'
      );
      hastaItem = subRow.items.find(
        (it) => it.x > hojaItem.x && normalizeHeaderKey(it.str) === 'hasta'
      );
    }
  }

  // Build ordered columns (carCol=0, descCol=1, ...)
  interface PdfColDef {
    idx: number;
    header: string;
    minX: number;
    maxX: number;
  }
  const rightDescStop = headerItems.find((it) => {
    if (it.x <= descItem.x + descItem.w + 8) return false;
    const n = normalizeHeaderKey(it.str).replace(/[:.\-]+$/, '');
    return (
      n.includes('ultimo') ||
      n.includes('hoja') ||
      n.includes('cantidad') ||
      n === 'cant' ||
      n.includes('lote') ||
      n.includes('espesor') ||
      n.includes('observ') ||
      n.includes('estado') ||
      n.includes('fecha') ||
      n.includes('metodo') ||
      n.includes('norma')
    );
  });
  const leftOfCarHeader = [...headerItems]
    .reverse()
    .find((it) => it.x + it.w < carItem.x - 6);
  const carLeftBound = leftOfCarHeader
    ? (leftOfCarHeader.x + leftOfCarHeader.w + carItem.x) / 2
    : Math.max(-999, carItem.x - 35);

  const cols: PdfColDef[] = [];
  const carRightBound = Math.min(carItem.x + carItem.w + 18, descItem.x - 4);
  const descRightBound = ultItem
    ? ultItem.x - 10
    : hojaItem
    ? hojaItem.x - 10
    : rightDescStop
    ? rightDescStop.x - 8
    : 9999;

  cols.push({ idx: 0, header: 'CARATULA', minX: carLeftBound, maxX: carRightBound });
  cols.push({ idx: 1, header: 'DESCRIPCION', minX: carRightBound, maxX: descRightBound });
  if (ultItem) {
    cols.push({
      idx: cols.length,
      header: 'ULTIMO ENSAYO REGISTRADO',
      minX: descRightBound,
      maxX: hojaItem ? hojaItem.x - 8 : 9999,
    });
  }
  if (hojaItem) {
    const rightAnchors: Array<{ header: string; x: number }> = [
      { header: 'N DE HOJA', x: hojaItem.x },
      ...(hojaCarItem ? [{ header: 'CARATULA', x: hojaCarItem.x }] : []),
      ...(loteItem ? [{ header: 'LOTE', x: loteItem.x }] : []),
      ...(desdeItem ? [{ header: 'DESDE', x: desdeItem.x }] : []),
      ...(hastaItem ? [{ header: 'HASTA', x: hastaItem.x }] : []),
      ...(mesItem ? [{ header: 'MES DE REGISTRO', x: mesItem.x }] : []),
    ].sort((a, b) => a.x - b.x);

    for (let k = 0; k < rightAnchors.length; k++) {
      const cur = rightAnchors[k];
      const next = rightAnchors[k + 1];
      const prevMax = cols[cols.length - 1].maxX;
      const minX = k === 0 ? prevMax : (rightAnchors[k - 1].x + cur.x) / 2;
      const maxX = next ? (cur.x + next.x) / 2 : 9999;
      cols.push({ idx: cols.length, header: cur.header, minX, maxX });
    }
  }

  const tableRows: string[][] = [];
  const preHeaderEnd = page1Rows.findIndex((r) => Math.abs(r.y - page1Rows[headerRowIdx].y) <= 10);
  for (let i = 0; i < (preHeaderEnd !== -1 ? preHeaderEnd : headerRowIdx); i++) {
    tableRows.push(page1Rows[i].items.map((it) => it.str.trim()).filter(Boolean));
  }
  tableRows.push(cols.map((c) => c.header));

  const mapPageRowsToCols = (rows: PdfTextRow[], startIdx: number) => {
    for (let i = startIdx; i < rows.length; i++) {
      const row = rows[i];
      const rowText = row.text.trim();
      const rowNorm = normalizeHeaderKey(rowText);
      if (/\bcaratula\b/.test(rowNorm) && isDescHeaderStr(rowNorm)) continue;
      if (rowNorm === 'desde hasta' || rowNorm === 'desde' || rowNorm === 'hasta') continue;
      if (
        /\bobra\s*[:=\-]/i.test(rowText) ||
        /^p[aá]gina\s+\d+/i.test(rowText) ||
        /\bc[oó]digo\s*:/i.test(rowText) ||
        /^\s*rfa[-\s]/i.test(rowText)
      ) {
        continue;
      }
      const out = new Array<string>(cols.length).fill('');
      for (const item of row.items) {
        const cx = item.x + Math.min(item.w * 0.2, 6);
        const col = cols.find((c) => cx >= c.minX && cx < c.maxX);
        if (!col) continue;
        out[col.idx] = out[col.idx] ? `${out[col.idx]} ${item.str}` : item.str;
      }
      if (out.some((cell) => cell.trim().length > 0)) {
        tableRows.push(out.map((cell) => cell.trim()));
      }
    }
  };

  const dataStart = subRow && (desdeItem || hastaItem) ? headerRowIdx + 2 : headerRowIdx + 1;
  mapPageRowsToCols(page1Rows, dataStart);

  for (let p = 2; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const pRows = await extractPdfTextRows(page);
    if (pRows.length === 0) continue;

    // Detect if page p is a horizontal overflow page (e.g. Nº DE HOJA / DESDE / HASTA without DESCRIPCION)
    const pTopNorm = normalizeHeaderKey(pRows.slice(0, 12).map((r) => r.text).join('\n'));
    const hasRightHojasHeader =
      (pTopNorm.includes('de hoja') || (pTopNorm.includes('desde') && pTopNorm.includes('hasta'))) &&
      !isDescHeaderStr(pTopNorm);
    if (hasRightHojasHeader) {
      continue;
    }

    // If page p repeats the main table header, skip its repeated banner + header rows
    let pStart = 0;
    for (let i = 0; i < Math.min(pRows.length, 15); i++) {
      const rn = normalizeHeaderKey(pRows[i].text);
      if (/\bcaratula\b/.test(rn) && isDescHeaderStr(rn)) {
        const pSub = normalizeHeaderKey(pRows[i + 1]?.text || '');
        pStart = pSub.includes('desde') || pSub.includes('hasta') ? i + 2 : i + 1;
        break;
      }
    }
    mapPageRowsToCols(pRows, pStart);
  }

  return parseControlSheetRows(tableRows, file.name, options);
};

export const parseObraFromFile = async (
  file: File,
  options?: { fallbackToFilename?: boolean }
): Promise<ObraItem | null> => {
  const name = file.name.toLowerCase();

  if (name.endsWith('.pdf')) {
    return (
      (await parseCaratulaCoverFromPdf(file, options)) ||
      (await parseControlSheetFromPdf(file, options))
    );
  }

  if (name.endsWith('.csv') || name.endsWith('.txt') || name.endsWith('.tsv')) {
    const rawText = (await file.text()).replace(/^\uFEFF/, '');
    const lines = rawText.split(/\r?\n/);
    const sample = lines.slice(0, 5).join('\n');
    const delimiter = sample.includes(';') ? ';' : sample.includes('\t') ? '\t' : ',';
    const rows = lines.map((line) => line.split(delimiter).map((c) => c.trim()));
    return (
      parseControlSheetRows(rows, file.name, options) ||
      parseExcelCaratulaCoverSheet(rows, file.name, undefined, options)
    );
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  let combined: ObraItem | null = null;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
    const rows = rawRows.map((r) =>
      Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []
    );
    const parsedSheet =
      parseControlSheetRows(rows, file.name, { ...options, sheetName }) ||
      parseExcelCaratulaCoverSheet(rows, file.name, sheetName, options);
    if (parsedSheet) {
      combined = combined ? mergeParsedObraStructure(combined, parsedSheet) : parsedSheet;
    }
  }

  return combined;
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
  w: number;
  h: number;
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
    const w =
      typeof (rawItem as { width?: number }).width === 'number'
        ? (rawItem as { width: number }).width
        : str.length * 5;
    const rawH = (rawItem as { height?: number }).height;
    const h =
      typeof rawH === 'number' && rawH > 0
        ? rawH
        : Math.max(8, Math.abs(transform[3] ?? 10));
    cells.push({
      str,
      x: transform[4] ?? 0,
      y: transform[5] ?? 0,
      w,
      h,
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

/**
 * Detects and erases any remnant of the top-right "Evaluación Aceptable [ ] No aceptable [ ]"
 * Palpador box inside the croquis region when present.
 */
const eraseTopRightEvaluacionBoxOnCanvas = (
  ctx: CanvasRenderingContext2D,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): boolean => {
  const cropW = rightPx - leftPx;
  const cropH = bottomPx - topPx;
  if (cropW < 150 || cropH < 100) return false;

  const fullW = ctx.canvas.width;
  const fullH = ctx.canvas.height;
  const pixels = ctx.getImageData(0, 0, fullW, fullH).data;

  const isDark = (x: number, y: number, thr = 220) => {
    if (x < leftPx || x >= rightPx || y < topPx || y >= bottomPx) return false;
    const i = (y * fullW + x) * 4;
    return pixels[i] < thr && pixels[i + 1] < thr && pixels[i + 2] < thr;
  };

  const areaLeft = leftPx + Math.round(cropW * 0.45);
  const areaRight = rightPx - 1;
  const searchTop = topPx + 6;
  const searchBottom = Math.min(bottomPx - 10, topPx + Math.round(cropH * 0.28));
  const minW = Math.round(cropW * 0.16);
  const maxW = Math.round(cropW * 0.50);

  for (let y = searchBottom; y >= searchTop; y--) {
    let bestL = -1;
    let bestR = -1;
    let curL = -1;
    let gap = 0;

    for (let x = areaLeft; x <= areaRight; x++) {
      const hit = isDark(x, y, 222) || isDark(x, y + 1, 222);
      if (hit) {
        if (curL === -1) curL = x;
        gap = 0;
        if (x - curL > bestR - bestL) {
          bestL = curL;
          bestR = x;
        }
      } else if (curL !== -1) {
        gap++;
        if (gap > 1) {
          curL = -1;
          gap = 0;
        }
      }
    }

    const lineW = bestR - bestL;
    if (lineW < minW || lineW > maxW) continue;

    // Confirm clean white gap right below this horizontal border line
    let belowDark = 0;
    const belowEnd = Math.min(bottomPx - 1, y + 10);
    for (let gy = y + 3; gy <= belowEnd; gy++) {
      for (let gx = bestL + 5; gx <= bestR - 5; gx += 3) {
        if (isDark(gx, gy, 215)) belowDark++;
      }
    }
    if (belowDark > 4) continue;

    // Confirm vertical side borders rise up from bestL and bestR
    const checkSpan = Math.min(Math.round(lineW * 0.65), y - topPx);
    if (checkSpan < 14) continue;
    let lHits = 0;
    let rHits = 0;
    let boxTopY = Math.max(topPx, y - checkSpan);
    for (let sy = y; sy >= topPx; sy--) {
      const hasL =
        isDark(bestL, sy, 225) || isDark(bestL + 1, sy, 225) || isDark(bestL - 1, sy, 225) ||
        isDark(bestL + 2, sy, 225) || isDark(bestL - 2, sy, 225);
      const hasR =
        isDark(bestR, sy, 225) || isDark(bestR - 1, sy, 225) || isDark(bestR + 1, sy, 225) ||
        isDark(bestR - 2, sy, 225) || isDark(bestR + 2, sy, 225);
      if (y - sy <= checkSpan) {
        if (hasL) lHits++;
        if (hasR) rHits++;
      }
      if (hasL || hasR) {
        boxTopY = sy;
      } else if (y - sy > checkSpan) {
        break;
      }
    }
    const rightFlush = bestR >= areaRight - 3;
    if (lHits / (checkSpan + 1) < 0.62 || (!rightFlush && rHits / (checkSpan + 1) < 0.62)) {
      continue;
    }

    // Verify interior is lightly populated (text & 2 small checkboxes, not dense CAD truss lines)
    let intDark = 0;
    let intTot = 0;
    for (let iy = Math.max(topPx, y - checkSpan + 3); iy <= y - 3; iy += 2) {
      for (let ix = bestL + 4; ix <= bestR - 4; ix += 2) {
        intTot++;
        if (isDark(ix, iy, 220)) intDark++;
      }
    }
    if (intTot > 0 && intDark / intTot > 0.24) continue;

    ctx.fillStyle = '#ffffff';
    const x0 = Math.max(leftPx, bestL - 4);
    const y0 = Math.max(topPx, boxTopY - 4);
    const x1 = Math.min(rightPx, bestR + 5);
    const y1 = Math.min(bottomPx, y + 5);
    if (x1 > x0 && y1 > y0) {
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      return true;
    }
  }

  return false;
};

interface DetectedStampBoxItem {
  rect: [number, number, number, number];
  label: [number, number, number, number];
}

const OCR_GRID_W = 12;
const OCR_GRID_H = 16;

interface OcrGlyphTemplate {
  char: string;
  vec: Float32Array;
  aspect: number;
  holes: number;
}

let cachedOcrGlyphTemplates: OcrGlyphTemplate[] | null = null;

const countBitmapEnclosedHoles = (
  getDark: (x: number, y: number) => number,
  w: number,
  h: number,
  thr: number
): number => {
  if (w < 3 || h < 3) return 0;
  const bw = w + 2;
  const bh = h + 2;
  const visited = new Uint8Array(bw * bh);
  const queue = new Int32Array(bw * bh);

  const isInk = (bx: number, by: number): boolean => {
    const gx = bx - 1;
    const gy = by - 1;
    if (gx < 0 || gx >= w || gy < 0 || gy >= h) return false;
    return getDark(gx, gy) >= thr;
  };

  let regions = 0;
  let head = 0;
  let tail = 0;
  visited[0] = 1;
  queue[tail++] = 0;

  while (head < tail) {
    const idx = queue[head++];
    const cx = idx % bw;
    const cy = Math.floor(idx / bw);
    const nbs = [
      cx > 0 ? idx - 1 : -1,
      cx < bw - 1 ? idx + 1 : -1,
      cy > 0 ? idx - bw : -1,
      cy < bh - 1 ? idx + bw : -1,
    ];
    for (const ni of nbs) {
      if (ni >= 0 && !visited[ni]) {
        const nx = ni % bw;
        const ny = Math.floor(ni / bw);
        if (!isInk(nx, ny)) {
          visited[ni] = 1;
          queue[tail++] = ni;
        }
      }
    }
  }

  for (let by = 1; by < bh - 1; by++) {
    for (let bx = 1; bx < bw - 1; bx++) {
      const start = by * bw + bx;
      if (visited[start] || isInk(bx, by)) continue;
      let area = 0;
      head = 0;
      tail = 0;
      visited[start] = 1;
      queue[tail++] = start;
      while (head < tail) {
        const idx = queue[head++];
        area++;
        const cx = idx % bw;
        const cy = Math.floor(idx / bw);
        const nbs = [
          cx > 0 ? idx - 1 : -1,
          cx < bw - 1 ? idx + 1 : -1,
          cy > 0 ? idx - bw : -1,
          cy < bh - 1 ? idx + bw : -1,
        ];
        for (const ni of nbs) {
          if (ni >= 0 && !visited[ni]) {
            const nx = ni % bw;
            const ny = Math.floor(ni / bw);
            if (!isInk(nx, ny)) {
              visited[ni] = 1;
              queue[tail++] = ni;
            }
          }
        }
      }
      if (area >= 1) regions++;
    }
  }

  return regions;
};

const resampleGlyphGrid = (
  getDark: (x: number, y: number) => number,
  w: number,
  h: number
): Float32Array => {
  const vec = new Float32Array(OCR_GRID_W * OCR_GRID_H);
  let sum = 0;
  for (let gy = 0; gy < OCR_GRID_H; gy++) {
    const sy = h === 1 ? 0 : (gy / (OCR_GRID_H - 1)) * (h - 1);
    const y0 = Math.floor(sy);
    const y1 = Math.min(h - 1, y0 + 1);
    const wy = sy - y0;
    for (let gx = 0; gx < OCR_GRID_W; gx++) {
      const sx = w === 1 ? 0 : (gx / (OCR_GRID_W - 1)) * (w - 1);
      const x0 = Math.floor(sx);
      const x1 = Math.min(w - 1, x0 + 1);
      const wx = sx - x0;
      const val =
        getDark(x0, y0) * (1 - wx) * (1 - wy) +
        getDark(x1, y0) * wx * (1 - wy) +
        getDark(x0, y1) * (1 - wx) * wy +
        getDark(x1, y1) * wx * wy;
      vec[gy * OCR_GRID_W + gx] = val;
      sum += val;
    }
  }

  const mean = sum / vec.length;
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    vec[i] -= mean;
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 1e-6) {
    for (let i = 0; i < vec.length; i++) {
      vec[i] /= norm;
    }
  }
  return vec;
};

const getOcrGlyphTemplates = (): OcrGlyphTemplate[] => {
  if (cachedOcrGlyphTemplates) return cachedOcrGlyphTemplates;
  if (typeof document === 'undefined') return [];

  const chars = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L',
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    'e', 'm', '(', ')', '=',
  ];
  const fonts = [
    '12px Arial, Helvetica, sans-serif',
    '16px Arial, Helvetica, sans-serif',
    '16px "Segoe UI", Tahoma, "Liberation Sans", sans-serif',
    'bold 16px Arial, Helvetica, sans-serif',
  ];

  const canvas = document.createElement('canvas');
  canvas.width = 40;
  canvas.height = 40;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const templates: OcrGlyphTemplate[] = [];
  for (const font of fonts) {
    for (const ch of chars) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 40, 40);
      ctx.fillStyle = '#000000';
      ctx.font = font;
      ctx.textBaseline = 'top';
      ctx.fillText(ch, 8, 8);

      const data = ctx.getImageData(0, 0, 40, 40).data;
      let minX = 40;
      let minY = 40;
      let maxX = -1;
      let maxY = -1;
      let peak = 0;
      for (let y = 0; y < 40; y++) {
        for (let x = 0; x < 40; x++) {
          const i = (y * 40 + x) * 4;
          const d = (255 - (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])) / 255;
          if (d >= 0.12) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            if (d > peak) peak = d;
          }
        }
      }
      if (maxX < minX || maxY < minY || peak <= 0) continue;
      const cw = maxX - minX + 1;
      const chPx = maxY - minY + 1;
      const getDark = (gx: number, gy: number) => {
        const i = ((minY + gy) * 40 + (minX + gx)) * 4;
        return (255 - (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])) / (255 * peak);
      };
      templates.push({
        char: ch,
        vec: resampleGlyphGrid(getDark, cw, chPx),
        aspect: cw / chPx,
        holes: countBitmapEnclosedHoles(getDark, cw, chPx, 0.38),
      });
    }
  }

  cachedOcrGlyphTemplates = templates;
  return templates;
};

interface LabelGlyphCrop {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  peak: number;
}

const readBitmapStampDetailLabel = (
  pixels: Uint8ClampedArray,
  fullW: number,
  fullH: number,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number,
  labelBox: [number, number, number, number]
): { letter: DetailLetter; espesor: string } | null => {
  const templates = getOcrGlyphTemplates();
  if (templates.length === 0) return null;

  const [ll, lt, lr, lb] = labelBox;
  const rx0 = Math.max(leftPx, ll - 2);
  const ry0 = Math.max(topPx, lt - 2);
  const rx1 = Math.min(rightPx - 1, lr + 2);
  const ry1 = Math.min(bottomPx - 1, lb + 2);
  const rw = rx1 - rx0 + 1;
  const rh = ry1 - ry0 + 1;
  if (rw < 8 || rh < 4) return null;

  const darkAt = (x: number, y: number): number => {
    if (x < 0 || x >= fullW || y < 0 || y >= fullH) return 0;
    const i = (y * fullW + x) * 4;
    return Math.max(0, (255 - (0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2])) / 255);
  };

  let peakD = 0;
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      const d = darkAt(x, y);
      if (d > peakD) peakD = d;
    }
  }
  if (peakD < 0.25) return null;

  // Locate primary text row band
  let bandY0 = ry1;
  let bandY1 = ry0;
  for (let y = ry0; y <= ry1; y++) {
    let rowHits = 0;
    for (let x = rx0; x <= rx1; x++) {
      if (darkAt(x, y) >= peakD * 0.28) rowHits++;
    }
    if (rowHits >= 1) {
      if (y < bandY0) bandY0 = y;
      if (y > bandY1) bandY1 = y;
    }
  }
  const lineH = Math.max(5, bandY1 - bandY0 + 1);

  // Horizontal segmentation using adaptive darkness threshold
  const rawSegs: Array<[number, number]> = [];
  const segThr = peakD * 0.44;
  let segStart = -1;
  for (let x = rx0; x <= rx1; x++) {
    let colMax = 0;
    for (let y = bandY0; y <= bandY1; y++) {
      const d = darkAt(x, y);
      if (d > colMax) colMax = d;
    }
    if (colMax >= segThr) {
      if (segStart === -1) segStart = x;
    } else if (segStart !== -1) {
      rawSegs.push([segStart, x - 1]);
      segStart = -1;
    }
  }
  if (segStart !== -1) rawSegs.push([segStart, rx1]);

  // Recover faint decimal dots inside wide gaps if missed by segThr
  const recoveredSegs: Array<[number, number]> = [];
  for (let i = 0; i < rawSegs.length; i++) {
    recoveredSegs.push(rawSegs[i]);
    if (i < rawSegs.length - 1) {
      const gapL = rawSegs[i][1] + 1;
      const gapR = rawSegs[i + 1][0] - 1;
      if (gapR - gapL >= 2) {
        let dotStart = -1;
        let dotEnd = -1;
        for (let x = gapL + 1; x <= gapR - 1; x++) {
          let lowMax = 0;
          let highMax = 0;
          for (let y = bandY0; y <= bandY1; y++) {
            const d = darkAt(x, y);
            if (y >= bandY0 + Math.floor(lineH * 0.55)) {
              if (d > lowMax) lowMax = d;
            } else if (d > highMax) {
              highMax = d;
            }
          }
          if (lowMax >= peakD * 0.22 && highMax < peakD * 0.20) {
            if (dotStart === -1) dotStart = x;
            dotEnd = x;
          }
        }
        if (dotStart !== -1 && dotEnd - dotStart <= Math.max(3, Math.round(lineH * 0.35))) {
          recoveredSegs.push([dotStart, dotEnd]);
        }
      }
    }
  }
  recoveredSegs.sort((a, b) => a[0] - b[0]);

  const buildCrop = (sx0: number, sx1: number): LabelGlyphCrop | null => {
    let gx0 = sx1;
    let gx1 = sx0;
    let gy0 = bandY1;
    let gy1 = bandY0;
    let gPeak = 0;
    let inkSum = 0;
    for (let y = bandY0; y <= bandY1; y++) {
      for (let x = sx0; x <= sx1; x++) {
        const d = darkAt(x, y);
        if (d >= peakD * 0.18) {
          if (x < gx0) gx0 = x;
          if (x > gx1) gx1 = x;
          if (y < gy0) gy0 = y;
          if (y > gy1) gy1 = y;
          if (d > gPeak) gPeak = d;
          inkSum += d;
        }
      }
    }
    if (gx1 < gx0 || gy1 < gy0 || gPeak < peakD * 0.22 || inkSum < 0.35) return null;
    return { x0: gx0, x1: gx1, y0: gy0, y1: gy1, peak: gPeak };
  };

  const classifyCrop = (
    crop: LabelGlyphCrop,
    allowedChars: Set<string>
  ): { char: string; score: number } => {
    const cw = crop.x1 - crop.x0 + 1;
    const ch = crop.y1 - crop.y0 + 1;

    // Punctuation / operator heuristics before ZNCC
    if (
      (allowedChars.has('.') || allowedChars.has(',')) &&
      cw <= Math.max(3, Math.round(lineH * 0.36)) &&
      ch <= Math.max(4, Math.round(lineH * 0.42)) &&
      crop.y0 >= bandY0 + lineH * 0.48
    ) {
      return { char: '.', score: 0.95 };
    }
    if (
      allowedChars.has('=') &&
      ch >= 3 &&
      ch <= Math.max(6, Math.round(lineH * 0.52)) &&
      cw >= Math.max(3, Math.round(ch * 0.9)) &&
      crop.y0 >= bandY0 + lineH * 0.16 &&
      crop.y1 <= bandY1 - lineH * 0.14
    ) {
      const rowAvg = (ry: number) => {
        let s = 0;
        for (let x = crop.x0; x <= crop.x1; x++) s += darkAt(x, ry);
        return s / (cw * (crop.peak || 1));
      };
      const topInk = rowAvg(crop.y0);
      const botInk = rowAvg(crop.y1);
      const midY = Math.floor((crop.y0 + crop.y1) / 2);
      const midInk = rowAvg(midY);
      if (topInk >= 0.45 && botInk >= 0.45 && midInk <= Math.min(topInk, botInk) * 0.42) {
        return { char: '=', score: 0.96 };
      }
    }
    if (
      allowedChars.has('-') &&
      ch <= Math.max(2, Math.round(lineH * 0.24)) &&
      cw >= ch * 1.35 &&
      crop.y0 >= bandY0 + lineH * 0.28 &&
      crop.y1 <= bandY1 - lineH * 0.25
    ) {
      return { char: '-', score: 0.92 };
    }
    // Tall narrow parenthesis spans down to descender baseline (unlike digit '1')
    if (
      (allowedChars.has('(') || allowedChars.has(')')) &&
      cw <= Math.max(3, Math.round(lineH * 0.34)) &&
      ch >= Math.max(7, Math.round(lineH * 0.78)) &&
      crop.y1 >= bandY1 - 1
    ) {
      return { char: allowedChars.has('(') ? '(' : ')', score: 0.90 };
    }

    const normDark = (gx: number, gy: number) =>
      darkAt(crop.x0 + gx, crop.y0 + gy) / (crop.peak || 1);

    const candVec = resampleGlyphGrid(normDark, cw, ch);
    const candAspect = cw / ch;
    const candHoles = countBitmapEnclosedHoles(normDark, cw, ch, 0.38);

    const regionMean = (rxStart: number, rxEnd: number, ryStart: number, ryEnd: number) => {
      const ix0 = Math.max(0, Math.floor(rxStart * cw));
      const ix1 = Math.min(cw - 1, Math.floor(rxEnd * cw));
      const iy0 = Math.max(0, Math.floor(ryStart * ch));
      const iy1 = Math.min(ch - 1, Math.floor(ryEnd * ch));
      let s = 0;
      let n = 0;
      for (let yy = iy0; yy <= iy1; yy++) {
        for (let xx = ix0; xx <= ix1; xx++) {
          s += normDark(xx, yy);
          n++;
        }
      }
      return n > 0 ? s / n : 0;
    };

    const centerInk = regionMean(0.32, 0.68, 0.35, 0.65);
    const upperRightInk = regionMean(0.62, 0.98, 0.18, 0.45);
    const lowerLeftInk = regionMean(0.02, 0.38, 0.56, 0.80);
    const botRightInk = regionMean(0.55, 0.98, 0.78, 0.99);
    const midRightInk = regionMean(0.58, 0.98, 0.45, 0.66);

    let bestChar = '';
    let bestScore = -999;

    for (const tmpl of templates) {
      if (!allowedChars.has(tmpl.char)) continue;
      let dot = 0;
      for (let k = 0; k < candVec.length; k++) {
        dot += candVec[k] * tmpl.vec[k];
      }
      let score = dot;
      score -= 0.24 * Math.abs(Math.log(Math.max(0.15, candAspect) / Math.max(0.15, tmpl.aspect)));
      score += candHoles === tmpl.holes ? 0.09 : -0.06;

      // Structural disambiguation bonuses/penalties
      if (tmpl.char === 'B' && centerInk < 0.16) score -= 0.18;
      if (tmpl.char === 'D' && centerInk > 0.32) score -= 0.18;
      if (tmpl.char === 'E' && botRightInk < 0.18) score -= 0.20;
      if (tmpl.char === 'F' && botRightInk > 0.32) score -= 0.20;
      if (tmpl.char === 'C' && midRightInk > 0.34) score -= 0.18;
      if (tmpl.char === 'G' && midRightInk < 0.16) score -= 0.16;
      if (tmpl.char === '9' && lowerLeftInk > 0.30) score -= 0.15;
      if (tmpl.char === '6' && upperRightInk > 0.30) score -= 0.15;
      if (tmpl.char === '5' && (upperRightInk > 0.32 || lowerLeftInk > 0.32)) score -= 0.15;
      if (tmpl.char === '0' && centerInk > 0.32) score -= 0.18;
      if (tmpl.char === '8' && centerInk < 0.20) score -= 0.16;
      if (tmpl.char === '=' && (centerInk > 0.22 || ch > lineH * 0.58)) score -= 0.24;

      if (score > bestScore) {
        bestScore = score;
        bestChar = tmpl.char;
      }
    }

    return { char: bestChar, score: bestScore };
  };

  // Valley-split abnormally wide merged blobs (e.g. "(e=" or "9.5" if touching)
  const splitAllowedSet = new Set(['0','1','2','3','4','5','6','7','8','9','e','m','(',')','=']);
  const crops: LabelGlyphCrop[] = [];
  for (const [sx0, sx1] of recoveredSegs) {
    const initial = buildCrop(sx0, sx1);
    if (!initial) continue;
    const cw = initial.x1 - initial.x0 + 1;
    if (cw >= Math.max(8, Math.round(lineH * 0.78))) {
      const wholeMatch = classifyCrop(initial, splitAllowedSet);
      if (wholeMatch.char !== 'm' || wholeMatch.score < 0.75) {
        let bestSplitX = -1;
        let bestSplitVal = Infinity;
        for (let vx = initial.x0 + 2; vx <= initial.x1 - 2; vx++) {
          let colSum = 0;
          let colMax = 0;
          for (let y = initial.y0; y <= initial.y1; y++) {
            const d = darkAt(vx, y);
            colSum += d;
            if (d > colMax) colMax = d;
          }
          if (colMax <= peakD * 0.62 && colSum < bestSplitVal) {
            bestSplitVal = colSum;
            bestSplitX = vx;
          }
        }
        if (bestSplitX !== -1) {
          const leftC = buildCrop(initial.x0, bestSplitX - 1);
          const rightC = buildCrop(bestSplitX + 1, initial.x1);
          if (leftC && rightC) {
            crops.push(leftC, rightC);
            continue;
          }
        }
      }
    }
    crops.push(initial);
  }

  if (crops.length < 3) return null;

  // 1. First tall glyph is the detail zone letter (A..L)
  const letterSet = new Set<string>(EXTENDED_DETAIL_LETTERS);
  const firstGlyph = crops[0];
  if (firstGlyph.y1 - firstGlyph.y0 + 1 < Math.max(4, lineH * 0.45)) return null;
  const letterMatch = classifyCrop(firstGlyph, letterSet);
  if (!letterMatch.char || letterMatch.score < 0.35) return null;
  const zoneLetter = letterMatch.char.toUpperCase() as DetailLetter;

  // 2. Parse remaining glyphs "(e= <num> mm)" into value tokens
  const tailCrops = crops.slice(1);
  const tailChars = tailCrops.map((c, idx) => {
    const isSmallDot =
      c.x1 - c.x0 + 1 <= Math.max(3, Math.round(lineH * 0.36)) &&
      c.y1 - c.y0 + 1 <= Math.max(4, Math.round(lineH * 0.42)) &&
      c.y0 >= bandY0 + lineH * 0.48;
    if (isSmallDot) return { char: '.', score: 0.95 };
    const allowed = new Set(['0','1','2','3','4','5','6','7','8','9','.','-','e','m','(',')','=']);
    // Avoid confusing rightmost ')' with '(' or '1'
    if (idx === tailCrops.length - 1) allowed.delete('(');
    else allowed.delete(')');
    return classifyCrop(c, allowed);
  });

  // Strip leading "(", "e", "=" and trailing "m", ")" tokens
  let startIdx = 0;
  const eqIdx = tailChars.findIndex((t, idx) => idx < 5 && t.char === '=');
  if (eqIdx !== -1) {
    startIdx = eqIdx + 1;
  } else {
    while (
      startIdx < tailChars.length &&
      (tailChars[startIdx].char === '(' ||
        tailChars[startIdx].char === 'e' ||
        tailChars[startIdx].char === '=')
    ) {
      startIdx++;
    }
    // If "(" was found at index 0 and there is a clear space gap after the "(e=" prefix word, jump to the number word
    if (startIdx <= 2 && tailChars[0]?.char === '(' && tailCrops.length >= 4) {
      const wordGap = Math.max(2, Math.round(lineH * 0.20));
      for (let i = 1; i <= Math.min(3, tailCrops.length - 2); i++) {
        if (tailCrops[i + 1].x0 - tailCrops[i].x1 - 1 >= wordGap) {
          startIdx = Math.max(startIdx, i + 1);
          break;
        }
      }
    }
  }

  let endIdx = tailChars.length - 1;
  while (
    endIdx >= startIdx &&
    (tailChars[endIdx].char === ')' || tailChars[endIdx].char === 'm')
  ) {
    endIdx--;
  }
  // If a clear word gap separates the numeric value from a trailing x-height "mm" unit, stop before that gap
  const unitWordGap = Math.max(3, Math.round(lineH * 0.26));
  for (let i = startIdx; i < endIdx; i++) {
    const gap = tailCrops[i + 1].x0 - tailCrops[i].x1 - 1;
    if (gap >= unitWordGap) {
      const nextCrop = tailCrops[i + 1];
      const nextH = nextCrop.y1 - nextCrop.y0 + 1;
      const nextChar = tailChars[i + 1]?.char;
      if (
        nextChar === 'm' ||
        nextChar === ')' ||
        (nextH <= lineH * 0.60 && nextCrop.y0 >= bandY0 + Math.round(lineH * 0.25))
      ) {
        endIdx = i;
        break;
      }
    }
  }

  if (endIdx < startIdx) return null;

  // Re-classify numeric slice strictly against numeric characters + '.' + ','
  const numSet = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', ',']);
  let rawThickness = '';
  for (let i = startIdx; i <= endIdx; i++) {
    const tc = tailChars[i];
    if (
      tc.char === '(' ||
      tc.char === ')' ||
      tc.char === '=' ||
      tc.char === 'e' ||
      tc.char === 'm'
    ) {
      if (tc.score >= 0.72) continue;
    }
    const res = classifyCrop(tailCrops[i], numSet);
    if (!res.char || res.score < 0.30) continue;
    rawThickness += res.char === ',' ? '.' : res.char;
  }

  // Clean stray leading/trailing dots
  const cleaned = rawThickness.replace(/^\.+|\.+$/g, '').replace(/\.{2,}/g, '.');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const numVal = parseFloat(cleaned);
  if (isNaN(numVal) || numVal < 1 || numVal > 300) return null;

  return { letter: zoneLetter, espesor: cleaned };
};

const detectIsolatedStampBoxesOnCanvas = (
  pixels: Uint8ClampedArray,
  fullW: number,
  fullH: number,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): DetectedStampBoxItem[] => {
  const cropW = rightPx - leftPx;
  const cropH = bottomPx - topPx;
  if (cropW < 120 || cropH < 80) return [];

  const isBorderDark = (x: number, y: number, thr = 228) => {
    if (x < leftPx || x >= rightPx || y < topPx || y >= bottomPx) return false;
    const i = (y * fullW + x) * 4;
    return pixels[i] < thr && pixels[i + 1] < thr && pixels[i + 2] < thr;
  };
  const isNonWhite = (x: number, y: number, thr = 234) => {
    if (x < leftPx || x >= rightPx || y < topPx || y >= bottomPx) return false;
    const i = (y * fullW + x) * 4;
    return pixels[i] < thr || pixels[i + 1] < thr || pixels[i + 2] < thr;
  };

  const minW = Math.max(22, Math.round(cropW * 0.045));
  const maxW = Math.round(cropW * 0.25);
  const found: DetectedStampBoxItem[] = [];

  const scanYStart = topPx + Math.round(cropH * 0.08);
  const scanYEnd = bottomPx - 8;

  for (let y = scanYStart; y < scanYEnd; y++) {
    let x = leftPx + 2;
    while (x < rightPx - minW) {
      if (!(isBorderDark(x, y) || isBorderDark(x, y + 1))) {
        x++;
        continue;
      }
      const segL = x;
      let gap = 0;
      while (x < rightPx - 2) {
        if (isBorderDark(x, y) || isBorderDark(x, y + 1)) {
          gap = 0;
          x++;
        } else if (gap < 1) {
          gap++;
          x++;
        } else {
          break;
        }
      }
      const segR = x - 1 - gap;
      const segW = segR - segL;
      if (segW < minW || segW > maxW) continue;

      if (found.some((f) => Math.abs(f.rect[0] - segL) <= 6 && Math.abs(f.rect[1] - y) <= 6)) {
        x = segR + 4;
        continue;
      }

      const minH = Math.max(10, Math.round(segW * 0.25));
      const maxH = Math.round(segW * 0.85);

      for (let by = y + minH; by <= Math.min(bottomPx - 2, y + maxH); by++) {
        let botHits = 0;
        for (let sx = segL; sx <= segR; sx++) {
          if (isBorderDark(sx, by) || isBorderDark(sx, by - 1)) botHits++;
        }
        if (botHits / (segW + 1) < 0.74) continue;

        const span = by - y + 1;
        let lHits = 0;
        let rHits = 0;
        for (let sy = y; sy <= by; sy++) {
          if (
            isBorderDark(segL, sy) ||
            isBorderDark(segL + 1, sy) ||
            isBorderDark(segL - 1, sy) ||
            isBorderDark(segL + 2, sy) ||
            isBorderDark(segL - 2, sy)
          ) {
            lHits++;
          }
          if (
            isBorderDark(segR, sy) ||
            isBorderDark(segR - 1, sy) ||
            isBorderDark(segR + 1, sy) ||
            isBorderDark(segR - 2, sy) ||
            isBorderDark(segR + 2, sy)
          ) {
            rHits++;
          }
        }
        if (lHits / span < 0.72 || rHits / span < 0.72) continue;

        // Verify pure empty white interior
        let intNonWhite = 0;
        let intTot = 0;
        for (let iy = y + 3; iy <= by - 3; iy++) {
          for (let ix = segL + 3; ix <= segR - 3; ix++) {
            intTot++;
            if (isNonWhite(ix, iy, 224)) intNonWhite++;
          }
        }
        if (intTot === 0 || intNonWhite / intTot > 0.03) continue;

        // Verify clean white moat outside left, right, and bottom of the box
        const moatPad = Math.max(4, Math.round(segW * 0.09));
        let moatHits = 0;
        for (let my = y - 1; my <= by + moatPad; my++) {
          for (let mx = segL - moatPad; mx <= segL - 3; mx++) {
            if (isNonWhite(mx, my)) moatHits++;
          }
          for (let mx = segR + 3; mx <= segR + moatPad; mx++) {
            if (isNonWhite(mx, my)) moatHits++;
          }
        }
        for (let my = by + 3; my <= by + moatPad; my++) {
          for (let mx = segL - 2; mx <= segR + 2; mx++) {
            if (isNonWhite(mx, my)) moatHits++;
          }
        }
        if (moatHits > 4) continue;

        // Locate the compact label text cluster directly above the box
        const lblSearchTop = Math.max(topPx, y - Math.round(span * 1.35));
        const lblSearchBot = Math.max(topPx, y - 2);
        const lblSearchL = Math.max(leftPx, segL - Math.round(segW * 0.45));
        const lblSearchR = Math.min(rightPx - 1, segR + Math.round(segW * 0.85));

        const colHasInk: boolean[] = [];
        for (let lx = lblSearchL; lx <= lblSearchR; lx++) {
          let hit = false;
          for (let ly = lblSearchTop; ly <= lblSearchBot; ly++) {
            if (isNonWhite(lx, ly, 228)) {
              hit = true;
              break;
            }
          }
          colHasInk.push(hit);
        }

        const maxColGap = Math.max(12, Math.round(segW * 0.35));
        const xClusters: Array<[number, number]> = [];
        let cStart = -1;
        let lastInkX = -1;
        for (let i = 0; i < colHasInk.length; i++) {
          const absX = lblSearchL + i;
          if (colHasInk[i]) {
            if (cStart === -1) cStart = absX;
            lastInkX = absX;
          } else if (cStart !== -1 && absX - lastInkX > maxColGap) {
            xClusters.push([cStart, lastInkX]);
            cStart = -1;
          }
        }
        if (cStart !== -1) xClusters.push([cStart, lastInkX]);
        if (xClusters.length === 0) continue;

        const boxCenterX = (segL + segR) / 2;
        const sortedClusters = [...xClusters].sort(
          (a, b) =>
            Math.abs((a[0] + a[1]) / 2 - boxCenterX) - Math.abs((b[0] + b[1]) / 2 - boxCenterX)
        );
        const primaryCluster = sortedClusters[0];
        let mergedStart = primaryCluster[0];
        let mergedEnd = primaryCluster[1];
        const maxBridge = Math.round(segW * 0.45);
        for (const cl of xClusters) {
          if (cl[1] <= mergedEnd && cl[0] >= mergedStart) continue;
          if (
            cl[0] >= segL - Math.round(segW * 0.35) &&
            cl[1] <= segR + Math.round(segW * 0.70) &&
            ((cl[0] >= mergedEnd && cl[0] - mergedEnd <= maxBridge) ||
              (cl[1] <= mergedStart && mergedStart - cl[1] <= maxBridge))
          ) {
            mergedStart = Math.min(mergedStart, cl[0]);
            mergedEnd = Math.max(mergedEnd, cl[1]);
          }
        }

        let lMinX = rightPx;
        let lMaxX = -1;
        let lMinY = bottomPx;
        let lMaxY = -1;
        let lInk = 0;
        for (let ly = lblSearchTop; ly <= lblSearchBot; ly++) {
          for (let lx = mergedStart; lx <= mergedEnd; lx++) {
            if (isNonWhite(lx, ly, 228)) {
              lInk++;
              if (lx < lMinX) lMinX = lx;
              if (lx > lMaxX) lMaxX = lx;
              if (ly < lMinY) lMinY = ly;
              if (ly > lMaxY) lMaxY = ly;
            }
          }
        }
        const lH = lMaxY - lMinY;
        const lW = lMaxX - lMinX;
        if (lInk < 8 || lH < 4 || lH > Math.round(span * 0.90) || lW < 6) continue;

        let topClear = 0;
        for (let cy = Math.max(topPx, lMinY - 5); cy <= lMinY - 2; cy++) {
          for (let cx = lMinX; cx <= lMaxX; cx++) {
            if (isNonWhite(cx, cy)) topClear++;
          }
        }
        if (topClear > 4) continue;

        found.push({
          rect: [segL, y, segR, by],
          label: [lMinX, lMinY, lMaxX, lMaxY],
        });
        x = segR + 4;
        break;
      }
    }
  }

  if (found.length === 0 || found.length > 12) return [];
  return found;
};

/**
 * Detects isolated empty stamp rectangles with a compact text label directly above them
 * (e.g. "A (e= 9.5 mm)" + "[   ]" baked inside embedded CAD bitmaps), extracts detail letters & thicknesses
 * before erasing, and wipes them cleanly so only the system-generated inspection boxes remain.
 */
const eraseIsolatedStampBoxesAndExtractDetailsOnCanvas = (
  ctx: CanvasRenderingContext2D,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): { erasedCount: number; detailThicknesses: Record<string, string>; detailLetters: DetailLetter[] } => {
  const fullW = ctx.canvas.width;
  const fullH = ctx.canvas.height;
  const pixels = ctx.getImageData(0, 0, fullW, fullH).data;
  const found = detectIsolatedStampBoxesOnCanvas(
    pixels,
    fullW,
    fullH,
    leftPx,
    topPx,
    rightPx,
    bottomPx
  );
  if (found.length === 0) {
    return { erasedCount: 0, detailThicknesses: {}, detailLetters: [] };
  }

  const detailThicknesses: Record<string, string> = {};
  const letterSet = new Set<DetailLetter>();

  for (const item of found) {
    try {
      const parsed = readBitmapStampDetailLabel(
        pixels,
        fullW,
        fullH,
        leftPx,
        topPx,
        rightPx,
        bottomPx,
        item.label
      );
      if (parsed) {
        letterSet.add(parsed.letter);
        if (parsed.espesor && !detailThicknesses[parsed.letter]) {
          detailThicknesses[parsed.letter] = parsed.espesor;
        }
      }
    } catch {
      // Non-fatal: still erase stamp boxes cleanly
    }
  }

  ctx.fillStyle = '#ffffff';
  for (const item of found) {
    const [rl, rt, rr, rb] = item.rect;
    const [ll, lt, lr, lb] = item.label;
    const rx0 = Math.max(leftPx, rl - 5);
    const ry0 = Math.max(topPx, rt - 5);
    const rx1 = Math.min(rightPx, rr + 6);
    const ry1 = Math.min(bottomPx, rb + 6);
    ctx.fillRect(rx0, ry0, Math.max(1, rx1 - rx0), Math.max(1, ry1 - ry0));

    const lx0 = Math.max(leftPx, ll - 5);
    const ly0 = Math.max(topPx, lt - 4);
    const lx1 = Math.min(rightPx, lr + 6);
    const ly1 = Math.min(bottomPx, lb + 4);
    ctx.fillRect(lx0, ly0, Math.max(1, lx1 - lx0), Math.max(1, ly1 - ly0));
  }

  const orderedLetters = EXTENDED_DETAIL_LETTERS.filter((l) => letterSet.has(l));
  return {
    erasedCount: found.length,
    detailThicknesses,
    detailLetters: orderedLetters,
  };
};

/**
 * Strips thin outer page frame borders baked inside a cropped croquis image (left, right, or bottom edge).
 */
const eraseOuterPageFrameLinesOnCanvas = (
  ctx: CanvasRenderingContext2D,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): boolean => {
  const cropW = rightPx - leftPx;
  const cropH = bottomPx - topPx;
  if (cropW < 150 || cropH < 120) return false;

  const fullW = ctx.canvas.width;
  const pixels = ctx.getImageData(0, 0, fullW, ctx.canvas.height).data;
  const isDark = (x: number, y: number, thr = 195) => {
    const i = (y * fullW + x) * 4;
    return pixels[i] < thr && pixels[i + 1] < thr && pixels[i + 2] < thr;
  };

  let changed = false;
  ctx.fillStyle = '#ffffff';

  // Left outer vertical page border within first 6.5% of width
  const leftMarginEnd = leftPx + Math.round(cropW * 0.065);
  for (let x = leftPx; x <= leftMarginEnd; x++) {
    let dark = 0;
    let total = 0;
    for (let y = topPx + 6; y < bottomPx - 6; y += 2) {
      total++;
      if (isDark(x, y)) dark++;
    }
    if (total > 20 && dark / total >= 0.78) {
      ctx.fillRect(Math.max(leftPx, x - 3), topPx, 7, cropH);
      changed = true;
    }
  }

  // Right outer vertical page border within last 6.5% of width
  const rightMarginStart = rightPx - Math.round(cropW * 0.065);
  for (let x = rightMarginStart; x < rightPx; x++) {
    let dark = 0;
    let total = 0;
    for (let y = topPx + 6; y < bottomPx - 6; y += 2) {
      total++;
      if (isDark(x, y)) dark++;
    }
    if (total > 20 && dark / total >= 0.78) {
      ctx.fillRect(Math.max(leftPx, x - 3), topPx, 7, cropH);
      changed = true;
    }
  }

  // Bottom outer horizontal page border within last 5.5% of height
  const botMarginStart = bottomPx - Math.round(cropH * 0.055);
  for (let y = botMarginStart; y < bottomPx; y++) {
    let dark = 0;
    let total = 0;
    for (let x = leftPx + 10; x < rightPx - 10; x += 2) {
      total++;
      if (isDark(x, y)) dark++;
    }
    if (total > 20 && dark / total >= 0.74) {
      ctx.fillRect(leftPx, Math.max(topPx, y - 3), cropW, bottomPx - Math.max(topPx, y - 3));
      changed = true;
      break;
    }
  }

  return changed;
};

/**
 * Detects and erases a detached lower row of 2..8 compact labeled detail sub-diagrams
 * (e.g. separate "A", "C", "B" joint detail sketches placed below the main beam croquis
 * separated by a clean horizontal white moat) while preserving single splice details or
 * full multi-zone truss views.
 */
const eraseLowerDetailSubdiagramRowOnCanvas = (
  ctx: CanvasRenderingContext2D,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): boolean => {
  const cropW = rightPx - leftPx;
  const cropH = bottomPx - topPx;
  if (cropW < 180 || cropH < 140) return false;

  const fullW = ctx.canvas.width;
  const fullH = ctx.canvas.height;
  const pixels = ctx.getImageData(0, 0, fullW, fullH).data;

  const isInk = (x: number, y: number, thr = 225) => {
    if (x < leftPx || x >= rightPx || y < topPx || y >= bottomPx) return false;
    const i = (y * fullW + x) * 4;
    return pixels[i] < thr && pixels[i + 1] < thr && pixels[i + 2] < thr;
  };

  interface InkBand {
    top: number;
    bottom: number;
    minX: number;
    maxX: number;
  }

  const bands: InkBand[] = [];
  let inBand = false;
  let bandStart = 0;
  let bandMinX = rightPx;
  let bandMaxX = leftPx;
  let lastInkY = -1;
  const vMergeGap = Math.max(8, Math.round(cropH * 0.012));

  for (let y = topPx; y < bottomPx; y++) {
    let rowHits = 0;
    let rowMinX = rightPx;
    let rowMaxX = -1;
    for (let x = leftPx; x < rightPx; x++) {
      if (isInk(x, y, 225)) {
        rowHits++;
        if (x < rowMinX) rowMinX = x;
        if (x > rowMaxX) rowMaxX = x;
      }
    }

    if (rowHits >= 2) {
      if (!inBand) {
        inBand = true;
        bandStart = y;
        bandMinX = rowMinX;
        bandMaxX = rowMaxX;
      } else {
        if (rowMinX < bandMinX) bandMinX = rowMinX;
        if (rowMaxX > bandMaxX) bandMaxX = rowMaxX;
      }
      lastInkY = y;
    } else if (inBand && y - lastInkY > vMergeGap) {
      if (lastInkY - bandStart + 1 >= 12) {
        bands.push({ top: bandStart, bottom: lastInkY, minX: bandMinX, maxX: bandMaxX });
      }
      inBand = false;
    }
  }
  if (inBand && lastInkY - bandStart + 1 >= 12) {
    bands.push({ top: bandStart, bottom: lastInkY, minX: bandMinX, maxX: bandMaxX });
  }

  if (bands.length < 2) return false;

  const lastBand = bands[bands.length - 1];
  const prevBand = bands[bands.length - 2];
  const verticalGap = lastBand.top - prevBand.bottom;
  if (verticalGap < Math.max(14, Math.round(cropH * 0.02))) return false;

  const lastBandH = lastBand.bottom - lastBand.top + 1;
  if (lastBandH < 48 || lastBandH > Math.min(260, Math.round(cropH * 0.42))) {
    return false;
  }

  const upperMaxW = Math.max(...bands.slice(0, -1).map((b) => b.maxX - b.minX + 1));

  // Segment the lower band into horizontal X-clusters
  const xClusters: Array<{ minX: number; maxX: number; minY: number; maxY: number }> = [];
  const xMergeGap = Math.max(10, Math.round(cropW * 0.015));
  let inCluster = false;
  let cStart = 0;
  let lastInkX = -1;
  let cMinY = lastBand.bottom;
  let cMaxY = lastBand.top;

  for (let x = leftPx; x < rightPx; x++) {
    let colMinY = lastBand.bottom + 1;
    let colMaxY = -1;
    for (let y = lastBand.top; y <= lastBand.bottom; y++) {
      if (isInk(x, y, 225)) {
        if (y < colMinY) colMinY = y;
        if (y > colMaxY) colMaxY = y;
      }
    }

    if (colMaxY !== -1) {
      if (!inCluster) {
        inCluster = true;
        cStart = x;
        cMinY = colMinY;
        cMaxY = colMaxY;
      } else {
        if (colMinY < cMinY) cMinY = colMinY;
        if (colMaxY > cMaxY) cMaxY = colMaxY;
      }
      lastInkX = x;
    } else if (inCluster && x - lastInkX > xMergeGap) {
      if (lastInkX - cStart + 1 >= 18) {
        xClusters.push({ minX: cStart, maxX: lastInkX, minY: cMinY, maxY: cMaxY });
      }
      inCluster = false;
    }
  }
  if (inCluster && lastInkX - cStart + 1 >= 18) {
    xClusters.push({ minX: cStart, maxX: lastInkX, minY: cMinY, maxY: cMaxY });
  }

  // Must be 2..8 clearly separated compact detail sub-diagrams (single splice detail has 1 cluster)
  if (xClusters.length < 2 || xClusters.length > 8) return false;

  const maxAllowedClusterW = Math.max(190, Math.round(cropW * 0.25));
  const maxAllowedClusterH = Math.max(210, Math.round(cropH * 0.36));
  const minBetweenGap = Math.max(16, Math.round(cropW * 0.02));

  let maxClusterW = 0;
  for (let i = 0; i < xClusters.length; i++) {
    const cl = xClusters[i];
    const cw = cl.maxX - cl.minX + 1;
    const ch = cl.maxY - cl.minY + 1;
    if (cw < 24 || cw > maxAllowedClusterW || ch < 36 || ch > maxAllowedClusterH) {
      return false;
    }
    if (cw > maxClusterW) maxClusterW = cw;
    if (i > 0 && cl.minX - xClusters[i - 1].maxX < minBetweenGap) {
      return false;
    }
  }

  // Main upper croquis must span significantly wider than any individual detail sketch
  if (upperMaxW < maxClusterW * 1.9) return false;

  ctx.fillStyle = '#ffffff';
  const ex0 = Math.max(leftPx, lastBand.minX - 6);
  const ey0 = Math.max(topPx, lastBand.top - 6);
  const ex1 = Math.min(rightPx, lastBand.maxX + 7);
  const ey1 = Math.min(bottomPx, lastBand.bottom + 7);
  if (ex1 > ex0 && ey1 > ey0) {
    ctx.fillRect(ex0, ey0, ex1 - ex0, ey1 - ey0);
    return true;
  }

  return false;
};

export interface CleanedCroquisCanvasResult {
  changed: boolean;
  detailThicknesses: Record<string, string>;
  detailLetters: DetailLetter[];
}

export const cleanCroquisImageCanvasWithDetails = (
  ctx: CanvasRenderingContext2D,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): CleanedCroquisCanvasResult => {
  const evalErased = eraseTopRightEvaluacionBoxOnCanvas(ctx, leftPx, topPx, rightPx, bottomPx);
  const frameErased = eraseOuterPageFrameLinesOnCanvas(ctx, leftPx, topPx, rightPx, bottomPx);
  const stampOutcome = eraseIsolatedStampBoxesAndExtractDetailsOnCanvas(
    ctx,
    leftPx,
    topPx,
    rightPx,
    bottomPx
  );
  const detailRowErased = eraseLowerDetailSubdiagramRowOnCanvas(
    ctx,
    leftPx,
    topPx,
    rightPx,
    bottomPx
  );
  return {
    changed: evalErased || frameErased || stampOutcome.erasedCount > 0 || detailRowErased,
    detailThicknesses: stampOutcome.detailThicknesses,
    detailLetters: stampOutcome.detailLetters,
  };
};

export const cleanCroquisImageCanvas = (
  ctx: CanvasRenderingContext2D,
  leftPx: number,
  topPx: number,
  rightPx: number,
  bottomPx: number
): boolean => cleanCroquisImageCanvasWithDetails(ctx, leftPx, topPx, rightPx, bottomPx).changed;

export const cleanCroquisDataUrl = async (dataUrl: string): Promise<string | null> => {
  if (!dataUrl || typeof document === 'undefined') return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode error'));
      el.src = dataUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w < 120 || h < 100) return null;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);

    const changed = cleanCroquisImageCanvas(ctx, 0, 0, w, h);
    if (!changed) return null;

    // Trim outer white padding created after removing border frames/boxes
    const imgData = ctx.getImageData(0, 0, w, h).data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x * 4;
        if (imgData[idx] < 245 || imgData[idx + 1] < 245 || imgData[idx + 2] < 245) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX > minX && maxY > minY) {
      const pad = 10;
      const cx = Math.max(0, minX - pad);
      const cy = Math.max(0, minY - pad);
      const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
      const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
      const trimmed = document.createElement('canvas');
      trimmed.width = cw;
      trimmed.height = ch;
      const tCtx = trimmed.getContext('2d');
      if (tCtx) {
        tCtx.fillStyle = '#ffffff';
        tCtx.fillRect(0, 0, cw, ch);
        tCtx.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
        return canvasToCompactDataUrl(trimmed);
      }
    }

    return canvasToCompactDataUrl(canvas);
  } catch {
    return null;
  }
};

const extractPage2CroquisImage = async (
  page: pdfjsLib.PDFPageProxy,
  page2Rows: PdfTextRow[],
  _hasMultiZoneOrEF: boolean
): Promise<string | null> => {
  const baseViewport = page.getViewport({ scale: 1 });
  const targetWidth = 1050;
  const scale = Math.min(2.0, Math.max(1.3, targetWidth / baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  const fullW = canvas.width;
  const fullH = canvas.height;
  const fullPixels = ctx.getImageData(0, 0, fullW, fullH).data;
  const isDarkAt = (px: number, py: number, threshold = 185) => {
    const idx = (py * fullW + px) * 4;
    return (
      fullPixels[idx] < threshold &&
      fullPixels[idx + 1] < threshold &&
      fullPixels[idx + 2] < threshold
    );
  };

  // 1. Detect outer left & right vertical page border lines (scan inward across 0..24% and 100%..76%)
  const sampleYStart = Math.round(fullH * 0.24);
  const sampleYEnd = Math.round(fullH * 0.78);
  const sampleSpan = Math.max(1, sampleYEnd - sampleYStart);

  let leftPx = Math.round(36 * scale);
  for (let x = 0; x <= Math.round(fullW * 0.24); x++) {
    let darkCount = 0;
    for (let y = sampleYStart; y < sampleYEnd; y += 2) {
      if (isDarkAt(x, y, 175)) darkCount++;
    }
    if (darkCount >= (sampleSpan / 2) * 0.72) {
      leftPx = Math.max(leftPx, x + 6);
    }
  }

  let rightPx = Math.round((baseViewport.width - 36) * scale);
  for (let x = fullW - 1; x >= Math.round(fullW * 0.76); x--) {
    let darkCount = 0;
    for (let y = sampleYStart; y < sampleYEnd; y += 2) {
      if (isDarkAt(x, y, 175)) darkCount++;
    }
    if (darkCount >= (sampleSpan / 2) * 0.72) {
      rightPx = Math.min(rightPx, x - 6);
    }
  }

  // 2. Determine top boundary right below Descripción:
  const descRow = page2Rows.find((r) => normalizeHeaderKey(r.text).startsWith('descripcion:'));
  let topPdfY = descRow ? descRow.y - 14 : baseViewport.height * 0.72;

  const zonaTopRow = page2Rows.find(
    (r) => normalizeHeaderKey(r.text).includes('zona 1') && r.y < (descRow?.y ?? 650)
  );
  if (zonaTopRow && topPdfY < zonaTopRow.y + 14) {
    topPdfY = zonaTopRow.y + 14;
  }

  const topPx = Math.max(0, Math.round((baseViewport.height - topPdfY) * scale));

  // 3. Detect & erase the top-right Palpador normal / Evaluación box if any part sits below topPx
  const palpadorAreaLeft = leftPx + Math.round((rightPx - leftPx) * 0.54);
  const palpadorSearchTop = Math.max(0, topPx - Math.round(25 * scale));
  const palpadorSearchBottom = Math.min(fullH - 1, Math.round(fullH * 0.36));
  const palpadorMinLineWidth = Math.round((rightPx - palpadorAreaLeft) * 0.42);

  let palpadorBoxBottomPx = -1;
  let palpadorBoxLeftPx = palpadorAreaLeft - 4;
  for (let y = palpadorSearchBottom; y >= palpadorSearchTop; y--) {
    let darkRun = 0;
    let maxRun = 0;
    let runStart = -1;
    let bestStart = -1;
    let bestEnd = -1;
    for (let x = palpadorAreaLeft; x <= rightPx; x++) {
      if (isDarkAt(x, y, 200)) {
        if (darkRun === 0) runStart = x;
        darkRun++;
        if (darkRun > maxRun) {
          maxRun = darkRun;
          bestStart = runStart;
          bestEnd = x;
        }
      } else {
        darkRun = 0;
      }
    }
    if (maxRun >= palpadorMinLineWidth && bestStart !== -1) {
      // Confirm clean white gap right below this horizontal box border (inside its own [bestStart..bestEnd] span)
      let gapDark = 0;
      const gapCheckEnd = Math.min(fullH - 1, y + 10);
      for (let gy = y + 3; gy <= gapCheckEnd; gy++) {
        for (let x = bestStart + 6; x <= bestEnd - 6; x += 3) {
          if (isDarkAt(x, gy, 210)) gapDark++;
        }
      }
      if (gapDark <= 4) {
        palpadorBoxBottomPx = y + 5;
        palpadorBoxLeftPx = Math.max(leftPx, bestStart - 5);
        break;
      }
    }
  }

  if (palpadorBoxBottomPx > topPx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(
      palpadorBoxLeftPx,
      topPx,
      rightPx - palpadorBoxLeftPx + 6,
      palpadorBoxBottomPx - topPx + 2
    );
  } else {
    // Also check by text coordinates in case "Aceptable" / "Evaluación" text appears below topPdfY
    const palpadorTextRows = page2Rows.filter((r) => {
      const n = normalizeHeaderKey(r.text);
      return (
        (n.includes('palpador') || n.includes('evaluacion') || n.includes('aceptable')) &&
        r.y > baseViewport.height * 0.55 &&
        r.items.some((it) => it.x > baseViewport.width * 0.52)
      );
    });
    if (palpadorTextRows.length > 0) {
      const minPalpY = Math.min(...palpadorTextRows.map((r) => r.y)) - 22;
      const fallbackPalpBottomPx = Math.round((baseViewport.height - minPalpY) * scale);
      if (fallbackPalpBottomPx > topPx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(
          palpadorAreaLeft - 4,
          topPx,
          rightPx - palpadorAreaLeft + 8,
          fallbackPalpBottomPx - topPx
        );
      }
    }
  }

  // 4. Determine bottom boundary cleanly above the Espesor Ala footer box (without slicing drawings)
  const footerTopRow = page2Rows
    .filter((r) => {
      const n = normalizeHeaderKey(r.text);
      return (
        (n.includes('espesor ala') ||
          n.includes('espesor placa') ||
          n.includes('sumatoria longitud')) &&
        r.y < baseViewport.height * 0.25
      );
    })
    .sort((a, b) => b.y - a.y)[0];

  let bottomPdfY = footerTopRow ? footerTopRow.y + 22 : baseViewport.height * 0.13;
  let bottomPx = Math.min(fullH, Math.round((baseViewport.height - bottomPdfY) * scale));

  // Detect the exact horizontal top border of the footer box to crop cleanly above it
  const footerSearchStart = Math.max(topPx + 40, bottomPx - Math.round(30 * scale));
  const footerSearchEnd = Math.min(fullH - 1, bottomPx + Math.round(16 * scale));
  for (let y = footerSearchStart; y <= footerSearchEnd; y++) {
    let darkCount = 0;
    for (let x = leftPx; x <= rightPx; x += 2) {
      if (isDarkAt(x, y, 185)) darkCount++;
    }
    if (darkCount >= ((rightPx - leftPx) / 2) * 0.55) {
      bottomPx = y - 5;
      break;
    }
  }

  // 5. Remove PDF-embedded A..L (e=...) labels, stamp boxes, and any remaining top-right Evaluación box
  // across ALL pieces so only the system-generated inspection boxes appear underneath the croquis.
  let erasedDetailStampBoxes = false;
  {
    const livePixels = ctx.getImageData(0, 0, fullW, fullH).data;
    const pxDark = (px: number, py: number, threshold = 225) => {
      if (px < 0 || px >= fullW || py < 0 || py >= fullH) return false;
      const idx = (py * fullW + px) * 4;
      return (
        livePixels[idx] < threshold &&
        livePixels[idx + 1] < threshold &&
        livePixels[idx + 2] < threshold
      );
    };

    const detailClusters: PdfTextCell[][] = [];
    for (const row of page2Rows) {
      if (row.y > topPdfY + 4 || row.y < bottomPdfY - 12) continue;
      if (!/[A-L]\s*\(\s*e\s*=/i.test(row.text)) continue;

      const sorted = [...row.items].sort((a, b) => a.x - b.x);
      let current: PdfTextCell[] = [];
      for (const item of sorted) {
        if (current.length === 0) {
          current.push(item);
        } else {
          const prev = current[current.length - 1];
          const gap = item.x - (prev.x + prev.w);
          if (gap <= 18) {
            current.push(item);
          } else {
            detailClusters.push(current);
            current = [item];
          }
        }
      }
      if (current.length > 0) detailClusters.push(current);
    }

    for (const cluster of detailClusters) {
      const joined = cluster.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
      if (!/^(?:ZONA\s*)?[A-L]\s*\(\s*e\s*=\s*[\d.,]+/i.test(joined)) continue;

      const clusterLeftX = Math.min(...cluster.map((it) => it.x));
      const clusterRightX = Math.max(...cluster.map((it) => it.x + it.w));
      const clusterMaxH = Math.max(...cluster.map((it) => it.h));
      const clusterY = cluster[0].y;

      const labelLeftPx = Math.max(leftPx, Math.round(clusterLeftX * scale));
      const labelRightPx = Math.min(rightPx, Math.round(clusterRightX * scale));
      const labelTopPx = Math.max(
        topPx,
        Math.round((baseViewport.height - (clusterY + clusterMaxH + 3)) * scale)
      );
      const labelBottomPx = Math.min(
        bottomPx,
        Math.round((baseViewport.height - (clusterY - 4)) * scale)
      );
      const labelCenterPx = Math.round((labelLeftPx + labelRightPx) / 2);

      // Search directly below the label for the stamp rectangle outline
      const searchXStart = Math.max(leftPx, labelCenterPx - Math.round(75 * scale));
      const searchXEnd = Math.min(rightPx - 1, labelCenterPx + Math.round(75 * scale));
      const topSearchStart = Math.max(topPx, labelBottomPx - 2);
      const topSearchEnd = Math.min(bottomPx - 14, labelBottomPx + Math.round(36 * scale));
      const minRectW = Math.round(24 * scale);
      const maxRectW = Math.round(125 * scale);

      let detectedBox: { left: number; top: number; right: number; bottom: number } | null = null;

      for (let y = topSearchStart; y <= topSearchEnd && !detectedBox; y++) {
        let bestLeft = -1;
        let bestRight = -1;
        let curLeft = -1;
        let gap = 0;

        for (let x = searchXStart; x <= searchXEnd; x++) {
          const hit = pxDark(x, y, 225) || pxDark(x, y + 1, 225);
          if (hit) {
            if (curLeft === -1) curLeft = x;
            gap = 0;
            if (x - curLeft > bestRight - bestLeft) {
              bestLeft = curLeft;
              bestRight = x;
            }
          } else if (curLeft !== -1) {
            gap++;
            if (gap > 1) {
              curLeft = -1;
              gap = 0;
            }
          }
        }

        const segW = bestRight - bestLeft;
        if (
          segW < minRectW ||
          segW > maxRectW ||
          bestLeft > labelCenterPx + Math.round(14 * scale) ||
          bestRight < labelCenterPx - Math.round(14 * scale)
        ) {
          continue;
        }

        const botSearchStart = Math.min(bottomPx - 1, y + Math.round(12 * scale));
        const botSearchEnd = Math.min(bottomPx - 1, y + Math.round(75 * scale));

        for (let by = botSearchStart; by <= botSearchEnd; by++) {
          let botDark = 0;
          for (let x = bestLeft; x <= bestRight; x++) {
            if (pxDark(x, by, 225) || pxDark(x, by - 1, 225)) botDark++;
          }
          if (botDark / (segW + 1) < 0.74) continue;

          const rowSpan = Math.max(1, by - y + 1);
          let leftHits = 0;
          let rightHits = 0;
          for (let vy = y; vy <= by; vy++) {
            const hasL =
              pxDark(bestLeft, vy, 225) ||
              pxDark(bestLeft + 1, vy, 225) ||
              pxDark(bestLeft - 1, vy, 225);
            const hasR =
              pxDark(bestRight, vy, 225) ||
              pxDark(bestRight - 1, vy, 225) ||
              pxDark(bestRight + 1, vy, 225);
            if (hasL) leftHits++;
            if (hasR) rightHits++;
          }

          if (leftHits / rowSpan < 0.65 || rightHits / rowSpan < 0.65) continue;

          let interiorDark = 0;
          let interiorTotal = 0;
          for (let iy = y + 4; iy <= by - 4; iy += 2) {
            for (let ix = bestLeft + 4; ix <= bestRight - 4; ix += 2) {
              interiorTotal++;
              if (pxDark(ix, iy, 215)) interiorDark++;
            }
          }
          const interiorFrac = interiorTotal > 0 ? interiorDark / interiorTotal : 0;
          if (interiorFrac < 0.25) {
            detectedBox = { left: bestLeft, top: y, right: bestRight, bottom: by };
            break;
          }
        }
      }

      if (detectedBox) {
        ctx.fillStyle = '#ffffff';
        const lx0 = Math.max(leftPx, labelLeftPx - 5);
        const ly0 = Math.max(topPx, labelTopPx - 4);
        const lx1 = Math.min(rightPx, labelRightPx + 5);
        const ly1 = Math.min(bottomPx, labelBottomPx + 4);
        if (lx1 > lx0 && ly1 > ly0) {
          ctx.fillRect(lx0, ly0, lx1 - lx0, ly1 - ly0);
        }

        const bx0 = Math.max(leftPx, detectedBox.left - 5);
        const by0 = Math.max(topPx, detectedBox.top - 5);
        const bx1 = Math.min(rightPx, detectedBox.right + 5);
        const by1 = Math.min(bottomPx, detectedBox.bottom + 5);
        if (bx1 > bx0 && by1 > by0) {
          ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
        }
        erasedDetailStampBoxes = true;
      }
    }

    // Pixel-level cleaning (embedded raster CAD stamp boxes + any remnant top-right Evaluación box)
    if (cleanCroquisImageCanvas(ctx, leftPx, topPx, rightPx, bottomPx)) {
      erasedDetailStampBoxes = true;
    }
  }

  // Fallback crop above bottom row of A..L boxes if any un-erased multi-box row sits in empty space
  if (!erasedDetailStampBoxes) {
    const bottomDetailRows = page2Rows.filter(
      (r) => /\b[A-L]\s*\(\s*e\s*=/i.test(r.text) && r.y < baseViewport.height * 0.42
    );
    const detailMatchesCount = bottomDetailRows.reduce(
      (acc, r) => acc + (r.text.match(/\b[A-L]\s*\(\s*e\s*=/gi)?.length || 0),
      0
    );
    if (detailMatchesCount >= 2 && bottomDetailRows.length > 0) {
      const maxLabelY = Math.max(...bottomDetailRows.map((r) => r.y));
      const minLabelY = Math.min(...bottomDetailRows.map((r) => r.y));
      const minLabelX = Math.min(
        ...bottomDetailRows.flatMap((r) => r.items.map((it) => it.x))
      );
      if (maxLabelY - minLabelY < 16 && maxLabelY > bottomPdfY + 35) {
        const candidateBottomPx = Math.round((baseViewport.height - (maxLabelY + 14)) * scale);
        const leftRegionEnd = Math.round((minLabelX - 18) * scale);
        let hasDrawingBesideBoxes = false;
        if (leftRegionEnd > leftPx + 60) {
          let darkBeside = 0;
          for (let y = candidateBottomPx + 4; y < bottomPx - 4; y += 3) {
            for (let x = leftPx + 8; x < leftRegionEnd; x += 4) {
              if (isDarkAt(x, y, 210)) darkBeside++;
            }
          }
          hasDrawingBesideBoxes = darkBeside > 35;
        }
        if (!hasDrawingBesideBoxes && candidateBottomPx > topPx + 60) {
          bottomPx = candidateBottomPx;
        }
      }
    }
  }

  if (rightPx <= leftPx + 40 || bottomPx <= topPx + 40) {
    return canvasToCompactDataUrl(canvas);
  }

  // Refresh pixels after Palpador mask & auto-trim outer white padding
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
    const pad = 12;
    const tx = Math.max(leftPx, leftPx + minX - pad);
    const ty = Math.max(topPx, topPx + minY - pad);
    const tr = Math.min(rightPx, leftPx + maxX + 1 + pad);
    const tb = Math.min(bottomPx, topPx + maxY + 1 + pad);
    const tw = Math.max(1, tr - tx);
    const th = Math.max(1, tb - ty);

    const trimmed = document.createElement('canvas');
    trimmed.width = tw;
    trimmed.height = th;
    const tCtx = trimmed.getContext('2d');
    if (tCtx) {
      tCtx.fillStyle = '#ffffff';
      tCtx.fillRect(0, 0, tw, th);
      tCtx.drawImage(canvas, tx, ty, tw, th, 0, 0, tw, th);
      return canvasToCompactDataUrl(trimmed);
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
    return canvasToCompactDataUrl(fallback);
  }

  return canvasToCompactDataUrl(canvas);
};

const inferCroquisPresetFromDesc = (
  descripcion: string,
  empalmeATope: boolean
): ReportData['croquisPiezaTipo'] => {
  const norm = normalizeHeaderKey(descripcion);
  if (empalmeATope || norm.includes('empalme') || norm.includes('tope')) {
    return 'empalme_tope_wah';
  }
  return 'custom';
};

export interface ParsedPdfPlanillaResult {
  fileName: string;
  obra: string;
  caratula: string;
  identificacionPieza: string;
  identificacionExplicit: boolean;
  descripcionPieza: string;
  ensayoNumero: string;
  soldadorCuno: string;
  lote: string;
  batchKey: string;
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
  if (page1Rows.length === 0) return null;

  const page2 = pdf.numPages >= 2 ? await pdf.getPage(2) : null;
  const page2Rows = page2 ? await extractPdfTextRows(page2) : [];

  const page1FullText = page1Rows.map((r) => r.text).join('\n');
  const page2FullText = page2Rows.map((r) => r.text).join('\n');
  const normPage1Full = normalizeHeaderKey(page1FullText);

  const isCinterPlanilla =
    normPage1Full.includes('planilla registro perteneciente') ||
    normPage1Full.includes('ensayo no destructivo') ||
    normPage1Full.includes('rfa 09 52') ||
    (normPage1Full.includes('identificacion pieza') &&
      (normPage1Full.includes('lugar de ensayo') || normPage1Full.includes('tabla registro')));
  if (!isCinterPlanilla) return null;

  const allP1Items = page1Rows.flatMap((r) => r.items);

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
  let cordonesSoldaduraPC = false;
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

  // Obra & Carátula row (+ tight spatial fallback when bold value sits slightly off-baseline)
  for (const row of page1Rows) {
    const norm = normalizeHeaderKey(row.text);
    if (norm.includes('planilla registro') || (norm.includes('caratula') && norm.includes('obra'))) {
      const carM = row.text.match(/car[aá]tula:\s*([A-Z]\d?)(?=\s|$|\bOBRA)/i);
      if (carM && isValidCaratulaId(carM[1])) {
        caratula = carM[1].toUpperCase();
      } else {
        const carLbl = row.items.find((it) => normalizeHeaderKey(it.str).includes('caratula'));
        const obraLbl = row.items.find((it) => /\bobra\b/.test(normalizeHeaderKey(it.str)));
        if (carLbl) {
          const val = allP1Items
            .filter(
              (it) =>
                it !== carLbl &&
                Math.abs(it.y - carLbl.y) <= 10 &&
                it.x > carLbl.x + carLbl.w - 4 &&
                it.x < (obraLbl ? obraLbl.x - 4 : 380)
            )
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .trim();
          const cleaned = val.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
          if (cleaned && isValidCaratulaId(cleaned)) {
            caratula = cleaned;
          }
        }
      }

      const obraM = row.text.match(/\bobra:\s*([A-Z0-9._\-\s]+)$/i);
      if (obraM) {
        obra = obraM[1].trim().toUpperCase();
      } else {
        const obraLbl = row.items.find((it) => /\bobra\b/.test(normalizeHeaderKey(it.str)));
        if (obraLbl) {
          const val = allP1Items
            .filter(
              (it) =>
                it !== obraLbl &&
                Math.abs(it.y - obraLbl.y) <= 10 &&
                it.x > obraLbl.x + Math.min(obraLbl.w * 0.7, 25)
            )
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .trim();
          if (val) obra = val.toUpperCase();
        }
      }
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

    if (norm.includes('identificacion') || norm.includes('ensayo n')) {
      const ensLbl = row.items.find((it) => normalizeHeaderKey(it.str).startsWith('ensayo'));
      const idLbl = row.items.find((it) => normalizeHeaderKey(it.str).includes('identificacion'));
      const descLbl = row.items.find((it) => normalizeHeaderKey(it.str).includes('descripcion'));

      if (ensLbl) {
        const ensInline = ensLbl.str.match(/Ensayo\s*N[º°]?\s*:?\s*(\d+)/i);
        if (ensInline) {
          ensayoNumero = ensInline[1];
        } else {
          const between = allP1Items
            .filter(
              (it) =>
                it !== ensLbl &&
                Math.abs(it.y - ensLbl.y) <= 10 &&
                it.x > ensLbl.x + Math.min(ensLbl.w * 0.75, 42) &&
                it.x < (idLbl ? idLbl.x - 2 : 148)
            )
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .trim();
          if (/^\d+$/.test(between)) {
            ensayoNumero = between;
          }
        }
      }

      if (idLbl) {
        let candidateId = '';
        const colonIdx = idLbl.str.indexOf(':');
        if (colonIdx !== -1) {
          candidateId = idLbl.str
            .slice(colonIdx + 1)
            .replace(/\s+Descripci[oó]n.*$/i, '')
            .trim();
        }
        if (!candidateId) {
          candidateId = allP1Items
            .filter(
              (it) =>
                it !== idLbl &&
                it !== descLbl &&
                Math.abs(it.y - idLbl.y) <= 10 &&
                it.x >= idLbl.x + Math.min(idLbl.w * 0.8, 95) &&
                it.x < (descLbl ? descLbl.x - 4 : 340)
            )
            .sort((a, b) => a.x - b.x)
            .map((it) => it.str)
            .join(' ')
            .trim();
        }
        const normCand = normalizeHeaderKey(candidateId);
        if (
          candidateId &&
          !normCand.startsWith('descripcion') &&
          !normCand.startsWith('identificacion') &&
          !normCand.startsWith('ensayo')
        ) {
          identificacionPieza = candidateId;
        }
      }

      if (descLbl) {
        let candidateDesc = '';
        const colonIdx = descLbl.str.indexOf(':');
        if (colonIdx !== -1) {
          candidateDesc = descLbl.str.slice(colonIdx + 1).trim();
        }
        const rightDesc = allP1Items
          .filter(
            (it) =>
              it !== descLbl &&
              Math.abs(it.y - descLbl.y) <= 10 &&
              it.x > descLbl.x + Math.min(descLbl.w * 0.65, 80)
          )
          .sort((a, b) => a.x - b.x)
          .map((it) => it.str)
          .join(' ')
          .trim();
        descripcionPieza = [candidateDesc, rightDesc].filter(Boolean).join(' ').trim();
      } else {
        const descMatch = row.text.match(/Descripci[oó]n\s*(?:pieza)?:\s*(.+)$/i);
        if (descMatch) descripcionPieza = descMatch[1].trim();
      }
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
  const lugarLabelRows = page1Rows.filter((r) => {
    if (r.y < 450 || r.y > 525) return false;
    const n = normalizeHeaderKey(r.text);
    return (
      n.includes('lugar de ensayo') ||
      n.includes('cordones') ||
      n.includes('empalme') ||
      n.includes('espesores evaluados') ||
      n === 'superior' ||
      n === 'inferior' ||
      n.includes('superior inferior') ||
      n === '(mm)'
    );
  });
  const tablaRegistroRow = page1Rows.find((r) =>
    normalizeHeaderKey(r.text).includes('tabla registro')
  );

  if (lugarLabelRows.length > 0) {
    const headerTopY = Math.max(...lugarLabelRows.map((r) => r.y));
    const headerBottomY = Math.min(...lugarLabelRows.map((r) => r.y));
    const headerItems = allP1Items.filter(
      (it) => it.y <= headerTopY + 4 && it.y >= headerBottomY - 4
    );

    const cordonesHeaderItems = headerItems.filter((it) => {
      const n = normalizeHeaderKey(it.str);
      return n.includes('cordones') || n.includes('con pc');
    });
    const empalmeHeaderItems = headerItems.filter((it) => {
      const n = normalizeHeaderKey(it.str);
      return n.includes('empalme') || n.includes('tope');
    });
    const espItem = headerItems.find((it) => normalizeHeaderKey(it.str).includes('espesores'));
    const espMinX = espItem ? espItem.x - 25 : 410;

    const minValY = tablaRegistroRow ? tablaRegistroRow.y + 4 : headerBottomY - 40;
    const valueItems = allP1Items.filter(
      (it) => it.y < headerBottomY - 3 && it.y > minValY
    );

    const espParts: string[] = [];
    const xMarks: PdfTextCell[] = [];
    for (const it of valueItems.sort((a, b) => a.x - b.x)) {
      const normIt = normalizeHeaderKey(it.str);
      if (normIt === '(mm)' || normIt === 'superior' || normIt === 'inferior') continue;
      if (it.x >= espMinX) {
        espParts.push(it.str);
      } else if (it.str.trim().toUpperCase() === 'X') {
        xMarks.push(it);
      }
    }

    if (espParts.length > 0) {
      espesoresEvaluados = espParts.join(' ').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
    }

    const hasCordonesCol = cordonesHeaderItems.length > 0;
    const hasEmpalmeCol = empalmeHeaderItems.length > 0;

    if (xMarks.length > 0 && (hasCordonesCol || hasEmpalmeCol)) {
      if (hasCordonesCol && !hasEmpalmeCol) {
        cordonesSoldaduraPC = true;
      } else if (hasEmpalmeCol && !hasCordonesCol) {
        empalmeATope = true;
      } else {
        // Dual-column template: classify each X by nearest column center
        const cordCenters = cordonesHeaderItems.map((h) => h.x + h.w / 2);
        const empCenters = empalmeHeaderItems.map((h) => h.x + h.w / 2);
        for (const xm of xMarks) {
          const xCenter = xm.x + xm.w / 2;
          const distCord = cordCenters.length
            ? Math.min(...cordCenters.map((c) => Math.abs(c - xCenter)))
            : Infinity;
          const distEmp = empCenters.length
            ? Math.min(...empCenters.map((c) => Math.abs(c - xCenter)))
            : Infinity;
          if (distCord <= distEmp) {
            cordonesSoldaduraPC = true;
          } else {
            empalmeATope = true;
          }
        }
      }
    } else if (hasCordonesCol && !hasEmpalmeCol) {
      cordonesSoldaduraPC = true;
    } else if (hasEmpalmeCol && !hasCordonesCol) {
      empalmeATope = true;
    }
  }

  // Parse Page 1 "Lugar ensayo" left-column zone letters (e.g. A, C NA, B)
  const page1LugarLetters: string[] = [];
  const page1NaZones = new Set<string>();
  const lugarColHeader = allP1Items.find((it) => {
    const k = normalizeHeaderKey(it.str);
    return (k === 'lugar' || k === 'lugar ensayo') && it.y < 445 && it.y > 380;
  });
  const footerEnsayoRow = page1Rows.find(
    (r) => normalizeHeaderKey(r.text).startsWith('ensayo') && r.y < 140
  );
  if (lugarColHeader) {
    const colX = lugarColHeader.x;
    const minY = (footerEnsayoRow?.y ?? 100) + 12;
    const maxY = lugarColHeader.y - 12;
    for (const row of page1Rows) {
      if (row.y <= minY || row.y >= maxY) continue;
      const zoneItem = row.items.find(
        (it) => it.x >= colX - 18 && it.x <= colX + 24 && /^[A-L]$/i.test(it.str.trim())
      );
      if (!zoneItem) continue;
      const letter = zoneItem.str.trim().toUpperCase();
      if (!page1LugarLetters.includes(letter)) {
        page1LugarLetters.push(letter);
      }
      const hasNaNeighbor = row.items.some(
        (it) =>
          it.x > zoneItem.x + 8 &&
          it.x <= zoneItem.x + 75 &&
          /^N\/?A$/i.test(it.str.trim())
      );
      if (hasNaNeighbor) {
        page1NaZones.add(letter);
      }
    }
  }

  // Page 2 fallbacks & footer fields (Espesor Ala, Espesor Placa/Alma, Sumatoria, Detalles A-L)
  let espesorAla = '';
  let espesorPlaca = '';
  let sumatoriaLongitudSoldadura = '';

  if (page2Rows.length > 0) {
    for (let rowIdx = 0; rowIdx < page2Rows.length; rowIdx++) {
      const row = page2Rows[rowIdx];
      const norm = normalizeHeaderKey(row.text);
      if (!identificacionPieza && norm.startsWith('identificacion:')) {
        const idM = row.text.match(/Identificaci[oó]n:\s*([^()]*?)(?=\s*\(UT|$)/i);
        const cand = idM ? idM[1].trim() : '';
        if (cand && !/^descripci[oó]n/i.test(cand)) {
          identificacionPieza = cand;
        }
      }
      if (!ensayoNumero && norm.includes('ut n')) {
        const utM = row.text.match(/\(UT\s*N[º°]?\s*(\d+)\s*\)/i);
        if (utM) ensayoNumero = utM[1];
      }
      if (!descripcionPieza && norm.startsWith('descripcion:')) {
        const dM = row.text.match(/Descripci[oó]n:\s*(.+)$/i);
        if (dM) descripcionPieza = dM[1].trim();
      }
      if (norm.includes('espesor ala') || norm.includes('espesor placa') || norm.includes('espesor alma')) {
        const alaM = row.text.match(
          /Espesor\s+Ala\s*\(\s*mm\s*\)\s*:\s*(.+?)(?=\s+Espesor\s+(?:Placa|Alma)|$)/i
        );
        if (alaM && !espesorAla) {
          espesorAla = alaM[1].replace(/[–—]/g, '-').trim();
        }
        const placaM = row.text.match(
          /Espesor\s+(?:Placa|Alma)\s*\(\s*mm\s*\)\s*:\s*(.+?)(?=\s+Espesor\s+Ala|$)/i
        );
        if (placaM && !espesorPlaca) {
          espesorPlaca = placaM[1].replace(/[–—]/g, '-').trim();
        }
      }
      if (norm.includes('sumatoria longitud') || norm.includes('sumatoria long')) {
        const sumM = row.text.match(
          /Sumatoria\s+long(?:itud)?[^:\d]*(?::\s*|\s+)([0-9]+(?:[.,][0-9]+)?)/i
        );
        if (sumM) {
          sumatoriaLongitudSoldadura = sumM[1].replace(',', '.');
        } else {
          // Handle slight vertical offset between label and numeric value (<= 10 pt)
          const labelRightX = Math.max(...row.items.map((it) => it.x + it.w));
          const nearby = page2Rows.filter(
            (r2, idx2) => idx2 !== rowIdx && Math.abs(r2.y - row.y) <= 10
          );
          for (const nr of nearby) {
            const valItem = nr.items.find(
              (it) => it.x >= labelRightX - 25 && /^[0-9]+(?:[.,][0-9]+)?$/.test(it.str.trim())
            );
            if (valItem) {
              sumatoriaLongitudSoldadura = valItem.str.trim().replace(',', '.');
              break;
            }
          }
        }
      }
    }

    if (!sumatoriaLongitudSoldadura) {
      const fullSumM = page2FullText.match(
        /Sumatoria\s+long(?:itud)?[^:\d\n]*(?::\s*|\s+)([0-9]+(?:[.,][0-9]+)?)/i
      );
      if (fullSumM) {
        sumatoriaLongitudSoldadura = fullSumM[1].replace(',', '.');
      }
    }
  }

  const identificacionExplicit = Boolean(identificacionPieza.trim());

  // Parse detail thicknesses A..L from Page 2
  const detailThickness: Record<string, string> = {};
  const detailRegex = /\b([A-L])\s*\(\s*e\s*=\s*([0-9.,]+)\s*mm\s*\)/gi;
  let dMatch: RegExpExecArray | null;
  while ((dMatch = detailRegex.exec(page2FullText)) !== null) {
    const letter = dMatch[1].toUpperCase();
    const val = dMatch[2].replace(',', '.');
    if (!detailThickness[letter]) {
      detailThickness[letter] = val;
    }
  }

  const hasMultiZoneOrEF =
    /\bZONA\s*[12]\b/i.test(page2FullText) || /\b[EF]\s*\(\s*e\s*=/i.test(page2FullText);

  const detectedLetters = EXTENDED_DETAIL_LETTERS.filter((l) => Boolean(detailThickness[l]));
  const orderedPage1Letters = EXTENDED_DETAIL_LETTERS.filter((l) =>
    page1LugarLetters.includes(l)
  );
  let detallesActivos: DetailLetter[];
  if (detectedLetters.length > 0) {
    detallesActivos = [...detectedLetters];
  } else if (orderedPage1Letters.length > 0) {
    detallesActivos = [...orderedPage1Letters];
  } else {
    detallesActivos = ['A', 'B', 'C', 'D'];
  }
  const numeroDetalles = detallesActivos.length;

  const detallesExtra: Record<string, ExtraDetailZone> = {};
  for (const letter of detallesActivos) {
    if (!isCoreDetailLetter(letter)) {
      const isNa = page1NaZones.has(letter);
      detallesExtra[letter] = {
        espesor: isNa ? '' : detailThickness[letter] || '',
        status: isNa ? 'NA' : 'VACIO',
        longSold: '',
      };
    }
  }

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

  const zoneEsp = (letter: 'A' | 'B' | 'C' | 'D') =>
    detallesActivos.includes(letter) && !page1NaZones.has(letter)
      ? detailThickness[letter] || fallbackEsp
      : '';

  const zoneStatus = (letter: 'A' | 'B' | 'C' | 'D'): DetailStatus =>
    detallesActivos.includes(letter) && page1NaZones.has(letter) ? 'NA' : 'VACIO';

  const loteFromFilename =
    file.name
      .replace(/_[0-9a-f]{8}(\.[^.]+)?$/i, '')
      .match(/(?:^|[\s_-])lote[\s_-]*(\d+)/i)?.[1] || '';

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
      empalmeATope && !cordonesSoldaduraPC
        ? 'Empalme a tope'
        : cordonesSoldaduraPC && !empalmeATope
        ? 'Cordones de soldadura con PC'
        : baseBlankReport.lugarEnsayoTexto,
    espesoresEvaluados,
    resultadoEnsayo,
    fechaEvaluacion,
    fechaAprobacion,
    showOkStampTabla1: resultadoEnsayo === 'APROBADO',
    showResponsableStamp: Boolean(resultadoEnsayo),
    indicacionesNoRelevantes: 'SI',
    palpadorNormalEvaluacion: 'aceptable',
    croquisPiezaTipo: croquisCustomImage
      ? 'custom'
      : inferCroquisPresetFromDesc(descripcionPieza, empalmeATope),
    croquisCustomImage,
    croquisTransform: { x: 0, y: 0, scale: 1 },
    croquisAnnotations: [],
    numeroDetalles,
    detallesActivos,
    ...(Object.keys(detallesExtra).length > 0 ? { detallesExtra } : {}),
    detalleAEspesor: zoneEsp('A'),
    detalleBEspesor: zoneEsp('B'),
    detalleCEspesor: zoneEsp('C'),
    detalleDEspesor: zoneEsp('D'),
    detalleAStatus: zoneStatus('A'),
    detalleBStatus: zoneStatus('B'),
    detalleCStatus: zoneStatus('C'),
    detalleDStatus: zoneStatus('D'),
    espesorAla,
    espesorPlaca,
    sumatoriaLongitudSoldadura,
    ...(loteFromFilename ? { lote: loteFromFilename } : {}),
  };

  const batchKey = extractBatchSignature(file.name, loteFromFilename);

  return {
    fileName: file.name,
    obra,
    caratula,
    identificacionPieza,
    identificacionExplicit,
    descripcionPieza,
    ensayoNumero,
    soldadorCuno,
    lote: loteFromFilename,
    batchKey,
    cordonesSoldaduraPC,
    empalmeATope,
    espesoresEvaluados,
    reportData,
  };
};

export interface CroquisWithMetadataResult {
  imageDataUrl: string;
  metadataPatch: Partial<ReportData>;
  suggestedDescripcion?: string;
}

const buildDetailMetadataPatchFromThicknesses = (
  detailThicknesses: Record<string, string>,
  detailLetters: DetailLetter[],
  baseBlankReport: ReportData
): Partial<ReportData> => {
  const orderedLetters = EXTENDED_DETAIL_LETTERS.filter(
    (l) => Boolean(detailThicknesses[l]) || detailLetters.includes(l)
  );
  if (orderedLetters.length === 0) return {};

  const detallesExtra: Record<string, ExtraDetailZone> = {};
  for (const letter of orderedLetters) {
    if (!isCoreDetailLetter(letter)) {
      detallesExtra[letter] = {
        espesor: detailThicknesses[letter] || '',
        status: 'VACIO',
        longSold: '',
      };
    }
  }

  const patch: Partial<ReportData> = {
    numeroDetalles: orderedLetters.length,
    detallesActivos: orderedLetters,
    detalleAEspesor: detailThicknesses['A'] || '',
    detalleBEspesor: detailThicknesses['B'] || '',
    detalleCEspesor: detailThicknesses['C'] || '',
    detalleDEspesor: detailThicknesses['D'] || '',
    ...(Object.keys(detallesExtra).length > 0 ? { detallesExtra } : {}),
  };

  const espesoresEvaluados = computeEspesoresEvaluadosFromDetalles({
    ...baseBlankReport,
    ...patch,
  });
  if (espesoresEvaluados) {
    patch.espesoresEvaluados = espesoresEvaluados;
    const suggested = getSuggestedRangoFromEspesores(espesoresEvaluados);
    if (suggested) {
      patch.rangoAplicado = suggested;
    }
  }

  return patch;
};

/**
 * Loads a croquis image or PDF and, when the PDF is a CINTER planilla, also extracts
 * footer measurements (sumatoria longitud soldadura evaluada, espesor ala/placa),
 * evaluated thicknesses, active detail zones (e.g. A, B, C with C=NA), and joint type.
 * For bitmap croquis images with embedded "X (e= ... mm) [ ]" boxes, extracts the zone
 * thicknesses before erasing the boxes from the croquis image.
 */
export const readCroquisFileWithMetadata = async (
  file: File,
  baseBlankReport: ReportData
): Promise<CroquisWithMetadataResult> => {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    try {
      const parsed = await parseCinterPdfPlanilla(file, baseBlankReport);
      const extractedCroquis = parsed?.reportData?.croquisCustomImage;
      if (parsed && extractedCroquis) {
        const rd = parsed.reportData;
        const metadataPatch: Partial<ReportData> = {
          croquisCustomImage: extractedCroquis,
          croquisPiezaTipo: 'custom',
          croquisTransform: { x: 0, y: 0, scale: 1 },
          cordonesSoldaduraPC: rd.cordonesSoldaduraPC,
          empalmeATope: rd.empalmeATope,
          lugarEnsayoTexto: rd.lugarEnsayoTexto,
          numeroDetalles: rd.numeroDetalles,
          detallesActivos: rd.detallesActivos,
          ...(rd.detallesExtra ? { detallesExtra: rd.detallesExtra } : {}),
          detalleAEspesor: rd.detalleAEspesor,
          detalleBEspesor: rd.detalleBEspesor,
          detalleCEspesor: rd.detalleCEspesor,
          detalleDEspesor: rd.detalleDEspesor,
          detalleAStatus: rd.detalleAStatus,
          detalleBStatus: rd.detalleBStatus,
          detalleCStatus: rd.detalleCStatus,
          detalleDStatus: rd.detalleDStatus,
          ...(rd.espesoresEvaluados ? { espesoresEvaluados: rd.espesoresEvaluados } : {}),
          ...(rd.rangoAplicado ? { rangoAplicado: rd.rangoAplicado } : {}),
          ...(rd.espesorAla ? { espesorAla: rd.espesorAla } : {}),
          ...(rd.espesorPlaca ? { espesorPlaca: rd.espesorPlaca } : {}),
          ...(rd.sumatoriaLongitudSoldadura
            ? {
                sumatoriaLongitudSoldadura: rd.sumatoriaLongitudSoldadura,
                detalleALongSold: '',
                detalleBLongSold: '',
                detalleCLongSold: '',
                detalleDLongSold: '',
              }
            : {}),
        };
        return {
          imageDataUrl: extractedCroquis,
          metadataPatch,
          suggestedDescripcion: parsed.descripcionPieza || undefined,
        };
      }
    } catch {
      // Fallback to raw PDF croquis extraction
    }
  }

  const rendered = await renderNonCinterCroquisFileToCleanDataUrl(file);
  const detailPatch = buildDetailMetadataPatchFromThicknesses(
    rendered.detailThicknesses,
    rendered.detailLetters,
    baseBlankReport
  );
  return {
    imageDataUrl: rendered.imageDataUrl,
    metadataPatch: {
      croquisCustomImage: rendered.imageDataUrl,
      croquisPiezaTipo: 'custom',
      croquisTransform: { x: 0, y: 0, scale: 1 },
      ...detailPatch,
    },
  };
};

export interface BatchPdfImportOutcome {
  updatedObras: ObraItem[];
  addedCount: number;
  updatedCount: number;
  configuredCaratulasCount: number;
  skippedLockedCount: number;
  createdObras: string[];
  createdCaratulas: string[];
  targetObraId: string | null;
  targetCaratulaId: string | null;
}

const buildTemplateDefaultsFromReport = (rd: ReportData): Partial<ReportData> => ({
  codigoDoc: rd.codigoDoc,
  fechaFormatoPlanilla: rd.fechaFormatoPlanilla,
  emisor: rd.emisor,
  operadorMSRSA: rd.operadorMSRSA,
  ...(rd.lote ? { lote: rd.lote } : {}),
  ...(rd.descripcionPieza ? { descripcionPieza: rd.descripcionPieza } : {}),
  ...(rd.lugarEnsayoTexto ? { lugarEnsayoTexto: rd.lugarEnsayoTexto } : {}),
  ...(rd.rangoAplicado ? { rangoAplicado: rd.rangoAplicado } : {}),
  ...(rd.espesoresEvaluados ? { espesoresEvaluados: rd.espesoresEvaluados } : {}),
  ...(rd.espesorAla ? { espesorAla: rd.espesorAla } : {}),
  ...(rd.espesorPlaca ? { espesorPlaca: rd.espesorPlaca } : {}),
  ...(rd.sumatoriaLongitudSoldadura
    ? { sumatoriaLongitudSoldadura: rd.sumatoriaLongitudSoldadura }
    : {}),
  ...(rd.croquisCustomImage
    ? { croquisCustomImage: rd.croquisCustomImage, croquisPiezaTipo: 'custom' as const }
    : {}),
  numeroDetalles: rd.numeroDetalles,
  ...(rd.detallesActivos ? { detallesActivos: rd.detallesActivos } : {}),
  ...(rd.detallesExtra ? { detallesExtra: rd.detallesExtra } : {}),
  ...(rd.detalleAEspesor ? { detalleAEspesor: rd.detalleAEspesor } : {}),
  ...(rd.detalleBEspesor ? { detalleBEspesor: rd.detalleBEspesor } : {}),
  ...(rd.detalleCEspesor ? { detalleCEspesor: rd.detalleCEspesor } : {}),
  ...(rd.detalleDEspesor ? { detalleDEspesor: rd.detalleDEspesor } : {}),
  detalleAStatus: rd.detalleAStatus,
  detalleBStatus: rd.detalleBStatus,
  detalleCStatus: rd.detalleCStatus,
  detalleDStatus: rd.detalleDStatus,
});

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
  let configuredCaratulasCount = 0;
  let skippedLockedCount = 0;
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
        estado: item.identificacionExplicit ? 'EN_PROCESO' : 'PLANIFICACION',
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
    const pdfHasExplicitMethod = item.cordonesSoldaduraPC || item.empalmeATope;
    const defaultTitulo =
      item.descripcionPieza ||
      (item.cordonesSoldaduraPC && !item.empalmeATope
        ? 'Cordones con soldadura P.C.'
        : item.empalmeATope && !item.cordonesSoldaduraPC
        ? 'Empalme a tope'
        : `Alcance Carátula ${(item.caratula || 'A').trim().toUpperCase()}`);

    if (carIdx === -1) {
      const carLetter = (item.caratula || 'A').trim().toUpperCase();
      carIdx = targetObra.caratulas.findIndex(
        (c) => c.letra.trim().toUpperCase() === carLetter
      );
      if (carIdx === -1) {
        const initTpl = !item.identificacionExplicit
          ? buildTemplateDefaultsFromReport(item.reportData)
          : undefined;
        const newCar: CaratulaConfig = {
          id: `car-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          letra: carLetter,
          titulo: defaultTitulo,
          cordonesSoldaduraPC: item.cordonesSoldaduraPC,
          empalmeATope: item.empalmeATope,
          croquisPiezaTipo: item.reportData.croquisCustomImage
            ? 'custom'
            : inferCroquisPresetFromDesc(item.descripcionPieza, item.empalmeATope),
          croquisCustomImage: item.reportData.croquisCustomImage || null,
          numeroDetalles: item.reportData.numeroDetalles,
          ...(initTpl
            ? {
                templateDefaults: initTpl,
                ...(item.batchKey ? { templateVariants: { [item.batchKey]: initTpl } } : {}),
              }
            : {}),
          piezas: [],
        };
        targetObra.caratulas = [...targetObra.caratulas, newCar].sort((a, b) =>
          a.letra.trim().toUpperCase().localeCompare(b.letra.trim().toUpperCase(), 'es', {
            numeric: true,
          })
        );
        carIdx = targetObra.caratulas.findIndex((c) => c.id === newCar.id);
        createdCaratulas.push(`${targetObra.nombre}-${carLetter}`);
      }
    }

    const targetCar = targetObra.caratulas[carIdx];
    touchedCaratulaIds.add(targetCar.id);

    // Update target Carátula metadata when template/planilla adds missing description, method flags, or base croquis
    const nextTitulo =
      isGenericCaratulaTitle(targetCar.titulo) && item.descripcionPieza
        ? item.descripcionPieza
        : targetCar.titulo;
    const nextPC = pdfHasExplicitMethod ? item.cordonesSoldaduraPC : targetCar.cordonesSoldaduraPC;
    const nextEmp = pdfHasExplicitMethod ? item.empalmeATope : targetCar.empalmeATope;
    const nextCroquisImg = targetCar.croquisCustomImage || item.reportData.croquisCustomImage || null;
    const nextCroquisTipo = nextCroquisImg
      ? 'custom'
      : targetCar.croquisPiezaTipo !== 'custom'
      ? targetCar.croquisPiezaTipo
      : inferCroquisPresetFromDesc(nextTitulo, nextEmp);

    const variantPatch = !item.identificacionExplicit
      ? buildTemplateDefaultsFromReport(item.reportData)
      : null;
    const nextVariants: Record<string, Partial<ReportData>> = {
      ...(targetCar.templateVariants || {}),
      ...(variantPatch && item.batchKey ? { [item.batchKey]: variantPatch } : {}),
    };

    const patchedPiezas =
      variantPatch && targetCar.piezas.length > 0
        ? targetCar.piezas.map((p) => {
            if (isPiezaLocked(p) || isPiezaEvaluada(p)) return p;
            const matchesBatch = item.batchKey && p.batchKey === item.batchKey;
            const singleBatchFallback =
              !p.batchKey && Object.keys(nextVariants).length <= 1;
            if (!matchesBatch && !singleBatchFallback) return p;
            const keepBlankIdent =
              isPendingPlaceholderIdent(p.identificacion) &&
              !(p.reportData?.identificacionPieza || '').trim();
            return {
              ...p,
              lote: p.lote || item.lote || item.reportData.lote || undefined,
              reportData: {
                ...item.reportData,
                ...(p.reportData || {}),
                obra: targetObra.nombre,
                caratula: targetCar.letra,
                identificacionPieza: keepBlankIdent
                  ? ''
                  : p.reportData?.identificacionPieza || p.identificacion,
                descripcionPieza: p.descripcion || item.descripcionPieza || nextTitulo,
                ensayoNumero: p.ensayoNumero || '',
                lote: p.lote || item.lote || item.reportData.lote || '',
                cordonesSoldaduraPC: nextPC,
                empalmeATope: nextEmp,
                espesoresEvaluados: item.reportData.espesoresEvaluados,
                espesorAla: item.reportData.espesorAla,
                espesorPlaca: item.reportData.espesorPlaca,
                sumatoriaLongitudSoldadura: item.reportData.sumatoriaLongitudSoldadura,
                rangoAplicado:
                  item.reportData.rangoAplicado || p.reportData?.rangoAplicado || '',
                croquisPiezaTipo: item.reportData.croquisCustomImage
                  ? 'custom'
                  : nextCroquisTipo,
                croquisCustomImage:
                  item.reportData.croquisCustomImage || nextCroquisImg || null,
                numeroDetalles: item.reportData.numeroDetalles,
                detallesActivos: item.reportData.detallesActivos,
                ...(item.reportData.detallesExtra
                  ? { detallesExtra: item.reportData.detallesExtra }
                  : {}),
                detalleAEspesor: item.reportData.detalleAEspesor,
                detalleBEspesor: item.reportData.detalleBEspesor,
                detalleCEspesor: item.reportData.detalleCEspesor,
                detalleDEspesor: item.reportData.detalleDEspesor,
                detalleAStatus: item.reportData.detalleAStatus,
                detalleBStatus: item.reportData.detalleBStatus,
                detalleCStatus: item.reportData.detalleCStatus,
                detalleDStatus: item.reportData.detalleDStatus,
              },
            };
          })
        : targetCar.piezas;

    const enrichedCar: CaratulaConfig = {
      ...targetCar,
      titulo: nextTitulo,
      cordonesSoldaduraPC: nextPC,
      empalmeATope: nextEmp,
      croquisCustomImage: nextCroquisImg,
      croquisPiezaTipo: nextCroquisTipo,
      numeroDetalles: targetCar.croquisCustomImage
        ? targetCar.numeroDetalles
        : item.reportData.numeroDetalles || targetCar.numeroDetalles,
      ...(variantPatch
        ? {
            templateDefaults: {
              ...(targetCar.templateDefaults || {}),
              ...variantPatch,
            },
            ...(Object.keys(nextVariants).length > 0
              ? { templateVariants: nextVariants }
              : {}),
          }
        : {}),
      piezas: patchedPiezas,
    };

    // If this PDF is a base/template planilla with blank Identificación pieza, do NOT invent a piece row
    if (!item.identificacionExplicit && !item.identificacionPieza.trim()) {
      targetObra.caratulas[carIdx] = enrichedCar;
      configuredCaratulasCount++;
      nextObras[obraIdx] = {
        ...targetObra,
        caratulas: [...targetObra.caratulas],
      };
      continue;
    }

    // 3. Match existing Pieza by identificación or append new one
    const existingPiezaIdx = enrichedCar.piezas.findIndex(
      (p) =>
        p.identificacion.trim().toUpperCase() ===
        item.identificacionPieza.trim().toUpperCase()
    );

    if (existingPiezaIdx !== -1) {
      const existing = enrichedCar.piezas[existingPiezaIdx];
      if (isPiezaLocked(existing)) {
        targetObra.caratulas[carIdx] = enrichedCar;
        skippedLockedCount++;
        nextObras[obraIdx] = {
          ...targetObra,
          caratulas: [...targetObra.caratulas],
        };
        continue;
      }
      const assignedUt = item.ensayoNumero || existing.ensayoNumero || '';

      const mergedReport: ReportData = {
        ...item.reportData,
        ...(existing.reportData || {}),
        obra: targetObra.nombre,
        caratula: enrichedCar.letra,
        identificacionPieza: item.identificacionPieza,
        descripcionPieza:
          existing.reportData?.descripcionPieza || item.descripcionPieza || enrichedCar.titulo,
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
          : normalizeCroquisPiezaTipo(
              existing.reportData?.croquisPiezaTipo || item.reportData.croquisPiezaTipo,
              existing.reportData?.empalmeATope ?? item.empalmeATope,
              Boolean(existing.reportData?.croquisCustomImage)
            ),
        croquisCustomImage:
          item.reportData.croquisCustomImage ||
          existing.reportData?.croquisCustomImage ||
          null,
        numeroDetalles: item.reportData.numeroDetalles,
        detallesActivos: item.reportData.detallesActivos,
        ...(item.reportData.detallesExtra || existing.reportData?.detallesExtra
          ? {
              detallesExtra: {
                ...(existing.reportData?.detallesExtra || {}),
                ...(item.reportData.detallesExtra || {}),
              },
            }
          : {}),
        detalleAEspesor:
          item.reportData.detalleAEspesor || existing.reportData?.detalleAEspesor || '',
        detalleBEspesor:
          item.reportData.detalleBEspesor || existing.reportData?.detalleBEspesor || '',
        detalleCEspesor:
          item.reportData.detalleCEspesor || existing.reportData?.detalleCEspesor || '',
        detalleDEspesor:
          item.reportData.detalleDEspesor || existing.reportData?.detalleDEspesor || '',
        detalleAStatus:
          !existing.reportData?.detalleAStatus || existing.reportData.detalleAStatus === 'VACIO'
            ? item.reportData.detalleAStatus
            : existing.reportData.detalleAStatus,
        detalleBStatus:
          !existing.reportData?.detalleBStatus || existing.reportData.detalleBStatus === 'VACIO'
            ? item.reportData.detalleBStatus
            : existing.reportData.detalleBStatus,
        detalleCStatus:
          !existing.reportData?.detalleCStatus || existing.reportData.detalleCStatus === 'VACIO'
            ? item.reportData.detalleCStatus
            : existing.reportData.detalleCStatus,
        detalleDStatus:
          !existing.reportData?.detalleDStatus || existing.reportData.detalleDStatus === 'VACIO'
            ? item.reportData.detalleDStatus
            : existing.reportData.detalleDStatus,
      };

      const nextPiezas = sortPiezasForCaratula(
        enrichedCar.piezas.map((p, idx) =>
          idx === existingPiezaIdx
            ? {
                ...p,
                descripcion: item.descripcionPieza || p.descripcion,
                ensayoNumero: assignedUt,
                reportData: mergedReport,
              }
            : p
        )
      );

      targetObra.caratulas[carIdx] = {
        ...enrichedCar,
        piezas: nextPiezas,
      };
      updatedCount++;
    } else {
      const pdfHasControl = Boolean(
        item.reportData.resultadoEnsayo || item.reportData.fechaEvaluacion
      );
      const assignedUt = item.ensayoNumero
        ? item.ensayoNumero
        : pdfHasControl
        ? String(getNextUtForCaratula(enrichedCar, targetObra))
        : '';

      const newPieza: PiezaItem = {
        id: `pieza-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        identificacion: item.identificacionPieza,
        descripcion: item.descripcionPieza || enrichedCar.titulo,
        ensayoNumero: assignedUt,
        soldadorCuno: item.soldadorCuno || undefined,
        reportData: {
          ...item.reportData,
          obra: targetObra.nombre,
          caratula: enrichedCar.letra,
          descripcionPieza: item.descripcionPieza || enrichedCar.titulo,
          ensayoNumero: assignedUt,
        },
      };

      const utNum = parseInt(assignedUt, 10);
      const nextUltimo =
        pdfHasControl && !isNaN(utNum) && utNum > (enrichedCar.ultimoEnsayoRegistrado || 0)
          ? utNum
          : enrichedCar.ultimoEnsayoRegistrado;

      targetObra.caratulas[carIdx] = {
        ...enrichedCar,
        ultimoEnsayoRegistrado: nextUltimo,
        piezas: sortPiezasForCaratula([...enrichedCar.piezas, newPieza]),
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
    configuredCaratulasCount,
    skippedLockedCount,
    createdObras,
    createdCaratulas,
    targetObraId: touchedObraIds.size === 1 ? Array.from(touchedObraIds)[0] : null,
    targetCaratulaId:
      touchedCaratulaIds.size === 1 ? Array.from(touchedCaratulaIds)[0] : null,
  };
};

export interface ParsedCroquisImageMeta {
  obraNombre: string;
  obraExplicit: boolean;
  caratulaLetra: string;
  caratulaExplicit: boolean;
  baseCode: string;
  count: number;
  identificaciones: string[];
}

export const parseCroquisImageFilename = (
  filename: string,
  fallbackObra = '',
  fallbackCaratula = 'A'
): ParsedCroquisImageMeta | null => {
  const rawStem = filename.replace(/\.[^/.]+$/, '').trim();
  if (!rawStem) return null;

  const parts = rawStem
    .split(/\s*-\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const isSingleLetter = (s: string) => /^[A-Za-z]$/.test(s);
  const parseQty = (s: string): number | null => {
    const m = s.match(/^[xX]?(\d{1,3})$/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return !isNaN(n) && n >= 1 && n <= 200 ? n : null;
  };

  let obraNombre = fallbackObra.trim().toUpperCase();
  let obraExplicit = false;
  let caratulaLetra = (fallbackCaratula || 'A').trim().toUpperCase() || 'A';
  let caratulaExplicit = false;
  let codeAndQtyParts: string[] = [];

  if (parts.length >= 3) {
    // Prefer "obra-caratula-codigopieza(-cant)" when a middle token (index 1..len-2) is a single-letter carátula,
    // UNLESS it's strictly 3 parts starting with single-letter carátula + codigo + quantity (e.g. "A-C76522-4").
    const isCarCodeQty =
      parts.length === 3 &&
      isSingleLetter(parts[0]) &&
      !isSingleLetter(parts[1]) &&
      parseQty(parts[2]) !== null;

    if (isCarCodeQty) {
      caratulaLetra = parts[0].toUpperCase();
      caratulaExplicit = true;
      codeAndQtyParts = [parts[1], parts[2]];
    } else {
      let carIdx = -1;
      // Check standard position index 1 first (obra-caratula-...), then scan left-to-right if obra had hyphens
      if (isSingleLetter(parts[1])) {
        carIdx = 1;
      } else {
        for (let i = 2; i <= parts.length - 2; i++) {
          if (isSingleLetter(parts[i])) {
            carIdx = i;
            break;
          }
        }
      }

      if (carIdx !== -1) {
        const parsedObra = parts.slice(0, carIdx).join('-').trim().toUpperCase();
        if (parsedObra) {
          obraNombre = parsedObra;
          obraExplicit = true;
        }
        caratulaLetra = parts[carIdx].toUpperCase();
        caratulaExplicit = true;
        codeAndQtyParts = parts.slice(carIdx + 1);
      } else if (isSingleLetter(parts[0])) {
        caratulaLetra = parts[0].toUpperCase();
        caratulaExplicit = true;
        codeAndQtyParts = parts.slice(1);
      } else {
        // Fallback: treat first segment as obra, second as carátula if <= 2 chars, rest as code/qty
        obraNombre = parts[0].toUpperCase();
        obraExplicit = true;
        if (isValidCaratulaId(parts[1])) {
          caratulaLetra = parts[1].toUpperCase();
          caratulaExplicit = true;
          codeAndQtyParts = parts.slice(2);
        } else {
          codeAndQtyParts = parts.slice(1);
        }
      }
    }
  } else if (parts.length === 2) {
    if (isSingleLetter(parts[0]) && parseQty(parts[1]) === null) {
      caratulaLetra = parts[0].toUpperCase();
      caratulaExplicit = true;
      codeAndQtyParts = [parts[1]];
    } else {
      codeAndQtyParts = parts;
    }
  } else {
    codeAndQtyParts = parts;
  }

  if (codeAndQtyParts.length === 0) return null;

  let count = 1;
  let baseParts = codeAndQtyParts;
  if (codeAndQtyParts.length >= 2) {
    const maybeQty = parseQty(codeAndQtyParts[codeAndQtyParts.length - 1]);
    if (maybeQty !== null) {
      count = maybeQty;
      baseParts = codeAndQtyParts.slice(0, -1);
    }
  }

  let rawBase = baseParts.join('-').trim();
  if (!rawBase) return null;

  // Support trailing "C76522_4" or "C76522 x4" inside the piece segment when not separated by hyphen
  if (count === 1) {
    const inlineQty = rawBase.match(/^(.+?)(?:[_\s]+[xX]?|\s*[xX])(\d{1,3})$/);
    if (inlineQty) {
      const n = parseInt(inlineQty[2], 10);
      if (!isNaN(n) && n >= 1 && n <= 200 && inlineQty[1].trim()) {
        rawBase = inlineQty[1].trim();
        count = n;
      }
    }
  }

  // If code already specifies "/N", preserve as a single explicit piece
  if (/\/\d+$/.test(rawBase)) {
    const cleanIdent = rawBase.replace(/\s+/g, '').toUpperCase();
    return {
      obraNombre,
      obraExplicit,
      caratulaLetra,
      caratulaExplicit,
      baseCode: cleanIdent.replace(/\/\d+$/, ''),
      count: 1,
      identificaciones: [cleanIdent],
    };
  }

  const normalizedBase = rawBase.replace(/\s+/g, '').toUpperCase();
  if (!normalizedBase) return null;

  const identificaciones = Array.from(
    { length: count },
    (_, idx) => `${normalizedBase}/${idx + 1}`
  );

  return {
    obraNombre,
    obraExplicit,
    caratulaLetra,
    caratulaExplicit,
    baseCode: normalizedBase,
    count,
    identificaciones,
  };
};

export interface BatchCroquisImageImportOutcome {
  updatedObras: ObraItem[];
  addedCount: number;
  updatedCount: number;
  skippedLockedCount: number;
  createdObras: string[];
  createdCaratulas: string[];
  targetObraId: string | null;
  targetCaratulaId: string | null;
}

export const applyImportedCroquisImagesToObras = (
  currentObras: ObraItem[],
  items: Array<{
    meta: ParsedCroquisImageMeta;
    imageDataUrl: string;
    metadataPatch?: Partial<ReportData>;
  }>,
  baseBlankReport: ReportData,
  options?: {
    fixedObraId?: string;
    fixedCaratulaId?: string;
  }
): BatchCroquisImageImportOutcome => {
  let nextObras = [...currentObras];
  let addedCount = 0;
  let updatedCount = 0;
  let skippedLockedCount = 0;
  const createdObras: string[] = [];
  const createdCaratulas: string[] = [];
  const touchedObraIds = new Set<string>();
  const touchedCaratulaIds = new Set<string>();

  const today = new Date().toLocaleDateString('es-AR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  for (const item of items) {
    const { meta, imageDataUrl, metadataPatch } = item;

    // 1. Resolve target Obra
    let obraIdx = -1;
    if (options?.fixedObraId && !meta.obraExplicit) {
      obraIdx = nextObras.findIndex((o) => o.id === options.fixedObraId);
    }
    if (obraIdx === -1 && meta.obraNombre) {
      obraIdx = nextObras.findIndex(
        (o) => o.nombre.trim().toUpperCase() === meta.obraNombre.trim().toUpperCase()
      );
    }
    if (obraIdx === -1 && options?.fixedObraId && !meta.obraNombre) {
      obraIdx = nextObras.findIndex((o) => o.id === options.fixedObraId);
    }
    if (obraIdx === -1) {
      const obraName = meta.obraNombre || 'OBRA IMPORTADA';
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
    const nextCaratulas = [...targetObra.caratulas];

    // 2. Resolve target Carátula
    let carIdx = -1;
    if (
      options?.fixedCaratulaId &&
      options?.fixedObraId === targetObra.id &&
      !meta.caratulaExplicit
    ) {
      carIdx = nextCaratulas.findIndex((c) => c.id === options.fixedCaratulaId);
    }
    if (carIdx === -1) {
      const carLetra = meta.caratulaLetra.trim().toUpperCase() || 'A';
      carIdx = nextCaratulas.findIndex(
        (c) => c.letra.trim().toUpperCase() === carLetra
      );
      if (carIdx === -1) {
        const isEmpalme = carLetra === 'B';
        const newCar: CaratulaConfig = {
          id: `car-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          letra: carLetra,
          titulo:
            carLetra === 'A'
              ? 'Cordones con soldadura P.C.'
              : isEmpalme
              ? 'Empalme a tope'
              : `Alcance Carátula ${carLetra}`,
          cordonesSoldaduraPC: !isEmpalme,
          empalmeATope: isEmpalme,
          croquisPiezaTipo: isEmpalme ? 'empalme_tope_wah' : 'custom',
          croquisCustomImage: null,
          numeroDetalles: metadataPatch?.numeroDetalles ?? (isEmpalme ? 3 : 4),
          piezas: [],
        };
        nextCaratulas.push(newCar);
        nextCaratulas.sort((a, b) =>
          a.letra.trim().toUpperCase().localeCompare(b.letra.trim().toUpperCase(), 'es', {
            numeric: true,
          })
        );
        carIdx = nextCaratulas.findIndex((c) => c.id === newCar.id);
        createdCaratulas.push(`${targetObra.nombre}-${carLetra}`);
      }
    }

    const targetCar = nextCaratulas[carIdx];
    touchedCaratulaIds.add(targetCar.id);
    const workingPiezas = [...targetCar.piezas];

    // 3. Create or update Piezas (CODIGO/1 ... CODIGO/N)
    for (const ident of meta.identificaciones) {
      const existingIdx = workingPiezas.findIndex(
        (p) => p.identificacion.trim().toUpperCase() === ident.trim().toUpperCase()
      );

      if (existingIdx !== -1) {
        const existing = workingPiezas[existingIdx];
        if (isPiezaLocked(existing)) {
          skippedLockedCount++;
          continue;
        }
        const baseReport = buildReportForPieza(targetObra, targetCar, existing, baseBlankReport);
        const patchExtra = metadataPatch?.detallesExtra;
        const mergedExtra =
          patchExtra || baseReport.detallesExtra
            ? (() => {
                const combined: Record<string, ExtraDetailZone> = {
                  ...(baseReport.detallesExtra || {}),
                };
                if (patchExtra) {
                  for (const [k, v] of Object.entries(patchExtra)) {
                    const prev = combined[k];
                    combined[k] = {
                      espesor: v.espesor || prev?.espesor || '',
                      status: prev?.status && prev.status !== 'VACIO' ? prev.status : v.status,
                      longSold: prev?.longSold || v.longSold || '',
                    };
                  }
                }
                return combined;
              })()
            : undefined;
        workingPiezas[existingIdx] = {
          ...existing,
          reportData: {
            ...baseReport,
            ...(metadataPatch?.detallesActivos
              ? {
                  detallesActivos: metadataPatch.detallesActivos,
                  numeroDetalles: metadataPatch.numeroDetalles ?? metadataPatch.detallesActivos.length,
                }
              : {}),
            ...(mergedExtra ? { detallesExtra: mergedExtra } : {}),
            ...(metadataPatch?.detalleAEspesor !== undefined
              ? { detalleAEspesor: metadataPatch.detalleAEspesor || baseReport.detalleAEspesor }
              : {}),
            ...(metadataPatch?.detalleBEspesor !== undefined
              ? { detalleBEspesor: metadataPatch.detalleBEspesor || baseReport.detalleBEspesor }
              : {}),
            ...(metadataPatch?.detalleCEspesor !== undefined
              ? { detalleCEspesor: metadataPatch.detalleCEspesor || baseReport.detalleCEspesor }
              : {}),
            ...(metadataPatch?.detalleDEspesor !== undefined
              ? { detalleDEspesor: metadataPatch.detalleDEspesor || baseReport.detalleDEspesor }
              : {}),
            ...(metadataPatch?.espesoresEvaluados
              ? { espesoresEvaluados: metadataPatch.espesoresEvaluados }
              : {}),
            ...(metadataPatch?.rangoAplicado
              ? { rangoAplicado: metadataPatch.rangoAplicado }
              : {}),
            croquisPiezaTipo: 'custom',
            croquisCustomImage: imageDataUrl,
            croquisTransform: existing.reportData?.croquisTransform || {
              x: 0,
              y: 0,
              scale: 1,
            },
          },
        };
        updatedCount++;
      } else {
        const newPieza: PiezaItem = {
          id: `pieza-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          identificacion: ident,
          descripcion: targetCar.titulo,
          ensayoNumero: '',
          reportData: {
            ...baseBlankReport,
            ...(metadataPatch || {}),
            obra: targetObra.nombre,
            caratula: targetCar.letra,
            identificacionPieza: ident,
            descripcionPieza: targetCar.titulo,
            ensayoNumero: '',
            cordonesSoldaduraPC: targetCar.cordonesSoldaduraPC,
            empalmeATope: targetCar.empalmeATope,
            lugarEnsayoTexto:
              targetCar.empalmeATope && !targetCar.cordonesSoldaduraPC
                ? 'Empalme a tope'
                : baseBlankReport.lugarEnsayoTexto,
            croquisPiezaTipo: 'custom',
            croquisCustomImage: imageDataUrl,
            croquisTransform: { x: 0, y: 0, scale: 1 },
            indicacionesNoRelevantes: 'SI',
            palpadorNormalEvaluacion: 'aceptable',
            resultadoEnsayo: '',
            showOkStampTabla1: false,
            showResponsableStamp: true,
          },
        };
        workingPiezas.push(newPieza);
        addedCount++;
      }
    }

    nextCaratulas[carIdx] = {
      ...targetCar,
      piezas: sortPiezasForCaratula(workingPiezas),
    };

    nextObras[obraIdx] = {
      ...targetObra,
      caratulas: nextCaratulas,
    };
  }

  return {
    updatedObras: nextObras,
    addedCount,
    updatedCount,
    skippedLockedCount,
    createdObras,
    createdCaratulas,
    targetObraId: touchedObraIds.size === 1 ? Array.from(touchedObraIds)[0] : null,
    targetCaratulaId:
      touchedCaratulaIds.size === 1 ? Array.from(touchedCaratulaIds)[0] : null,
  };
};

export interface FolderFileItem {
  file: File;
  relativePath: string;
}

export const filesToFolderItems = (files: File[]): FolderFileItem[] =>
  files.map((file) => ({
    file,
    relativePath:
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));

export const extractFilesFromDataTransfer = async (
  dataTransfer: DataTransfer | null | undefined
): Promise<FolderFileItem[]> => {
  if (!dataTransfer) return [];

  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => {
      const maybeWithEntry = item as DataTransferItem & {
        webkitGetAsEntry?: () => FileSystemEntry | null;
      };
      return typeof maybeWithEntry.webkitGetAsEntry === 'function'
        ? maybeWithEntry.webkitGetAsEntry()
        : null;
    })
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length === 0) {
    return filesToFolderItems(Array.from(dataTransfer.files || []));
  }

  const results: FolderFileItem[] = [];

  const readFileEntry = (entry: FileSystemFileEntry, pathPrefix: string): Promise<void> =>
    new Promise((resolve) => {
      entry.file(
        (file) => {
          results.push({
            file,
            relativePath: pathPrefix ? `${pathPrefix}/${file.name}` : file.name,
          });
          resolve();
        },
        () => resolve()
      );
    });

  const readDirectoryEntries = (
    dirEntry: FileSystemDirectoryEntry
  ): Promise<FileSystemEntry[]> =>
    new Promise((resolve) => {
      const reader = dirEntry.createReader();
      const allEntries: FileSystemEntry[] = [];
      const readNextBatch = () => {
        reader.readEntries(
          (batch) => {
            if (!batch || batch.length === 0) {
              resolve(allEntries);
            } else {
              allEntries.push(...batch);
              readNextBatch();
            }
          },
          () => resolve(allEntries)
        );
      };
      readNextBatch();
    });

  const walkEntry = async (entry: FileSystemEntry, pathPrefix: string): Promise<void> => {
    if (entry.name.startsWith('.') || entry.name === '__MACOSX') return;
    if (entry.isFile) {
      await readFileEntry(entry as FileSystemFileEntry, pathPrefix);
      return;
    }
    if (entry.isDirectory) {
      const nextPrefix = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;
      const children = await readDirectoryEntries(entry as FileSystemDirectoryEntry);
      for (const child of children) {
        await walkEntry(child, nextPrefix);
      }
    }
  };

  for (const entry of entries) {
    await walkEntry(entry, '');
  }

  return results.length > 0
    ? results
    : filesToFolderItems(Array.from(dataTransfer.files || []));
};

export interface FolderPathContext {
  folderObra: string;
  folderCaratula: string;
  parentSubtreeKey: string;
}

const GENERIC_FOLDER_NAMES = new Set([
  'obras',
  'obra',
  'proyectos',
  'proyecto',
  'cliente',
  'clientes',
  'trabajo',
  'trabajos',
  'croquis',
  'croquis piezas',
  'planos',
  'plano',
  'planillas',
  'planilla',
  'planillas ut',
  'pdf',
  'pdfs',
  'imagenes',
  'imagen',
  'images',
  'image',
  'img',
  'fotos',
  'logos',
  'logo',
  'archivos',
  'documentos',
  'docs',
  'end',
  'ut',
  'cinter',
  'ensayos',
  'informes',
  'reportes',
  'reporte',
  'control',
  'registro',
  'registros',
  'hoja',
  'hojas',
  'certificados',
  'anexos',
  'varios',
  'otros',
  'carpeta',
  'nueva carpeta',
  'new folder',
  'piezas',
  'caratulas',
  'carátulas',
  'lote',
  'lotes',
  'viga',
  'vigas',
  'columna',
  'columnas',
  'marco',
  'marcos',
  'carrilera',
  'carrileras',
  'puntal',
  'puntales',
  'empalme',
  'empalmes',
  'tope',
  'soldadura',
  'soldaduras',
  'pc',
  'descargas',
  'downloads',
  'desktop',
  'escritorio',
]);

export const inferFolderContextFromPath = (relativePath: string): FolderPathContext => {
  const normalized = (relativePath || '').replace(/\\/g, '/');
  const segments = normalized
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length <= 1) {
    return { folderObra: '', folderCaratula: '', parentSubtreeKey: '' };
  }

  const dirs = segments.slice(0, -1);
  let folderCaratula = '';
  let folderObra = '';
  let carDirIndex = -1;

  // 1. Scan from innermost directory outwards for Carátula (e.g. "A", "Caratula A", "Car B")
  for (let i = dirs.length - 1; i >= 0; i--) {
    const seg = dirs[i];
    const carMatch = seg.match(/^(?:car(?:[aá]tula)?[\s_-]*)?([A-Za-z])$/i);
    if (carMatch) {
      folderCaratula = carMatch[1].toUpperCase();
      carDirIndex = i;
      break;
    }
  }

  // 2. Scan from outermost directory inwards (skipping generic containers, carátula, lotes, years) for Obra name
  for (let i = 0; i < dirs.length; i++) {
    if (i === carDirIndex) continue;
    const raw = dirs[i];
    const cleaned = raw.replace(/^obra[\s_-]+/i, '').trim();
    const lowRaw = raw.toLowerCase();
    const lowClean = cleaned.toLowerCase();
    if (!cleaned) continue;
    if (GENERIC_FOLDER_NAMES.has(lowRaw) || GENERIC_FOLDER_NAMES.has(lowClean)) {
      continue;
    }
    if (/^(?:lote|hoja|car[aá]tula)[\s_-]*\d*$/i.test(lowRaw) || /^20\d{2}$/.test(lowRaw)) {
      continue;
    }
    folderObra = cleaned.toUpperCase();
    break;
  }

  // Subtree key helps match a logo.png placed alongside an Obra's files inside the same directory
  const parentSubtreeKey = dirs
    .slice(0, carDirIndex !== -1 ? carDirIndex : dirs.length)
    .join('/')
    .toUpperCase();

  return { folderObra, folderCaratula, parentSubtreeKey };
};

export interface ParsedLogoMeta {
  isLogo: true;
  explicitObraNombre: string;
}

export const parseLogoFilename = (filename: string): ParsedLogoMeta | null => {
  if (!/\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(filename)) return null;
  const stem = filename.replace(/\.[^/.]+$/, '').trim();
  if (!stem) return null;

  const tokens = stem
    .split(/[\s_-]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const logoIdx = tokens.findIndex((t) => /^logos?$/i.test(t));
  if (logoIdx === -1) return null;

  const genericWords = new Set([
    'cliente',
    'clientes',
    'client',
    'obra',
    'obras',
    'empresa',
    'img',
    'imagen',
    'header',
    'cabecera',
  ]);
  const remaining = tokens.filter(
    (t, idx) => idx !== logoIdx && !genericWords.has(t.toLowerCase())
  );

  return {
    isLogo: true,
    explicitObraNombre: remaining.length > 0 ? remaining.join('-').toUpperCase() : '',
  };
};

export interface ParsedCaratulaBaseImageMeta {
  obraNombre: string;
  obraExplicit: boolean;
  caratulaLetra: string;
}

export const parseCaratulaBaseImageFilename = (
  filename: string,
  fallbackObra = ''
): ParsedCaratulaBaseImageMeta | null => {
  if (!/\.(png|jpe?g|webp|bmp|gif|svg|pdf)$/i.test(filename)) return null;
  const stem = filename.replace(/\.[^/.]+$/, '').trim();
  if (!stem) return null;

  // Match e.g. "caratula-A", "caratula_A", "Caratula A", "plano-B", "croquis-A", "PAE-caratula-A"
  const m = stem.match(
    /^(?:([A-Za-z0-9._-]+?)[\s_-]+)?(?:car[aá]tula|plano|croquis)[\s_-]*([A-Za-z])$/i
  );
  if (!m) return null;

  const explicitObra = (m[1] || '').trim().toUpperCase();
  const caratulaLetra = m[2].toUpperCase();
  return {
    obraNombre: explicitObra || fallbackObra.trim().toUpperCase(),
    obraExplicit: Boolean(explicitObra),
    caratulaLetra,
  };
};

export const mergeParsedObraStructure = (
  existing: ObraItem,
  parsed: ObraItem
): ObraItem => {
  const hasLetteredParsed = parsed.caratulas.some((c) => isValidCaratulaId(c.letra));
  const mergedCaratulas = hasLetteredParsed
    ? existing.caratulas.filter((c) => {
        if (isValidCaratulaId(c.letra)) return true;
        // Prune previously mis-imported bogus carátulas (e.g. 1..10 from Nº DE HOJA or PE01 from TECPE01)
        const hasRealPiezas = c.piezas.some(
          (p) => !isPendingPlaceholderIdent(p.identificacion) || isPiezaEvaluada(p)
        );
        return hasRealPiezas;
      })
    : [...existing.caratulas];
  parsed.caratulas.forEach((pCar) => {
    const idx = mergedCaratulas.findIndex(
      (c) => c.letra.trim().toUpperCase() === pCar.letra.trim().toUpperCase()
    );
    if (idx !== -1) {
      const cur = mergedCaratulas[idx];
      const mergedLotes: Record<string, number> = {
        ...(cur.loteQuantities || {}),
        ...(pCar.loteQuantities || {}),
      };
      for (const k of Object.keys(pCar.loteQuantities || {})) {
        if (k.includes('::')) {
          const bareKey = k.split('::')[0];
          delete mergedLotes[bareKey];
          if (bareKey === 'SN') delete mergedLotes['__default__'];
        }
      }
      const mergedEvalLotes: Record<string, number> = {
        ...(cur.loteEvalQuantities || {}),
        ...(pCar.loteEvalQuantities || {}),
      };
      for (const k of Object.keys(pCar.loteEvalQuantities || {})) {
        if (k.includes('::')) {
          const bareKey = k.split('::')[0];
          delete mergedEvalLotes[bareKey];
          if (bareKey === 'SN') delete mergedEvalLotes['__default__'];
        }
      }

      const nextCant =
        Object.keys(mergedLotes).length > 0
          ? sumLoteMap(mergedLotes)
          : pCar.cantidadPiezas ?? cur.cantidadPiezas;
      const nextCantEval =
        Object.keys(mergedEvalLotes).length > 0
          ? sumLoteMap(mergedEvalLotes)
          : pCar.cantidadEvaluar ?? cur.cantidadEvaluar;

      const pHasExplicitMethod = pCar.cordonesSoldaduraPC || pCar.empalmeATope;
      const nextTitulo = !isGenericCaratulaTitle(pCar.titulo)
        ? pCar.titulo
        : isGenericCaratulaTitle(cur.titulo) && pCar.titulo
        ? pCar.titulo
        : cur.titulo;

      const mergedVariants: Record<string, Partial<ReportData>> = {
        ...(cur.templateVariants || {}),
        ...(pCar.templateVariants || {}),
      };

      // Merge listed pieces + batch-keyed pending slots without duplicating or overwriting evaluated pieces
      const mergedPiezas = [...cur.piezas];
      const existingBatchCounts = new Map<string, number>();
      for (const ep of mergedPiezas) {
        if (ep.batchKey) {
          existingBatchCounts.set(ep.batchKey, (existingBatchCounts.get(ep.batchKey) || 0) + 1);
        }
      }

      const incomingBatchTotals = new Map<string, number>();
      for (const pp of pCar.piezas || []) {
        if (isPendingPlaceholderIdent(pp.identificacion) && pp.batchKey) {
          incomingBatchTotals.set(pp.batchKey, (incomingBatchTotals.get(pp.batchKey) || 0) + 1);
        }
      }

      const addedBatchCounts = new Map<string, number>();
      for (const pp of pCar.piezas || []) {
        if (isPendingPlaceholderIdent(pp.identificacion) && pp.batchKey) {
          const alreadyHave = existingBatchCounts.get(pp.batchKey) || 0;
          const addedNow = addedBatchCounts.get(pp.batchKey) || 0;
          const targetTotal = incomingBatchTotals.get(pp.batchKey) || 0;
          if (alreadyHave + addedNow < targetTotal) {
            const vTpl = mergedVariants[pp.batchKey];
            const hydrated = vTpl
              ? {
                  ...pp,
                  reportData: {
                    ...buildReportForPieza(existing, { ...cur, templateVariants: mergedVariants }, pp, {
                      ...(vTpl as ReportData),
                      obra: existing.nombre,
                      caratula: cur.letra,
                      identificacionPieza: '',
                      descripcionPieza: pp.descripcion || cur.titulo,
                      ensayoNumero: '',
                      cordonesSoldaduraPC: cur.cordonesSoldaduraPC,
                      empalmeATope: cur.empalmeATope,
                      espesoresEvaluados: vTpl.espesoresEvaluados || '',
                      espesorAla: vTpl.espesorAla || '',
                      espesorPlaca: vTpl.espesorPlaca || '',
                      sumatoriaLongitudSoldadura: vTpl.sumatoriaLongitudSoldadura || '',
                      numeroDetalles: vTpl.numeroDetalles || cur.numeroDetalles,
                      detalleAEspesor: vTpl.detalleAEspesor || '',
                      detalleBEspesor: vTpl.detalleBEspesor || '',
                      detalleCEspesor: vTpl.detalleCEspesor || '',
                      detalleDEspesor: vTpl.detalleDEspesor || '',
                      detalleAStatus: vTpl.detalleAStatus || 'VACIO',
                      detalleBStatus: vTpl.detalleBStatus || 'VACIO',
                      detalleCStatus: vTpl.detalleCStatus || 'VACIO',
                      detalleDStatus: vTpl.detalleDStatus || 'VACIO',
                    } as ReportData),
                    identificacionPieza: '',
                  },
                }
              : pp;
            mergedPiezas.push(hydrated);
            addedBatchCounts.set(pp.batchKey, addedNow + 1);
          }
          continue;
        }

        const pIdx = mergedPiezas.findIndex(
          (ep) => ep.identificacion.trim().toUpperCase() === pp.identificacion.trim().toUpperCase()
        );
        if (pIdx === -1) {
          mergedPiezas.push(pp);
        }
      }

      // Sequentially renumber unassigned placeholder slots (Pendiente #1 .. #N) across merged carátula
      let placeholderCounter = 1;
      const normalizedMergedPiezas = sortPiezasForCaratula(
        mergedPiezas.map((p) =>
          isPendingPlaceholderIdent(p.identificacion)
            ? { ...p, identificacion: `Pendiente #${placeholderCounter++}` }
            : p
        )
      );

      const nextEmpalme = pHasExplicitMethod ? pCar.empalmeATope : cur.empalmeATope;
      const nextPC = pHasExplicitMethod ? pCar.cordonesSoldaduraPC : cur.cordonesSoldaduraPC;

      mergedCaratulas[idx] = {
        ...cur,
        titulo: nextTitulo,
        cordonesSoldaduraPC: nextPC,
        empalmeATope: nextEmpalme,
        croquisPiezaTipo:
          cur.croquisCustomImage || pCar.croquisCustomImage
            ? 'custom'
            : nextEmpalme && !nextPC
            ? 'empalme_tope_wah'
            : cur.croquisPiezaTipo,
        croquisCustomImage: cur.croquisCustomImage ?? pCar.croquisCustomImage ?? null,
        numeroDetalles: cur.croquisCustomImage
          ? cur.numeroDetalles
          : pCar.numeroDetalles || cur.numeroDetalles,
        ultimoEnsayoRegistrado:
          Math.max(cur.ultimoEnsayoRegistrado || 0, pCar.ultimoEnsayoRegistrado || 0) ||
          undefined,
        ...(nextCant !== undefined ? { cantidadPiezas: nextCant } : {}),
        ...(nextCantEval !== undefined ? { cantidadEvaluar: nextCantEval } : {}),
        ...(Object.keys(mergedLotes).length > 0 ? { loteQuantities: mergedLotes } : {}),
        ...(Object.keys(mergedEvalLotes).length > 0 ? { loteEvalQuantities: mergedEvalLotes } : {}),
        ...(Object.keys(mergedVariants).length > 0 ? { templateVariants: mergedVariants } : {}),
        piezas: normalizedMergedPiezas,
      };
    } else {
      mergedCaratulas.push(pCar);
    }
  });

  mergedCaratulas.sort((a, b) =>
    a.letra.trim().toUpperCase().localeCompare(b.letra.trim().toUpperCase(), 'es', {
      numeric: true,
    })
  );

  const existingHojas = existing.hojasResumen || [];
  const parsedHojas = parsed.hojasResumen || [];
  const mergedHojas =
    parsedHojas.length > 0
      ? [
          ...parsedHojas,
          ...existingHojas.filter(
            (eh) => !parsedHojas.some((ph) => ph.numeroHoja === eh.numeroHoja)
          ),
        ].sort((a, b) => a.numeroHoja - b.numeroHoja)
      : existingHojas;

  return {
    ...existing,
    caratulas: mergedCaratulas,
    hojasResumen: mergedHojas,
  };
};

// ================= SOLDADORES TRACKING & UNIT COMPUTATION =================

export const parseSoldadoresFromString = (raw?: string): string[] => {
  const cleaned = (raw || '').trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/\s*(?:\/|,|;|\+)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
};

export const formatSoldadoresLabel = (list: string[]): string => {
  const unique = Array.from(
    new Set(list.map((s) => s.trim()).filter(Boolean))
  );
  return unique.join(' / ');
};

export const getReportSoldadores = (
  data: Pick<ReportData, 'soldadorCuno' | 'soldadoresInvolucrados'>
): string[] => {
  if (Array.isArray(data.soldadoresInvolucrados)) {
    const cleaned = Array.from(
      new Set(data.soldadoresInvolucrados.map((s) => s.trim()).filter(Boolean))
    );
    if (cleaned.length > 0) return cleaned;
  }
  return parseSoldadoresFromString(data.soldadorCuno);
};

export const extractSoldadorCuno = (label: string): string => {
  const match = (label || '').match(/\(([^)]+)\)\s*$/);
  return match ? match[1].trim() : '';
};

export const extractSoldadorDisplayName = (label: string): string => {
  return (label || '').replace(/\s*\([^)]+\)\s*$/, '').trim() || label;
};

/**
 * Las unidades de soldadura siempre son números enteros:
 * parte decimal >= 0.4 redondea hacia arriba (ej: 1.4 -> 2, 1.3 -> 1).
 */
export const roundWeldUnits = (val: number): number => {
  if (!isFinite(val) || val <= 0) return 0;
  const whole = Math.floor(val + 1e-9);
  const frac = val - whole;
  return frac >= 0.4 - 1e-9 ? whole + 1 : whole;
};

export const formatWeldUnits = (val: number): string => {
  return String(roundWeldUnits(val));
};

export const parseSumatoriaLongMm = (raw?: string): number => {
  const cleaned = (raw || '')
    .replace(/mm/gi, '')
    .replace(/,/g, '.')
    .replace(/[^0-9.]/g, '')
    .trim();
  if (!cleaned) return 0;
  const num = parseFloat(cleaned);
  return isFinite(num) && num > 0 ? num : 0;
};

/**
 * Por cada 300 mm evaluados se computa 1 unidad de soldadura (entero con regla >= 0.4 -> arriba).
 * Si es > 0 y < 300 mm, igualmente se toma como 1 unidad.
 */
export const computeTotalUnidadesSoldadura = (longitudMm: number): number => {
  if (!isFinite(longitudMm) || longitudMm <= 0) return 0;
  return Math.max(1, roundWeldUnits(longitudMm / 300));
};

export const isReportCompletedForSoldadores = (report?: ReportData | null): boolean => {
  if (!report) return false;
  return Boolean(report.resultadoEnsayo);
};

export const getReportDefectRows = (
  report: ReportData
): Array<{ index: number; row: EnsayoRow }> => {
  if (!Array.isArray(report.tablaRegistro)) return [];
  const rows: Array<{ index: number; row: EnsayoRow }> = [];
  report.tablaRegistro.forEach((row, index) => {
    if (hasEnsayoRowData(row)) {
      rows.push({ index, row });
    }
  });
  return rows;
};

export const getReportEffectiveDate = (report?: ReportData): string => {
  if (!report) return '';
  const explicit = (report.fechaEvaluacion || report.fechaAprobacion || '').trim();
  if (explicit) return explicit;
  return new Date().toLocaleDateString('es-AR', {
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  });
};

export const parseDateToIso = (raw?: string): string => {
  const s = (raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${year}-${month}-${day}`;
  }
  return '';
};

export const formatIsoToShortDate = (iso?: string): string => {
  const m = (iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso || '';
  return `${m[3]}/${m[2]}/${m[1].slice(2)}`;
};

export interface CalculatedWelderAllocation {
  soldadorLabel: string;
  fecha: string;
  longitudAsignadaMm: number;
  shareUnidades: number;
  assignedErrors: number;
  aprobadasAuto: number;
  rechazadasAuto: number;
  aprobadas: number;
  rechazadas: number;
  isEdited: boolean;
  notas?: string;
}

export interface ReportSoldadoresBreakdown {
  isCompleted: boolean;
  longitudMm: number;
  totalUnidades: number;
  involvedWelders: string[];
  defectRows: Array<{ index: number; row: EnsayoRow }>;
  unassignedDefectIndices: number[];
  implicitRejectionUnassigned: boolean;
  defaultDate: string;
  allocations: CalculatedWelderAllocation[];
}

export const computeSoldadoresBreakdownForReport = (
  report: ReportData
): ReportSoldadoresBreakdown => {
  const isCompleted = isReportCompletedForSoldadores(report);
  const longitudMm = parseSumatoriaLongMm(report.sumatoriaLongitudSoldadura);
  const involvedWelders = getReportSoldadores(report);
  const defectRows = getReportDefectRows(report);
  const defaultDate = getReportEffectiveDate(report);

  const errorCounts = new Map<string, number>();
  for (const w of involvedWelders) errorCounts.set(w, 0);

  const unassignedDefectIndices: number[] = [];
  let implicitRejectionUnassigned = false;

  if (defectRows.length > 0) {
    for (const { index, row } of defectRows) {
      const assigned = (row.soldadorCuno || '').trim();
      if (assigned && involvedWelders.includes(assigned)) {
        errorCounts.set(assigned, (errorCounts.get(assigned) || 0) + 1);
      } else if (involvedWelders.length === 1) {
        const sole = involvedWelders[0];
        errorCounts.set(sole, (errorCounts.get(sole) || 0) + 1);
      } else {
        unassignedDefectIndices.push(index);
      }
    }
  } else if (report.resultadoEnsayo === 'RECHAZADO') {
    if (involvedWelders.length === 1) {
      const sole = involvedWelders[0];
      errorCounts.set(sole, 1);
    } else if (involvedWelders.length > 1) {
      implicitRejectionUnassigned = true;
    }
  }

  const count = involvedWelders.length;
  const longitudPorSoldadorExacta = count > 0 ? longitudMm / count : 0;
  const longitudAsignadaMm =
    count > 0 ? Math.round(longitudPorSoldadorExacta * 100) / 100 : 0;
  const shareUnidades =
    count > 0 ? computeTotalUnidadesSoldadura(longitudPorSoldadorExacta) : 0;
  const totalUnidades =
    count > 0 ? shareUnidades * count : computeTotalUnidadesSoldadura(longitudMm);
  const overrides = report.soldadoresUnidadesEditadas || {};

  const allocations: CalculatedWelderAllocation[] = involvedWelders.map((welder) => {
    const assignedErrors = errorCounts.get(welder) || 0;
    const rechazadasAuto = assignedErrors;
    const aprobadasAuto = Math.max(0, shareUnidades - rechazadasAuto);
    const override = overrides[welder];
    const isEdited = Boolean(override);

    return {
      soldadorLabel: welder,
      fecha: (override?.fecha || defaultDate).trim() || defaultDate,
      longitudAsignadaMm,
      shareUnidades,
      assignedErrors,
      aprobadasAuto,
      rechazadasAuto,
      aprobadas:
        override && typeof override.aprobadas === 'number' && isFinite(override.aprobadas)
          ? Math.max(0, roundWeldUnits(override.aprobadas))
          : aprobadasAuto,
      rechazadas:
        override && typeof override.rechazadas === 'number' && isFinite(override.rechazadas)
          ? Math.max(0, roundWeldUnits(override.rechazadas))
          : rechazadasAuto,
      isEdited,
      notas: override?.notas,
    };
  });

  return {
    isCompleted,
    longitudMm,
    totalUnidades,
    involvedWelders,
    defectRows,
    unassignedDefectIndices,
    implicitRejectionUnassigned,
    defaultDate,
    allocations,
  };
};

export interface SoldadorLedgerEntry {
  key: string;
  source: 'report' | 'manual';
  soldadorLabel: string;
  cuno: string;
  nombre: string;
  fecha: string;
  fechaIso: string;
  obraId?: string;
  obraNombre: string;
  caratulaId?: string;
  caratulaLetra?: string;
  piezaId?: string;
  identificacionPieza: string;
  ensayoNumero: string;
  dictamen?: ReportData['resultadoEnsayo'];
  longitudTotalPiezaMm: number;
  longitudAsignadaMm: number;
  totalUnidadesPieza: number;
  welderCountInPieza: number;
  assignedErrors: number;
  aprobadas: number;
  rechazadas: number;
  isEdited: boolean;
  isLockedReport: boolean;
  hasUnassignedErrors: boolean;
  notas?: string;
  manualRecord?: SoldadorManualRecord;
  piezaRef?: PiezaItem;
  caratulaRef?: CaratulaConfig;
  obraRef?: ObraItem;
}

export const buildSoldadoresLedgerEntries = (
  obras: ObraItem[],
  manualRecords: SoldadorManualRecord[]
): SoldadorLedgerEntry[] => {
  const entries: SoldadorLedgerEntry[] = [];

  for (const obra of obras) {
    for (const car of obra.caratulas) {
      for (const pieza of car.piezas) {
        const rd = pieza.reportData;
        if (!rd || !isReportCompletedForSoldadores(rd)) continue;

        const breakdown = computeSoldadoresBreakdownForReport(rd);
        const hasUnassignedErrors =
          breakdown.unassignedDefectIndices.length > 0 || breakdown.implicitRejectionUnassigned;
        const isLockedReport = isPiezaLocked(pieza);

        for (const alloc of breakdown.allocations) {
          entries.push({
            key: `rep:${obra.id}:${car.id}:${pieza.id}:${alloc.soldadorLabel}`,
            source: 'report',
            soldadorLabel: alloc.soldadorLabel,
            cuno: extractSoldadorCuno(alloc.soldadorLabel),
            nombre: extractSoldadorDisplayName(alloc.soldadorLabel),
            fecha: alloc.fecha,
            fechaIso: parseDateToIso(alloc.fecha),
            obraId: obra.id,
            obraNombre: obra.nombre,
            caratulaId: car.id,
            caratulaLetra: car.letra,
            piezaId: pieza.id,
            identificacionPieza: pieza.identificacion,
            ensayoNumero: rd.ensayoNumero || pieza.ensayoNumero || '',
            dictamen: rd.resultadoEnsayo,
            longitudTotalPiezaMm: breakdown.longitudMm,
            longitudAsignadaMm: alloc.longitudAsignadaMm,
            totalUnidadesPieza: breakdown.totalUnidades,
            welderCountInPieza: breakdown.involvedWelders.length,
            assignedErrors: alloc.assignedErrors,
            aprobadas: alloc.aprobadas,
            rechazadas: alloc.rechazadas,
            isEdited: alloc.isEdited,
            isLockedReport,
            hasUnassignedErrors,
            notas: alloc.notas,
            piezaRef: pieza,
            caratulaRef: car,
            obraRef: obra,
          });
        }
      }
    }
  }

  for (const mr of manualRecords) {
    entries.push({
      key: `man:${mr.id}`,
      source: 'manual',
      soldadorLabel: mr.soldadorLabel,
      cuno: extractSoldadorCuno(mr.soldadorLabel),
      nombre: extractSoldadorDisplayName(mr.soldadorLabel),
      fecha: mr.fecha,
      fechaIso: parseDateToIso(mr.fecha),
      obraNombre: mr.obraNombre || '-',
      caratulaLetra: mr.caratulaLetra,
      identificacionPieza: mr.identificacionPieza || '-',
      ensayoNumero: mr.ensayoNumero || '',
      longitudTotalPiezaMm: mr.longitudEvaluadaMm || 0,
      longitudAsignadaMm: mr.longitudEvaluadaMm || 0,
      totalUnidadesPieza: computeTotalUnidadesSoldadura(mr.longitudEvaluadaMm || 0),
      welderCountInPieza: 1,
      assignedErrors: mr.rechazadas,
      aprobadas: roundWeldUnits(mr.aprobadas),
      rechazadas: roundWeldUnits(mr.rechazadas),
      isEdited: true,
      isLockedReport: false,
      hasUnassignedErrors: false,
      notas: mr.notas,
      manualRecord: mr,
    });
  }

  entries.sort((a, b) => {
    if (a.fechaIso !== b.fechaIso) {
      if (!a.fechaIso) return 1;
      if (!b.fechaIso) return -1;
      return b.fechaIso.localeCompare(a.fechaIso);
    }
    return a.soldadorLabel.localeCompare(b.soldadorLabel);
  });

  return entries;
};

export const formatWelderAssignmentNotice = (
  allocations: Array<{
    soldadorLabel: string;
    aprobadas: number;
    rechazadas: number;
  }>
): string => {
  if (!allocations || allocations.length === 0) {
    return 'No hay soldadores seleccionados en este informe.';
  }

  const parts = allocations.map((a) => {
    const cuno = extractSoldadorCuno(a.soldadorLabel);
    const nombre = extractSoldadorDisplayName(a.soldadorLabel);
    const targetLabel = cuno ? `cuño ${cuno} (${nombre})` : nombre;
    const aprobStr = formatWeldUnits(a.aprobadas);
    const aprobUnitWord = a.aprobadas === 1 ? 'unidad de sold.' : 'unidades de sold.';

    if (a.rechazadas > 0) {
      const rechStr = formatWeldUnits(a.rechazadas);
      return `${aprobStr} aprob. y ${rechStr} rech. a ${targetLabel}`;
    }
    return `${aprobStr} ${aprobUnitWord} a ${targetLabel}`;
  });

  const joined =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;

  const startsSingular =
    allocations[0].aprobadas === 1 && allocations[0].rechazadas === 0;

  return `${startsSingular ? 'Se asignará' : 'Se asignarán'} ${joined}.`;
};





