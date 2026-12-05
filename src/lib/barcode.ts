/**
 * Generador de códigos de barras Code 128 (subconjunto B).
 *
 * Antes las etiquetas dibujaban una barra por carácter con un ancho/alto
 * derivado de charCodeAt(): se veía como un código de barras pero no lo era,
 * así que ninguna pistola lectora podía decodificarlo.
 *
 * Code 128B cubre ASCII 32-126 (mayúsculas, minúsculas, dígitos, guiones),
 * que es justo lo que usan los SKU, y es denso: cabe en etiquetas chicas.
 */

// Tabla estándar Code 128: cada entrada son los anchos de
// barra/espacio/barra/espacio/barra/espacio en módulos.
const PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_B = 104;
const STOP = 106;

/** Quita lo que Code 128B no puede representar (fuera de ASCII 32-126). */
export function sanitizeForBarcode(value: string): string {
  return (value || '')
    .split('')
    .filter(ch => {
      const c = ch.charCodeAt(0);
      return c >= 32 && c <= 126;
    })
    .join('');
}

/**
 * Devuelve la secuencia de anchos (en módulos) alternando barra/espacio,
 * empezando siempre por barra.
 */
export function code128Modules(value: string): number[] {
  const text = sanitizeForBarcode(value);
  if (!text) return [];

  const codes = [START_B];
  for (const ch of text) {
    codes.push(ch.charCodeAt(0) - 32);
  }

  // Checksum: start + suma(posición * valor), módulo 103
  let sum = START_B;
  for (let i = 1; i < codes.length; i++) {
    sum += i * codes[i];
  }
  codes.push(sum % 103);
  codes.push(STOP);

  const widths: number[] = [];
  for (const code of codes) {
    for (const digit of PATTERNS[code]) {
      widths.push(parseInt(digit, 10));
    }
  }
  return widths;
}

/** Total de módulos que ocupa el código, incluidas las zonas mudas. */
export function code128TotalModules(value: string): number {
  const widths = code128Modules(value);
  if (widths.length === 0) return 0;
  return widths.reduce((a, b) => a + b, 0) + 20;
}

export interface BarcodeOptions {
  /** Ancho de un módulo en px. 2 es lo recomendado para imprimir. */
  moduleWidth?: number;
  /** Alto de las barras en px. */
  height?: number;
  /** Mostrar el texto legible debajo. */
  displayValue?: boolean;
  /** Tamaño de la fuente del texto legible, en px. */
  fontSize?: number;
  /**
   * Ancho máximo disponible en px. Si el código no cabe, se encoge el módulo
   * para que entre. Evita que un SKU largo se salga de la etiqueta.
   */
  maxWidth?: number;
}

/** 1 mm en px CSS (96 dpi). Para calcular el espacio real de una etiqueta. */
export const MM = 96 / 25.4;

/**
 * Ancho de módulo, en mm, por debajo del cual una pistola común ya no lee
 * con fiabilidad. Sirve para avisar, no bloquea la impresión.
 */
export const MIN_MODULE_MM = 0.19;

/**
 * Devuelve un SVG (como cadena) con el código de barras Code 128B del valor.
 * Sirve igual en pantalla y al imprimir.
 */
export function code128SVG(value: string, options: BarcodeOptions = {}): string {
  const {
    moduleWidth = 2,
    height = 50,
    displayValue = true,
    fontSize = 12,
    maxWidth,
  } = options;

  const text = sanitizeForBarcode(value);
  const widths = code128Modules(text);
  if (widths.length === 0) return '';

  // Zona muda obligatoria a cada lado: mínimo 10 módulos.
  const QUIET = 10;
  const totalModules = widths.reduce((a, b) => a + b, 0) + QUIET * 2;

  // Si no cabe en el espacio disponible, encoger el módulo hasta que entre.
  let unit = moduleWidth;
  if (maxWidth && totalModules * unit > maxWidth) {
    unit = maxWidth / totalModules;
  }

  const svgWidth = totalModules * unit;
  const textHeight = displayValue ? fontSize + 4 : 0;
  const svgHeight = height + textHeight;

  let x = QUIET * unit;
  let rects = '';
  widths.forEach((w, i) => {
    const barWidth = w * unit;
    // Los índices pares son barras; los impares, espacios.
    if (i % 2 === 0) {
      rects += `<rect x="${x}" y="0" width="${barWidth}" height="${height}" fill="#000"/>`;
    }
    x += barWidth;
  });

  const label = displayValue
    ? `<text x="${svgWidth / 2}" y="${svgHeight - 2}" text-anchor="middle" font-family="monospace" font-size="${fontSize}" fill="#000">${escapeXml(text)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" shape-rendering="crispEdges" style="max-width:100%;height:auto;background:#fff">${rects}${label}</svg>`;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
