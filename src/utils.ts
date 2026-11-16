import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  CaratulaConfig,
  DetailStatus,
  EnsayoRow,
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
    cordonesSoldaduraPC: caratula.cordonesSoldaduraPC,
    empalmeATope: caratula.empalmeATope,
    croquisPiezaTipo: caratula.croquisPiezaTipo,
    croquisCustomImage: caratula.croquisCustomImage ?? null,
    numeroDetalles: baseBlankReport.numeroDetalles,
    indicacionesNoRelevantes: '',
    resultadoEnsayo: '',
    showOkStampTabla1: false,
    showResponsableStamp: true,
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

  // Find header row with CARATULA and DESCRIPCION
  let headerRowIdx = -1;
  let carCol = 0;
  let descCol = 1;

  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const norm = rows[i].map(normalizeHeaderKey);
    const cIdx = norm.findIndex((h) => h === 'caratula' || h.startsWith('caratula'));
    const dIdx = norm.findIndex((h) => h.includes('descripcion') || h.includes('detalle'));
    if (cIdx !== -1 && dIdx !== -1) {
      headerRowIdx = i;
      carCol = cIdx;
      descCol = dIdx;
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

  // Collect carátulas & merge continuation description rows (e.g. "(HEB300)", "(W150*29,8)")
  const collected: Array<{ letra: string; descParts: string[] }> = [];
  const startDataIdx = headerRowIdx !== -1 ? headerRowIdx + 1 : 1;

  for (let i = startDataIdx; i < rows.length; i++) {
    const row = rows[i];
    const carRaw = (row[carCol] || '').trim().toUpperCase();
    const descRaw = (row[descCol] || '').trim();
    const carNorm = normalizeHeaderKey(carRaw);

    if (carNorm === 'desde' || carNorm === 'hasta') continue;

    if (carRaw && /^[A-Z0-9]{1,4}$/.test(carRaw)) {
      collected.push({
        letra: carRaw,
        descParts: descRaw ? [descRaw] : [],
      });
    } else if (!carRaw && descRaw && collected.length > 0) {
      collected[collected.length - 1].descParts.push(descRaw);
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

    return {
      id: `car-${Date.now()}-${idx}`,
      letra: item.letra,
      titulo,
      cordonesSoldaduraPC: isPC,
      empalmeATope: isEmpalme,
      croquisPiezaTipo: isEmpalme ? 'chapa_tope' : 'columna_laminada',
      croquisCustomImage: null,
      numeroDetalles: isEmpalme ? 2 : 4,
      piezas: [],
    };
  });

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
    caratulas,
  };
};
