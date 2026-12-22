// Model data — mencerminkan semua keputusan yang sudah kita kunci.

export type ProductType = 'template' | 'asset' | 'tool' | 'ebook';
export type BizModel    = 'once' | 'subscription' | 'freemium';
export type QCStatus    = 'PENDING' | 'LOLOS' | 'REVISI' | 'DITOLAK';
export type PayMethod   = 'paypal' | 'mandiri';
export type PayStatus   = 'pending' | 'verified' | 'rejected';

export interface Product {
  id: string;
  name: string;
  type: ProductType;
  model: BizModel;
  baseCost: number;        // modal dasar untuk hitung margin
  price: number;           // harga final hasil Finance
  manualPriceOverride: number | null; // <= Founder bisa ubah kapan saja
  qcScore: number | null;  // 0..100
  qcStatus: QCStatus;
  revisionCount: number;   // max 3
  releaseReady: boolean;   // "teruji, tidak ada kendala hingga release"
  status: 'draft' | 'live' | 'archived';
}

export interface QCLog {
  productId: string;
  round: number;           // 1..3
  score: number;
  verdict: QCStatus;
  notes: string;           // detail pengecekan ketat
}

export interface Transaction {
  id: string;
  productId: string;
  buyer: string;
  amount: number;
  method: PayMethod;
  status: PayStatus;       // mandiri: butuh verifikasi bukti transfer
}

export interface FounderEscalation {
  id: string;
  kind: 'price' | 'qc' | 'payment' | 'strategy';
  message: string;
  resolved: boolean;
}