// ============ DATA DUMMY (nanti diganti Supabase) ============
const DATA = {
  saldo: 12750000,
  produkLive: 8,
  notifikasi: [
    { id: 1, type: 'money', text: 'Produk "Template Landing Page SaaS" terjual — Rp 450.000 masuk ke keuangan.', time: '2 menit lalu', read: false },
    { id: 2, type: 'qc', text: 'QC: "Preset Lightroom Urban" lolos dengan skor 92/100. Otomatis masuk katalog.', time: '15 menit lalu', read: false },
    { id: 3, type: 'escalation', text: 'Direktur butuh keputusan: Agensi "Pixel Studio" minta refund Rp 1.200.000. Alasan: file tidak sesuai preview.', time: '1 jam lalu', read: false },
    { id: 4, type: 'report', text: 'Laporan harian siap ditinjau: 12 penjualan, 3 produk baru, 1 eskalasi.', time: '8 jam lalu', read: true },
  ],
  eskalasi: [
    { id: 'e1', title: 'Refund Agensi Pixel Studio', meta: 'Rp 1.200.000 · 1 jam lalu', kind: 'payment' },
  ],
  qc: [
    { name: 'Preset Lightroom Urban', score: 92, status: 'LOLOS' },
    { name: 'Template Dashboard Admin', score: 78, status: 'REVISI' },
    { name: 'E-book SEO 2026', score: 45, status: 'DITOLAK' },
  ],
  keuangan: [
    { product: 'Template Landing Page SaaS', amount: 450000, method: 'PayPal', time: '2 menit lalu' },
    { product: 'Icon Pack Minimalist', amount: 180000, method: 'Mandiri', time: '3 jam lalu' },
    { product: 'Plugin WordPress SEO', amount: 320000, method: 'PayPal', time: '1 hari lalu' },
  ],
};

// ============ RENDER ============
const fmt = (n) => 'Rp ' + n.toLocaleString('id-ID');

function renderMetrics() {
  document.getElementById('mSaldo').textContent = fmt(DATA.saldo);
  document.getElementById('mProduk').textContent = DATA.produkLive;
  const belumDibaca = DATA.notifikasi.filter(n => !n.read && n.type === 'escalation').length;
  document.getElementById('mKeputusan').textContent = belumDibaca + DATA.eskalasi.length;
}

function renderNotif() {
  const list = document.getElementById('notifList');
  const unread = DATA.notifikasi.filter(n => !n.read).length;
  document.getElementById('bellDot').hidden = unread === 0;

  if (DATA.notifikasi.length === 0) {
    list.innerHTML = '<li class="empty">Tidak ada notifikasi.</li>';
    return;
  }
  list.innerHTML = DATA.notifikasi.map(n => `
    <li class="notif-item" style="${n.read ? 'opacity:0.6' : ''}">
      <div>${n.text}</div>
      <div class="time">${n.time}</div>
    </li>
  `).join('');
}

function renderEskalasi() {
  const list = document.getElementById('listEskalasi');
  document.getElementById('tagEskalasi').textContent = `${DATA.eskalasi.length} butuh keputusan`;

  if (DATA.eskalasi.length === 0) {
    list.innerHTML = '<li class="empty">Belum ada keputusan yang butuh Anda.</li>';
    return;
  }
  list.innerHTML = DATA.eskalasi.map(e => `
    <li>
      <div class="item-head">
        <span class="item-title">${e.title}</span>
        <span class="tag warn">Butuh keputusan</span>
      </div>
      <div class="item-meta">${e.meta}</div>
      <div class="item-actions">
        <button class="btn primary" onclick="handleEskalasi('${e.id}', 'setuju')">Setujui</button>
        <button class="btn" onclick="handleEskalasi('${e.id}', 'tolak')">Tolak</button>
        <button class="btn" onclick="handleEskalasi('${e.id}', 'tanya')">Minta Penjelasan</button>
      </div>
    </li>
  `).join('');
}

function renderQC() {
  const list = document.getElementById('listQC');
  list.innerHTML = DATA.qc.map(q => {
    const cls = q.status === 'LOLOS' ? 'pass' : q.status === 'REVISI' ? 'warn' : 'fail';
    return `
      <li>
        <div class="item-head">
          <span class="item-title">${q.name}</span>
          <span class="badge ${cls}">${q.status}</span>
        </div>
        <div class="item-meta">Skor: ${q.score}/100</div>
      </li>
    `;
  }).join('');
}

function renderKeuangan() {
  const list = document.getElementById('listKeuangan');
  list.innerHTML = DATA.keuangan.map(k => `
    <li>
      <div class="item-head">
        <span class="item-title">${k.product}</span>
        <span style="color:var(--pass);font-weight:600">+${fmt(k.amount)}</span>
      </div>
      <div class="item-meta">${k.method} · ${k.time}</div>
    </li>
  `).join('');
}

// ============ INTERAKSI ============
const bellBtn = document.getElementById('bellBtn');
const notifPanel = document.getElementById('notifPanel');

bellBtn.addEventListener('click', () => {
  notifPanel.hidden = !notifPanel.hidden;
});

document.getElementById('markAllRead').addEventListener('click', () => {
  DATA.notifikasi.forEach(n => n.read = true);
  renderNotif();
  renderMetrics();
});

document.addEventListener('click', (e) => {
  if (!notifPanel.contains(e.target) && !bellBtn.contains(e.target)) {
    notifPanel.hidden = true;
  }
});

function handleEskalasi(id, action) {
  const labels = { setuju: 'Disetujui', tolak: 'Ditolak', tanya: 'Permintaan penjelasan dikirim' };
  alert(`${labels[action]} — (Tahap 2: akan tersimpan ke Supabase)`);
  DATA.eskalasi = DATA.eskalasi.filter(e => e.id !== id);
  renderEskalasi();
  renderMetrics();
}

// ============ INIT ============
renderMetrics();
renderNotif();
renderEskalasi();
renderQC();
renderKeuangan();
