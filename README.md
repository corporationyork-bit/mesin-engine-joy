# 🏢 JOY CORPORATION — Kantor Digital Produk Digital

> Founder memantau & memutuskan. Direktur (otomatis) + divisi bekerja 24/7.
> Tema: **dark matte** — tanpa neon, tanpa glow.

## Aturan Kunci
| Aspek | Kebijakan |
|-------|-----------|
| Produk | Campuran (template/asset/tool/ebook) — uji pasar |
| Pembayaran | PayPal (otomatis) + Mandiri 1180013000012 (verifikasi bukti) |
| Harga | Finance (margin 20–50%). Founder ubah kapan saja |
| QC | Lolos otomatis jika skor ≥ 85/100 DAN teruji |
| Revisi QC | Maksimal 3×, lalu DITOLAK |
| Notifikasi | Hanya lewat dashboard (lonceng, titik amber, tanpa glow) |

## Stack
Cloudflare Workers + Hono · Supabase (Tahap 2) · HTML + CSS (dark matte)

## 🚀 Menjalankan
```bash
npm install
npm run gen-icons     # buat ikon dari public/assets/logo.png
npm run dev           # http://localhost:8787
npm run deploy        # push ke Cloudflare Workers
```

## 🔐 Keamanan
`SUPABASE_SERVICE_ROLE_KEY` jangan di-commit — pakai `wrangler secret put`.

## 🗺️ Roadmap
- [x] Tahap 1 — fondasi repo siap GitHub
- [ ] Tahap 2 — Supabase (migrations + query)
- [ ] Tahap 3 — checkout hybrid + dashboard interaktif

## Monetisasi
Toko menjual produk yang berstatus `live`. Checkout menerima Mandiri dan PayPal, lalu membuat transaksi `pending`.

1. Jalankan migration: `supabase db push`.
2. Ubah rekening dan nama penerima Mandiri di `public/js/checkout.js`.
3. Ubah URL PayPal di `public/js/checkout.js`.
4. Pastikan produk memiliki `status=live`, `price`, dan `name/title`.
5. Founder atau tim memeriksa bukti/referensi lalu mengubah status pesanan menjadi `verified`.
