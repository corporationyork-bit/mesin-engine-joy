import type { QCLog, QCStatus } from '../types';

export const QC_THRESHOLD = 85;   // skor minimal lolos
export const MAX_REVISION = 3;    // batas revisi

/**
 * Aturan QC (sesuai keputusan Ade):
 *  - LOLOS otomatis jika skor >= 85 DAN releaseReady (teruji, tanpa kendala).
 *  - REVISI jika skor < 85 dan masih punya jatah revisi (< 3x).
 *  - DITOLAK jika sudah 3x revisi tapi belum lolos.
 */
export function runQC(
  score: number,
  revisionCount: number,
  releaseReady: boolean,
  notes = ''
): QCLog {
  let verdict: QCStatus;

  if (score >= QC_THRESHOLD && releaseReady) {
    verdict = 'LOLOS';
  } else if (revisionCount >= MAX_REVISION) {
    verdict = 'DITOLAK';
  } else {
    verdict = 'REVISI';
  }

  return {
    productId: '',           // diisi pemanggil
    round: revisionCount + 1,
    score,
    verdict,
    notes: verdict === 'REVISI'
      ? `Skor ${score}/100 (< ${QC_THRESHOLD}). Perbaiki: ${notes || 'lihat checklist teknis'}`
      : notes,
  };
}