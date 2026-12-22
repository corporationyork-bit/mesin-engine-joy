const SB_URL = "https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const HDR = { apikey: SB_KEY, Authorization: "Bearer ", "Content-Type": "application/json" };
const GEMINI_API_KEY = "TEMPEL_API_KEY_GEMINI_KAMU_DISINI"; 

let DATA = { saldo:0, produkLive:0, eskalasi:[], pendingTx:[], products:[], logs:[], chats:[], team:[], settings:{} };
let CURRENT_USER = null;
let USER_ROLE = null;
let FOUNDER_PIN = "1234";

const fmt = n => "Rp " + Number(n).toLocaleString("id-ID");
const rel = iso => { const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000); if (m < 1) return "baru saja"; if (m < 60) return m + "m lalu"; const h = Math.floor(m / 60); if (h < 24) return h + "j lalu"; return Math.floor(h / 24) + "h lalu"; };

// ============ AUTH & INIT ============
async function checkAuth() {
  const token = localStorage.getItem("joy_token");
  if (!token) { showLogin(); return; }
  HDR.Authorization = "Bearer " + token;
  
  CURRENT_USER = JSON.parse(localStorage.getItem("joy_user") || "null");
  if (!CURRENT_USER) { showLogin(); return; }

  // Cek role & team
  const res = await fetch(`${SB_URL}/rest/v1/team?select=*&id=eq.${CURRENT_USER.id}`, { headers: HDR });
  const teamData = await res.json();
  
  if (teamData.length === 0) {
    alert("Akun tidak terdaftar di tim.");
    doLogout(); return;
  }
  
  USER_ROLE = teamData[0].role;
  document.getElementById("loginScreen").style.display = "none";
  document.getElementById("dashboardContent").style.display = "block";
  document.getElementById("userAvatar").textContent = CURRENT_USER.email.charAt(0).toUpperCase();
  
  // Sembunyikan modul yang tidak diizinkan
  const allowed = teamData[0].allowed_modules || [];
  if (!allowed.includes('products')) document.getElementById("produkSection").style.display = "none";
  
  loadAllData();
}

function showLogin() {
  document.getElementById("loginScreen").style.display = "flex";
  document.getElementById("dashboardContent").style.display = "none";
}

async function doLogin() {
  const email = document.getElementById("loginEmail").value.trim();
  const pass = document.getElementById("loginPass").value;
  const res = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pass })
  });
  const data = await res.json();
  if (!res.ok) { document.getElementById("loginErr").textContent = "Login gagal"; return; }
  localStorage.setItem("joy_token", data.access_token);
  localStorage.setItem("joy_user", JSON.stringify(data.user));
  CURRENT_USER = data.user;
  checkAuth();
}

function doLogout() {
  localStorage.clear(); location.reload();
}

// ============ LOAD DATA ============
async function loadAllData() {
  const [p, tv, ta, es, pt, prod, log, chat, setRes, teamRes] = await Promise.all([
    fetch(`${SB_URL}/rest/v1/products?select=*`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=amount&status=eq.verified`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&order=created_at.desc&limit=10`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/escalations?select=*&resolved=eq.false`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&status=eq.pending`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/submissions?select=*&order=created_at.desc`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/activity_logs?select=*&order=created_at.desc&limit=6`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/director_chat?select=*&order=created_at.asc`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/settings?select=*`, { headers: HDR }).then(r => r.json()),
    fetch(`${SB_URL}/rest/v1/team?select=*`, { headers: HDR }).then(r => r.json()),
  ]);
  
  DATA.saldo = (tv || []).reduce((s, t) => s + Number(t.amount), 0);
  DATA.produkLive = (p || []).filter(x => x.status === "live").length;
  DATA.eskalasi = es || []; DATA.pendingTx = pt || []; DATA.products = prod || []; 
  DATA.logs = log || []; DATA.chats = chat || []; DATA.team = teamRes || [];
  
  // Parse settings
  DATA.settings = {};
  (setRes || []).forEach(s => { try { DATA.settings[s.key] = JSON.parse(s.value); } catch(e){} });
  if (DATA.settings.founder_pin) FOUNDER_PIN = DATA.settings.founder_pin;
  
  applyTheme();
  renderAll();
}

function applyTheme() {
  const t = DATA.settings.theme || {};
  if (t.accent) document.documentElement.style.setProperty('--accent', t.accent);
  if (t.login_bg) document.getElementById("loginScreen").style.backgroundImage = `url(${t.login_bg})`;
  if (t.logo) document.getElementById("userAvatar").innerHTML = `<img src="${t.logo}" style="width:100%;height:100%;border-radius:50%;object-fit:cover">`;
}

function renderAll() {
  renderMetrics(); renderProgres(); renderAntrianQC(); renderDanaMasuk(); renderProduk(); 
  renderLog(); renderChat(); renderEskalasi(); renderRules(); renderTeam();
}

function renderMetrics() {
  document.getElementById("mSaldo").textContent = fmt(DATA.saldo);
  document.getElementById("mProduk").textContent = DATA.produkLive;
  document.getElementById("mTarget").textContent = `${DATA.products.filter(p => p.status === 'LIVE').length}/3`;
}
function renderProgres() {
  const total = DATA.products.length; const live = DATA.products.filter(p => p.status === 'LIVE').length;
  const pct = total ? Math.round((live / total) * 100) : 0;
  document.getElementById("tagProgres").textContent = `${pct}%`;
  document.getElementById("progFill").style.width = `${pct}%`;
}
function renderAntrianQC() {
  const antrian = DATA.products.filter(p=>['SUBMITTED','IN_QC'].includes(p.status)).length;
  document.getElementById("mQC").textContent = antrian;
  document.getElementById("mQC").style.color = antrian > 0 ? "var(--accent)" : "var(--text)";
}
function renderDanaMasuk() {
  const list = document.getElementById("listDana");
  document.getElementById("tagDana").textContent = DATA.pendingTx.length;
  list.innerHTML = DATA.pendingTx.length ? DATA.pendingTx.map(t => `<li><div class="item-head"><span class="item-title">${t.products?.name || "?"} — ${fmt(t.amount)}</span></div><button class="btn primary" onclick="confirmDana('${t.id}')">Konfirmasi</button></li>`).join("") : '<li class="empty">Aman.</li>';
}
function renderProduk() {
  const list = document.getElementById("listProduk");
  document.getElementById("tagProduk").textContent = DATA.products.length;
  list.innerHTML = DATA.products.length ? DATA.products.map(p => `<li><div class="item-head"><span class="item-title">${p.title}</span><span class="badge ${p.status==='LIVE'?'pass':'warn'}">${p.status}</span></div><div class="item-actions"><a href="${p.pdf_url}" target="_blank" class="btn primary">⬇</a>${USER_ROLE==='founder'?`<button class="btn danger" onclick="hapusProduk('${p.id}','${p.title}')">🗑</button>`:''}</div></li>`).join("") : '<li class="empty">Belum ada produk.</li>';
}
function renderLog() {
  document.getElementById("listLog").innerHTML = DATA.logs.length ? DATA.logs.map(l => `<li><div class="item-title">${l.action}</div><div class="item-meta">${rel(l.created_at)}</div></li>`).join("") : '<li class="empty">Kosong.</li>';
}
function renderChat() {
  const box = document.getElementById("chatMessages");
  box.innerHTML = DATA.chats.map(c => `<div class="chat-bubble ${c.sender}">${c.message || ''}<span class="time">${rel(c.created_at)}</span></div>`).join("");
  box.scrollTop = box.scrollHeight;
}
function renderEskalasi() {
  document.getElementById("tagEskalasi").textContent = DATA.eskalasi.length;
  document.getElementById("listEskalasi").innerHTML = DATA.eskalasi.length ? DATA.eskalasi.map(e => `<li><div class="item-title">${e.kind}: ${e.message}</div><div class="item-actions"><button class="btn primary" onclick="handleEskalasi('${e.id}')">Setujui</button></div></li>`).join("") : '<li class="empty">Aman.</li>';
}
function renderRules() {
  document.getElementById("displayRules").textContent = DATA.settings.rules || "Belum ada peraturan.";
}
function renderTeam() {
  document.getElementById("teamList").innerHTML = DATA.team.map(t => `
    <div class="team-item">
      <div><strong>${t.email}</strong><br><span style="font-size:11px;color:var(--text-dim)">${t.role}</span></div>
      ${t.role !== 'founder' ? `<button class="btn danger" onclick="removeTeam('${t.id}')">Hapus</button>` : '<span class="badge pass">FOUNDER</span>'}
    </div>
  `).join("");
}

// ============ SETTINGS ACTIONS ============
document.getElementById("btnSettings").onclick = () => {
  if (USER_ROLE !== 'founder') { alert("Hanya Founder yang bisa akses pengaturan."); return; }
  document.getElementById("settingsModal").classList.add("active");
  // Pre-fill values
  const t = DATA.settings.theme || {};
  document.getElementById("setAccent").value = t.accent || "#C2924A";
  document.getElementById("setLoginBg").value = t.login_bg || "";
  document.getElementById("setLogo").value = t.logo || "";
  document.getElementById("setRules").value = DATA.settings.rules || "";
};
function closeSettings() { document.getElementById("settingsModal").classList.remove("active"); }
function switchTab(id) {
  document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(t => t.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  event.target.classList.add("active");
}

async function addTeamMember() {
  const email = document.getElementById("newTeamEmail").value.trim();
  const role = document.getElementById("newTeamRole").value;
  const mods = Array.from(document.querySelectorAll(".module-check input:checked")).map(c => c.value);
  if (!email) return alert("Isi email");
  
  // Cari user ID dari auth (via RPC atau manual input ID, disini kita asumsi user sudah daftar & kita pakai email untuk lookup di tabel profiles atau minta user ID manual. Untuk simplisitas, kita pakai email sebagai identifier di tabel team)
  // SOLUSI CEPAT: Kita insert manual, Founder harus input User ID UUID dari Supabase Auth.
  // Agar mudah, kita ubah flow: Tambah via email, backend cari ID-nya. Karena ini frontend only, kita minta User ID.
  const userId = prompt("Masukkan User ID (UUID) dari Supabase Auth untuk email ini:");
  if (!userId) return;

  await fetch(`${SB_URL}/rest/v1/team`, {
    method: "POST", headers: HDR, body: JSON.stringify({ id: userId, email, role, allowed_modules: mods })
  });
  alert("Tim ditambahkan."); loadAllData();
}

async function removeTeam(id) {
  if (!confirm("Hapus user ini dari tim?")) return;
  await fetch(`${SB_URL}/rest/v1/team?id=eq.${id}`, { method: "DELETE", headers: HDR });
  loadAllData();
}

async function saveTheme() {
  const val = {
    accent: document.getElementById("setAccent").value,
    login_bg: document.getElementById("setLoginBg").value,
    logo: document.getElementById("setLogo").value
  };
  await fetch(`${SB_URL}/rest/v1/settings`, { method: "POST", headers: {...HDR, "Prefer":"resolution=merge-duplicates"}, body: JSON.stringify({ key: "theme", value: val }) });
  alert("Tampilan disimpan."); closeSettings(); loadAllData();
}

async function saveRules() {
  const val = document.getElementById("setRules").value;
  await fetch(`${SB_URL}/rest/v1/settings`, { method: "POST", headers: {...HDR, "Prefer":"resolution=merge-duplicates"}, body: JSON.stringify({ key: "rules", value: val }) });
  alert("Peraturan disimpan."); closeSettings(); loadAllData();
}

async function changePin() {
  const newPin = document.getElementById("setNewPin").value;
  if (!newPin || newPin.length < 4) return alert("PIN minimal 4 angka");
  await fetch(`${SB_URL}/rest/v1/settings`, { method: "POST", headers: {...HDR, "Prefer":"resolution=merge-duplicates"}, body: JSON.stringify({ key: "founder_pin", value: newPin }) });
  alert("PIN diganti."); document.getElementById("setNewPin").value = "";
}

async function resetData() {
  const pin = prompt("Masukkan PIN Founder untuk konfirmasi RESET TOTAL:");
  if (pin !== FOUNDER_PIN) return alert("PIN salah!");
  if (!confirm("Yakin hapus SEMUA data?")) return;
  
  await fetch(`${SB_URL}/rest/v1/activity_logs`, { method: "DELETE", headers: HDR });
  await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "DELETE", headers: HDR });
  await fetch(`${SB_URL}/rest/v1/submissions`, { method: "DELETE", headers: HDR });
  await fetch(`${SB_URL}/rest/v1/transactions`, { method: "DELETE", headers: HDR });
  alert("Data direset."); loadAllData();
}

// ============ CHAT & OTHERS ============
async function sendChat() {
  const input = document.getElementById("chatInput"); const msg = input.value.trim(); if (!msg) return;
  await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "POST", headers: HDR, body: JSON.stringify({ sender: "founder", message: msg }) });
  input.value = ""; loadAllData();
  // Dummy AI reply (integrasi Gemini seperti sebelumnya)
  setTimeout(async () => {
    await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "POST", headers: HDR, body: JSON.stringify({ sender: "director", message: "Perintah dicatat, Founder." }) });
    loadAllData();
  }, 1000);
}
async function clearChat() { if(confirm("Hapus chat?")){ await fetch(`${SB_URL}/rest/v1/director_chat`, { method: "DELETE", headers: HDR }); loadAllData(); } }
async function clearLogs() { if(confirm("Hapus log?")){ await fetch(`${SB_URL}/rest/v1/activity_logs`, { method: "DELETE", headers: HDR }); loadAllData(); } }
async function confirmDana(id) { await fetch(`${SB_URL}/rest/v1/transactions?id=eq.${id}`, { method: "PATCH", headers: HDR, body: JSON.stringify({ status: "verified" }) }); loadAllData(); }
async function hapusProduk(id, title) {
  const pin = prompt(`PIN untuk hapus "${title}":`); if (pin !== FOUNDER_PIN) return alert("PIN salah");
  await fetch(`${SB_URL}/rest/v1/submissions?id=eq.${id}`, { method: "DELETE", headers: HDR }); loadAllData();
}
async function handleEskalasi(id) { await fetch(`${SB_URL}/rest/v1/escalations?id=eq.${id}`, { method: "PATCH", headers: HDR, body: JSON.stringify({ resolved: true }) }); loadAllData(); }

// Init
checkAuth();
