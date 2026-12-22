import type { ProductType } from '../types';

// Margin target 20–50% (Finance yang tentukan per kategori)
const MARGIN: Record<ProductType, number> = {
  template: 0.50,
  tool:     0.40,
  asset:    0.30,
  ebook:    0.20,
};

/** Hitung harga awal oleh Finance. Founder bisa menimpa via manualPriceOverride. */
export function computePrice(baseCost: number, type: ProductType): number {
  const raw = baseCost * (1 + MARGIN[type]);
  // bulatkan ke bawah ke ratusan rupiah terdekat (rapi untuk katalog)
  return Math.floor(raw / 100) * 100;
}

/** Harga efektif yang tampil ke pembeli. */
export function effectivePrice(
  baseCost: number,
  type: ProductType,
  manualOverride: number | null
): number {
  return manualOverride ?? computePrice(baseCost, type);
}