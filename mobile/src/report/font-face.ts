/** Встраивание шрифта отчёта в HTML (чистые функции — их проверяют тесты). */

export interface ReportFonts {
  regular: Uint8Array;
  bold: Uint8Array;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Байты → base64 (без btoa: работает одинаково на iPhone и в браузере). */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += B64[a >> 2] + B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : B64[c & 63];
  }
  return out;
}

/** Встроить шрифт в HTML отчёта (@font-face Manrope 400 и 700) — перед </style>. */
export function withReportFonts(html: string, fonts: ReportFonts): string {
  const face = (bytes: Uint8Array, weight: number) =>
    `@font-face { font-family: Manrope; font-weight: ${weight}; font-style: normal; src: url(data:font/ttf;base64,${toBase64(bytes)}) format('truetype'); }`;
  return html.replace('</style>', `${face(fonts.regular, 400)}${face(fonts.bold, 700)}</style>`);
}
