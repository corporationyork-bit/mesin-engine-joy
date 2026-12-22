// ============ STATE ============
let DATA = {
  saldo: 0,
  produkLive: 0,
  butuhKeputusan: 0,
  eskalasi: [],
  qc: [],
  keuangan: [],
};

const fmt = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');

// ============ FETCH DARI SUPABASE ============
async function loadDashboard() {
  try {
    const res = await fetch('/api/dashboard');
    if (!res.ok) throw new Error('API error');
    DATA = await res.json();
    renderAll();
  } catch (err) {
    console.error('Gagal load dashboard:', err);
    document.getElementById('mSaldo').textContent = 'Error';
  }
}

// ============ RENDER ============
function renderAll() {
  renderMetrics();
  renderNotif();
  renderEskalasi();
  renderQC();
  renderKeuangan();
}

function renderMetrics() {
  document.getElementById('mSaldo').textContent = fmt(DATA.saldo);
  document.getElementById('mProduk').textContent = DATA.produkLive;
  document.getElementById('mKeputusan').textContent = DATA.butuhKeputusan;
}

function renderNotif() {
  const list = document.getElementById('notifList');
  const notifs = [
    ...DATA.keuangan.map(k => ({
      type: 'money',
      text: `Produk "${k.product}" terjual — ${fmt(k.amount)} masuk (${k.method}).`,
      time: k.time,
      read: k.status === 'verified',
    })),
    ...DATA.eskalasi.map(e => ({
      type: 'escalation',
      text: `Direktur butuh keputusan: ${e.message}`,
      time: relativeTime(e.created_at),
      read: false,
    })),
  ];

  const unread = notifs.filter(n => !n.read).length;
  document.getElementById('bellDot').hidden = unread === 0;

  if (notifs.length === 0) {
    list.innerHTML = '<li class="notif-item">Tidak ada notifikasi.</li>';
    return;
  }
  list.innerHTML = notifs.map(n => `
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
        <span class="item-title">${e.kind.toUpperCase()}: ${e.message}</span>
        <span class="tag warn">Butuh keputusan</span>
      </div>
      <div class="item-meta">${relativeTime(e.created_at)}</div>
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
  if (DATA.qc.length === 0) {
    list.innerHTML = '<li class="empty">Belum ada produk di-QC.</li>';
    return;
  }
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
  if (DATA.keuangan.length === 0) {
    list.innerHTML = '<li class="empty">Belum ada transaksi.</li>';
    return;
  }
  list.innerHTML = DATA.keuangan.map(k => `
    <li>
      <div class="item-head">
        <span class="item-title">${k.product}</span>
        <span style="color:var(--pass);font-weight:600">+${fmt(k.amount)}</span>
      </div>
      <div class="item-meta">${k.method} · ${k.status} · ${k.time}</div>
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
  notifPanel.hidden = true;
});

document.addEventListener('click', (e) => {
  if (!notifPanel.contains(e.target) && !bellBtn.contains(e.target)) {
    notifPanel.hidden = true;
  }
});

async function handleEskalasi(id, action) {
  try {
    const res = await fetch(`/api/escalations/${id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) throw new Error('Gagal');
    alert(`Eskalasi ${action} — tersimpan ke database.`);
    await loadDashboard(); // refresh
  } catch (err) {
    alert('Gagal menyimpan: ' + err.message);
  }
}

// Helper
function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const menit = Math.floor(diff / 60000);
  if (menit < 1) return 'baru saja';
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.floor(jam / 24);
  return `${hari} hari lalu`;
}

// ============ INIT ============
loadDashboard();
