export type Pin = { latitude: number; longitude: number };
export function hostelKey(value: string) {
  return value
    .normalize("NFKC")
    .toUpperCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
}
export function metres(a: Pin, b: Pin) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.latitude - b.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((a.longitude - b.longitude) * rad) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.min(1, Math.sqrt(h))));
}
