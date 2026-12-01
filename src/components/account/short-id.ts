/** Kurze, gut lesbare Bestellnummer für das Kundenkonto, z. B. "#A1B2C3D4". */
export function shortId(id: string): string {
  return `#${id.slice(-8).toUpperCase()}`;
}
