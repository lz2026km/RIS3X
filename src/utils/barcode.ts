// [v3.0.6.19-3] Code128-B 条码 (纯 TS, 无新依赖): 模块宽度 + 静区 + 可读文本 → SVG。

const CODE128_PATTERNS: ReadonlyArray<string> = [
  "212222",
  "222122",
  "222221",
  "121223",
  "121322",
  "131222",
  "122213",
  "122312",
  "132212",
  "221213",
  "221312",
  "231212",
  "112232",
  "122132",
  "122231",
  "113222",
  "123122",
  "123221",
  "223211",
  "221132",
  "221231",
  "213212",
  "223112",
  "312131",
  "311222",
  "321122",
  "321221",
  "312212",
  "322112",
  "322211",
  "212123",
  "212321",
  "232121",
  "111323",
  "131123",
  "131321",
  "112313",
  "132113",
  "132311",
  "211313",
  "231113",
  "231311",
  "112133",
  "112331",
  "132131",
  "113123",
  "113321",
  "133121",
  "313121",
  "211331",
  "231131",
  "213113",
  "213311",
  "213131",
  "311123",
  "311321",
  "331121",
  "312113",
  "312311",
  "332111",
  "314111",
  "221411",
  "431111",
  "111224",
  "111422",
  "121124",
  "121421",
  "141122",
  "141221",
  "112214",
  "112412",
  "122114",
  "122411",
  "142112",
  "142211",
  "241211",
  "221114",
  "413111",
  "241112",
  "134111",
  "111242",
  "121142",
  "121241",
  "114212",
  "124112",
  "124211",
  "411212",
  "421112",
  "421211",
  "212141",
  "214121",
  "412121",
  "111143",
  "111341",
  "131141",
  "114113",
  "114311",
  "411113",
  "411311",
  "113141",
  "114131",
  "311141",
  "411131",
  "211412",
  "211214",
  "211232",
  "2331112",
];

const START_B = 104;
const STOP = 106;

export interface Code128BEncoding {
  ok: boolean;
  value: string;
  checksum: number;
  moduleCount: number;
  widths: ReadonlyArray<number>;
}

export function isCode128BEncodable(value: string): boolean {
  if (!value) return false;
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 32 || code > 126) return false;
  }
  return true;
}

export function encodeCode128B(value: string): Code128BEncoding {
  if (!isCode128BEncodable(value)) {
    return {
      ok: false,
      value,
      checksum: -1,
      moduleCount: 0,
      widths: [],
    };
  }
  const chars = Array.from(value);
  const dataValues = chars.map((ch) => (ch.codePointAt(0) ?? 0) - 32);
  let checksum = START_B;
  dataValues.forEach((code, index) => {
    checksum += code * (index + 1);
  });
  checksum %= 103;
  const symbolValues = [START_B, ...dataValues, checksum, STOP];
  const widths: number[] = [];
  for (const symbol of symbolValues) {
    const pattern = CODE128_PATTERNS[symbol] ?? "";
    for (const digit of pattern) widths.push(Number(digit));
  }
  return {
    ok: true,
    value,
    checksum,
    moduleCount: widths.reduce((sum, w) => sum + w, 0),
    widths,
  };
}

export interface BarcodeSvgOptions {
  moduleWidth?: number;
  height?: number;
  quietZone?: number;
  showText?: boolean;
  fontSize?: number;
}

const escapeXml = (value: string): string =>
  value.replace(
    /[<>&"']/g,
    (ch) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch] ?? ch,
  );

export function code128BToSvg(
  value: string,
  options: BarcodeSvgOptions = {},
): string {
  const encoded = encodeCode128B(value);
  if (!encoded.ok) return "";
  const moduleWidth = options.moduleWidth ?? 2;
  const barHeight = options.height ?? 56;
  const quietZone = options.quietZone ?? 10;
  const showText = options.showText ?? true;
  const fontSize = options.fontSize ?? 14;
  const textHeight = showText ? fontSize + 6 : 0;
  const width = (encoded.moduleCount + quietZone * 2) * moduleWidth;
  const height = barHeight + textHeight;
  const bars: string[] = [];
  let x = quietZone * moduleWidth;
  encoded.widths.forEach((w, index) => {
    const barWidth = w * moduleWidth;
    if (index % 2 === 0) {
      bars.push(
        `<rect x="${x}" y="0" width="${barWidth}" height="${barHeight}" />`,
      );
    }
    x += barWidth;
  });
  const text = showText
    ? `<text x="${width / 2}" y="${barHeight + fontSize}" text-anchor="middle" font-family="'Courier New', monospace" font-size="${fontSize}" letter-spacing="2">${escapeXml(value)}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(value)}" shape-rendering="crispEdges" fill="rgb(17, 24, 39)">${bars.join("")}${text}</svg>`;
}

export function barcodeSvgToDataUrl(svg: string): string {
  if (!svg) return "";
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default code128BToSvg;
