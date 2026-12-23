export function getDefaultWindowing(modality: string): {
  ww: number;
  wc: number;
} {
  switch (modality.toUpperCase()) {
    case "CT":
      return { ww: 400, wc: 40 };
    case "MR":
      return { ww: 600, wc: 300 };
    case "US":
      return { ww: 256, wc: 128 };
    case "XA":
      return { ww: 512, wc: 256 };
    case "CR":
    case "DR":
      return { ww: 2000, wc: 200 };
    case "MG":
      return { ww: 500, wc: 250 };
    default:
      return { ww: 400, wc: 40 };
  }
}
