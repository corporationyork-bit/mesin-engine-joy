// ============ KONFIGURASI ============
const SB_URL = "https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const HDR = { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY, "Content-Type": "application/json" };
const GEMINI_API_KEY = "TEMPEL_API_KEY_GEMINI_KAMU_DISINI"; // <--- GANTI INI DENGAN API KEY GOOGLE AI STUDIO KAMU
const FOUNDER_PIN = "1234"; // PIN untuk hapus produk

let DATA = { saldo: 0, produkLive: 0, eskalasi: [], pendingTx: [], products: [], logs: [], chats: [] };
const fmt = n => "Rp " + Number(n).toLocaleString("id-ID");
const rel = iso => { const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000); if (m < 1) return "baru saja"; if (m < 60) return m + "m lalu"; const h = Math.floor(m / 60); if (h < 24) return h + "j lalu"; return Math.floor(h / 24) + "h lalu"; };

// ============ LOAD DATA ============
async function loadDashboard() {
  const [p, tv, ta, es, pt, prod, log, chat] = await Promise.all([
    fetch(`${SB_URL}/rest/v1/products?select=*`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=amount&status=eq.verified`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&order=created_at.desc&limit=10`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/escalations?select=*&resolved=eq.false`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&status=eq.pending`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/submissions?select=*&order=created_at.desc`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/activity_logs?select=*&order=created_at.desc&limit=6`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/director_chat?select=*&order=created_at.asc`, { headers: HDR }).then(r => r.json()),
  ]);
  DATA.saldo = (tv || []).reduce((s, t) => s + Number(t.amount), 0);
  DATA.produkLive = (p || []).filter(x => x.status === "live").length;
  DATA.eskalasi = es || []; DATA.pendingTx = pt || []; DATA.products = prod || []; DATA.logs = log || []; DATA.chats = chat || [];
  renderAll();
}

function renderAll() {
  renderMetrics(); renderProgres(); renderDanaMasuk(); renderProduk(); renderLog(); renderChat(); renderEskalasi();
}

function renderMetrics() {
  document.getElementById("mSaldo").textContent = fmt(DATA.saldo);
  document.getElementById("mProduk").textContent = DATA.produkLive;
  const target = 3;
  document.getElementById("mTarget").textContent = `${DATA.products.filter(p => p.status === 'LIVE').length}/${target}`;
}

function renderProgres() {
  const total = DATA.products.length;
  const live = DATA.products.filter(p => p.status === 'LIVE').length;
  const pct = total ? Math.round((live / total) * 100) : 0;
  document.getElementById("tagProgres").textContent = `${pct}%`;
  document.getElementById("progFill").style.width = `${pct}%`;
}

function renderDanaMasuk() {
  const list = document.getElementById("listDana");
  document.getElementById("tagDana").textContent = DATA.pendingTx.length;
  if (!DATA.pendingTx.length) { list.innerHTML = '<li class="empty">Tidak ada dana menunggu.</li>'; return; }
  list.innerHTML = DATA.pendingTx.map(t => `<li><div class="item-head"><span class="item-title">${t.products?.name || "?"} — ${fmt(t.amount)}</span><span class="tag warn">Menunggu</span></div><div class="item-meta">${t.buyer_name || "anonim"} · ${t.method}</div><button class="btn primary" onclick="confirmDana('${t.id}')">Konfirmasi Dana Masuk</button></li>`).join("");
}

function renderProduk() {
  const list = document.getElementById("listProduk");
  document.getElementById("tagProduk").textContent = DATA.products.length;
  if (!DATA.products.length) { list.innerHTML = '<li class="empty">Belum ada produk.</li>'; return; }
  list.innerHTML = DATA.products.map(p => `<li><div class="item-head"><span class="item-title">${p.title}</span><span class="badge ${p.status === 'LIVE' ? 'pass' : 'warn'}">${p.status}</span></div><div class="item-meta">${p.product_type} · Skor: ${p.qc_score || '-'}</div><div class="item-actions"><a href="${p.pdf_url}" target="_blank" class="btn primary">⬇ Download</a><button class="btn danger" onclick="hapusProduk('${p.id}','${p.title.replace(/'/g, "\\'")}')">🗑 Hapus</button></div></li>`).join("");
}

function renderLog() {
  const list = document.getElementById("listLog");
  if (!DATA.logs.length) { list.innerHTML = '<li class="empty">Belum ada aktivitas.</li>'; return; }
  list.innerHTML = DATA.logs.map(l => `<li><div class="item-head"><span class="item-title">${l.action}</span><span class="tag">${rel(l.created_at)}</span></div><div class="item-meta">${l.details || ''}</div></li>`).join("");
}

function renderChat() {
  const box = document.getElementById("chatMessages");
  box.innerHTML = DATA.chats.map(c => `<div class="chat-bubble ${c.sender}">${c.message || ''}${c.file_url ? `<br><a href="${c.file_url}" target="_blank">📎 ${c.file_name}</a>` : ''}<span class="time">${rel(c.created_at)}</span></div>`).join("");
  box.scrollTop = box.scrollHeight;
}

function renderEskalasi() {
  const list = document.getElementById("listEskalasi");
  document.getElementById("tagEskalasi").textContent = DATA.eskalasi.length;
  if (!DATA.eskalasi.length) { list.innerHTML = '<li class="empty">Belum ada eskalasi.</li>'; return; }
  list.innerHTML = DATA.eskalasi.map(e => `<li><div class="item-head"><span class="item-title">${e.kind}: ${e.message}</span><span class="tag warn">Butuh keputusan</span></div><div class="item-actions"><button class="btn primary" onclick="handleEskalasi('${e.id}','setuju')">Setujui</button><button class="btn" onclick="handleEskalasi('${e.id}','tolak')">Tolak</button></div></li>`).join("");
}

// ============ AKSI ============
async function addLog(action, details) {
  await fetch(`${SB_URL}/rest/v1/activity_logs`, { method: "POST", headers: { ...HDR, "Prefer": "return=minimal" }, body: JSON.stringify({ action, details }) });
}
async function clearLogs() {
  if (!confirm("Hapus semua log aktivitas?")) return;
  await fetch(`${SB_URL}/rest/v1/activity_logs`, { method: "DELETE", headers: HDR });
  DATA.logs = []; renderLog(); addLog("Log dihapus", "Founder membersihkan log");
}
async function clearChat() {
  if (!confirm("Hapus semua chat dengan Direktur?")) return;
  await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "DELETE", headers: HDR });
  DATA.chats = []; renderChat(); addLog("Chat dihapus", "Founder membersihkan chat");
}
async function confirmDana(id) {
  await fetch(`${SB_URL}/rest/v1/transactions?id=eq.${id}`, { method: "PATCH", headers: HDR, body: JSON.stringify({ status: "verified" }) });
  alert("Dana dicatat Keuangan."); loadDashboard();
}
async function hapusProduk(id, title) {
  const pin = prompt(`PIN Founder untuk hapus "${title}":`);
  if (pin !== FOUNDER_PIN) { alert("PIN salah."); return; }
  if (!confirm(`Hapus "${title}"?`)) return;
  await fetch(`${SB_URL}/rest/v1/submissions?id=eq.${id}`, { method: "DELETE", headers: HDR });
  alert("Produk dihapus."); loadDashboard();
}
async function handleEskalasi(id, action) {
  await fetch(`${SB_URL}/rest/v1/escalations?id=eq.${id}`, { method: "PATCH", headers: HDR, body: JSON.stringify({ resolved: true }) });
  alert(`Eskalasi ${action}.`); loadDashboard();
}

// ============ CHAT & AI DIREKTUR ============
async function sendChat() {
  const input = document.getElementById("chatInput");
  const msg = input.value.trim();
  if (!msg) return;

  await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "POST", headers: { ...HDR, "Prefer": "return=minimal" }, body: JSON.stringify({ sender: "founder", message: msg }) });
  input.value = "";
  loadDashboard();

  if (!GEMINI_API_KEY || GEMINI_API_KEY.includes("TEMPEL")) {
    setTimeout(async () => {
      await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "POST", headers: { ...HDR, "Prefer": "return=minimal" }, body: JSON.stringify({ sender: "director", message: "API Key Gemini belum diatur. Silakan update di app.js." }) });
      loadDashboard();
    }, 1000);
    return;
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Kamu adalah Direktur JOY CORPORATION, asisten pribadi Founder (Ade). Tugasmu: Membantu manajemen produksi produk digital, QC, strategi harga, dan motivasi. Gaya bicara: Profesional, tegas, singkat, padat, dan solutif. Gunakan bahasa Indonesia.\n\nPesan dari Founder: "${msg}"` }] }]
      })
    });
    const data = await response.json();
    const aiReply = data.candidates?.[0]?.content?.parts?.[0]?.text || "Maaf, sistem sedang gangguan.";
    await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "POST", headers: { ...HDR, "Prefer": "return=minimal" }, body: JSON.stringify({ sender: "director", message: aiReply }) });
    loadDashboard();
  } catch (error) {
    console.error("AI Error:", error);
    alert("Gagal menghubungi Direktur AI.");
  }
}

async function sendChatFile() {
  const f = document.getElementById("chatFile").files[0]; if (!f) return;
  const r = await fetch(`${SB_URL}/storage/v1/object/chat_files/${Date.now()}_${f.name}`, { method: "POST", headers: { apikey: SB_KEY, Authorization: "Bearer " + SB_KEY }, body: f });
  if (r.ok) {
    const url = `${SB_URL}/storage/v1/object/public/chat_files/${Date.now()}_${f.name}`;
    await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "POST", headers: { ...HDR, "Prefer": "return=minimal" }, body: JSON.stringify({ sender: "founder", message: "File terkirim", file_url: url, file_name: f.name }) });
    loadDashboard();
  }
}

let recognition = null;
function toggleVoice() {
  const btn = document.getElementById("btnVoice");
  if (!recognition) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Browser tidak support voice."); return; }
    recognition = new SR(); recognition.lang = "id-ID"; recognition.continuous = false;
    recognition.onresult = (e) => { document.getElementById("chatInput").value += e.results[0][0].transcript + " "; };
    recognition.onend = () => btn.classList.remove("recording");
  }
  if (btn.classList.contains("recording")) { recognition.stop(); }
  else { recognition.start(); btn.classList.add("recording"); }
}

// ============ INIT ============
const bellBtn = document.getElementById("bellBtn"), notifPanel = document.getElementById("notifPanel");
bellBtn.addEventListener("click", () => notifPanel.hidden = !notifPanel.hidden);
document.getElementById("markAllRead").addEventListener("click", () => notifPanel.hidden = true);
document.addEventListener("click", e => { if (!notifPanel.contains(e.target) && !bellBtn.contains(e.target)) notifPanel.hidden = true; });

loadDashboard();
