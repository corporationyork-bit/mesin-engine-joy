const SB_URL = "https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const FN_CHAT = `${SB_URL}/functions/v1/director-chat`;
const AUTH_HDR = { apikey: SB_KEY, "Content-Type": "application/json" };

let DATA = {
  saldo: 0,
  produkLive: 0,
  eskalasi: [],
  pendingTx: [],
  products: [],
  logs: [],
  chats: [],
  team: [],
  settings: {},
  divisions: []
};
let CURRENT_USER = null;
let USER_ROLE = null;
let TOKEN = null;
let POLL = null;
let toastTimer = null;
let recognition = null;
let currentPage = 0;
let isSendingChat = false;
const totalPages = 2;

const fmt = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const rel = (iso) => {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "-";
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "baru saja";
  if (m < 60) return m + "m lalu";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "j lalu";
  return Math.floor(h / 24) + "h lalu";
};
const esc = (v) => String(v ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");
const isLive = (s) => String(s || "").toUpperCase() === "LIVE";
const makeIdempotencyKey = () => (
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `joy_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
);

function toast(msg, type = "") {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast show " + type;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = "toast"; }, 3500);
}

function getToken() { return localStorage.getItem("joy_token"); }
function authHeaders(extra = {}) {
  const h = { apikey: SB_KEY, "Content-Type": "application/json", ...extra };
  const t = getToken();
  if (t) h.Authorization = "Bearer " + t;
  return h;
}

function setSyncTime() {
  const el = document.getElementById("lastSync");
  if (!el) return;
  const now = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  el.textContent = `· sync ${now}`;
}

function showLogin() {
  document.getElementById("loginScreen").style.display = "flex";
  document.getElementById("dashboardContent").style.display = "none";
  if (POLL) { clearInterval(POLL); POLL = null; }
}

async function checkAuth() {
  const u = localStorage.getItem("joy_user");
  TOKEN = getToken();
  if (!u || !TOKEN) { showLogin(); return; }
  try {
    CURRENT_USER = JSON.parse(u);
  } catch (e) {
    showLogin();
    return;
  }
  if (!CURRENT_USER?.id) { showLogin(); return; }

  try {
    const q = encodeURIComponent(CURRENT_USER.id);
    const r = await fetch(`${SB_URL}/rest/v1/team?select=*&id=eq.${q}`, { headers: authHeaders() });
    if (!r.ok) {
      showLogin();
      document.getElementById("loginErr").textContent = "Gagal cek tim: " + r.status;
      return;
    }
    const d = await r.json();
    if (!Array.isArray(d) || !d.length) {
      toast("Akun tidak terdaftar di tim.", "err");
      doLogout();
      return;
    }
    USER_ROLE = d[0].role;
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("dashboardContent").style.display = "block";
    document.getElementById("userAvatar").textContent = (CURRENT_USER.email || "U").charAt(0).toUpperCase();
    const mods = Array.isArray(d[0].allowed_modules) ? d[0].allowed_modules : [];
    const prodSec = document.getElementById("produkSection");
    if (prodSec) prodSec.style.display = mods.includes("products") ? "" : "none";
    await loadAllData();
    startPoll();
  } catch (e) {
    console.error(e);
    showLogin();
    document.getElementById("loginErr").textContent = "Error: " + e.message;
  }
}

async function doLogin() {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPass").value;
  const err = document.getElementById("loginErr");
  err.textContent = "";
  if (!email || !password) { err.textContent = "Email dan password wajib diisi."; return; }
  try {
    const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: AUTH_HDR,
      body: JSON.stringify({ email, password })
    });
    const d = await r.json();
    if (!r.ok) {
      err.textContent = "Login gagal: " + (d.error_description || d.msg || "cek email/password");
      return;
    }
    localStorage.setItem("joy_token", d.access_token);
    localStorage.setItem("joy_user", JSON.stringify(d.user));
    CURRENT_USER = d.user;
    TOKEN = d.access_token;
    await checkAuth();
  } catch (x) {
    err.textContent = "Koneksi gagal. Cek internet.";
  }
}

function doLogout() {
  localStorage.removeItem("joy_token");
  localStorage.removeItem("joy_user");
  TOKEN = null;
  USER_ROLE = null;
  if (POLL) { clearInterval(POLL); POLL = null; }
  location.reload();
}

function startPoll() {
  if (POLL) clearInterval(POLL);
  POLL = setInterval(() => {
    if (USER_ROLE && getToken() && !isSendingChat) loadAllData();
  }, 15000);
}

async function safeJson(url) {
  try {
    const r = await fetch(url, { headers: authHeaders() });
    if (!r.ok) {
      console.error("Gagal ambil data:", url, r.status, await r.text());
      return [];
    }
    const data = await r.json();
    return Array.isArray(data) ? data : [];
  } catch (e) {
    console.error("Error fetch:", url, e);
    return [];
  }
}

async function loadAllData() {
  if (!getToken()) { showLogin(); return; }
  try {
    const [p, tv, es, pt, prod, log, chat, setRes, teamRes, divRes] = await Promise.all([
      safeJson(`${SB_URL}/rest/v1/products?select=*`),
      safeJson(`${SB_URL}/rest/v1/transactions?select=amount&status=eq.verified`),
      safeJson(`${SB_URL}/rest/v1/escalations?select=*&resolved=eq.false`),
      safeJson(`${SB_URL}/rest/v1/transactions?select=*,products(name)&status=eq.pending`),
      safeJson(`${SB_URL}/rest/v1/submissions?select=*&order=created_at.desc`),
      safeJson(`${SB_URL}/rest/v1/activity_logs?select=*&order=created_at.desc&limit=10`),
      safeJson(`${SB_URL}/rest/v1/director_chat?select=*&order=created_at.asc`),
      safeJson(`${SB_URL}/rest/v1/settings?select=*`),
      safeJson(`${SB_URL}/rest/v1/team?select=*`),
      safeJson(`${SB_URL}/rest/v1/divisions?select=*,agencies(*)`)
    ]);

    DATA.saldo = tv.reduce((s, t) => s + Number(t.amount || 0), 0);
    DATA.produkLive = p.filter((x) => isLive(x.status)).length;
    DATA.eskalasi = es;
    DATA.pendingTx = pt;
    DATA.products = prod;
    DATA.logs = log;
    DATA.chats = chat;
    DATA.team = teamRes;
    DATA.divisions = divRes;

    const settings = {};
    setRes.forEach((s) => {
      if (!s || !s.key) return;
      if (typeof s.value === "object" && s.value !== null) {
        settings[s.key] = s.value;
      } else {
        try { settings[s.key] = JSON.parse(s.value); }
        catch (e) { settings[s.key] = s.value; }
      }
    });
    DATA.settings = settings;

    applyTheme();
    renderAll();
    setSyncTime();
  } catch (e) {
    console.error(e);
  }
}

function applyTheme() {
  const t = (typeof DATA.settings.theme === "object" && DATA.settings.theme) || {};
  if (t.accent) document.documentElement.style.setProperty("--accent", t.accent);
  if (t.login_bg) document.getElementById("loginScreen").style.backgroundImage = `url(${esc(t.login_bg)})`;
  if (t.logo) document.getElementById("userAvatar").innerHTML = `<img src="${esc(t.logo)}" alt="Avatar">`;
}

function renderAll() {
  renderMetrics();
  renderProgres();
  renderAntrianQC();
  renderDanaMasuk();
  renderProduk();
  renderLog();
  renderChat();
  renderEskalasi();
  renderRules();
  renderTeam();
  renderDivisi();
  renderAccountList();
  renderNotif();
}

function renderMetrics() {
  document.getElementById("mSaldo").textContent = fmt(DATA.saldo);
  const liveCount = Math.max(DATA.produkLive, DATA.products.filter((p) => isLive(p.status)).length);
  document.getElementById("mProduk").textContent = String(liveCount);
  document.getElementById("mTarget").textContent = `${liveCount}/3`;
}

function renderProgres() {
  const total = DATA.products.length;
  const live = DATA.products.filter((p) => isLive(p.status)).length;
  const pct = total ? Math.min(100, Math.round((live / Math.max(total, 3)) * 100)) : 0;
  document.getElementById("tagProgres").textContent = `${pct}%`;
  document.getElementById("progFill").style.width = `${pct}%`;
}

function renderAntrianQC() {
  const qc = DATA.products.filter((p) => ["SUBMITTED", "IN_QC"].includes(String(p.status || "").toUpperCase())).length;
  const el = document.getElementById("mQC");
  el.textContent = String(qc);
  el.style.color = qc > 0 ? "var(--accent)" : "var(--text)";
}

function renderDanaMasuk() {
  const l = document.getElementById("listDana");
  document.getElementById("tagDana").textContent = String(DATA.pendingTx.length);
  l.innerHTML = DATA.pendingTx.length
    ? DATA.pendingTx.map((t) => {
        const proof = t.proof_url ? `<button type="button" class="btn" onclick="bukaBukti('${esc(t.proof_url)}')">Lihat bukti</button>` : "";
        const reference = t.payment_reference ? `<span class="item-meta">Referensi: ${esc(t.payment_reference)}</span>` : "";
        const email = t.buyer_email ? `<span class="item-meta">${esc(t.buyer_email)}</span>` : "";
        return `<li><div class="item-head"><span class="item-title">${esc(t.products?.name || t.order_reference || "Produk")} — ${esc(fmt(t.amount))}</span></div>${email}${reference}<div class="item-actions">${proof}<button type="button" class="btn primary" onclick="confirmDana('${esc(t.id)}')">Konfirmasi</button></div></li>`;
      }).join("")
    : '<li class="empty">Tidak ada dana menunggu.</li>';
}

function renderProduk() {
  const l = document.getElementById("listProduk");
  document.getElementById("tagProduk").textContent = String(DATA.products.length);
  l.innerHTML = DATA.products.length
    ? DATA.products.map((p) => {
        const status = String(p.status || "DRAFT").toUpperCase();
        const pdf = p.pdf_url || "";
        const download = /^https?:\/\//i.test(pdf)
          ? `<a href="${esc(pdf)}" target="_blank" rel="noopener noreferrer" class="btn primary">⬇</a>`
          : pdf
            ? `<button type="button" class="btn primary" data-path="${esc(pdf)}" onclick="bukaBukti(this.dataset.path)">⬇</button>`
            : "";
        return `<li><div class="item-head"><span class="item-title">${esc(p.title)}</span><span class="badge ${status === "LIVE" ? "pass" : "warn"}">${esc(status)}</span></div><div class="item-actions">${download}${USER_ROLE === "founder" ? `<button type="button" class="btn danger" onclick="hapusProduk('${esc(p.id)}','${esc(p.title)}')">🗑</button>` : ""}</div></li>`;
      }).join("")
    : '<li class="empty">Belum ada produk.</li>';
}

function renderLog() {
  const el = document.getElementById("listLog");
  el.innerHTML = DATA.logs.length
    ? DATA.logs.map((l) => `<li><div class="item-title">${esc(l.action)}</div><div class="item-meta">${esc(rel(l.created_at))}</div></li>`).join("")
    : '<li class="empty">Kosong.</li>';
}

function renderChat() {
  const b = document.getElementById("chatMessages");
  if (!b) return;
  b.innerHTML = DATA.chats.map((c) => {
    const sender = c.sender === "founder" ? "founder" : "director";
    const fileLink = c.file_url && /^https?:\/\//i.test(c.file_url)
      ? `<div><a href="${esc(c.file_url)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline">📎 ${esc(c.file_name || "Lampiran")}</a></div>`
      : "";
    return `<div class="chat-bubble ${sender}">${esc(c.message || "")}${fileLink}<span class="time">${esc(rel(c.created_at))}</span></div>`;
  }).join("");
  b.scrollTop = b.scrollHeight;
}

function renderEskalasi() {
  document.getElementById("tagEskalasi").textContent = `${DATA.eskalasi.length} butuh keputusan`;
  document.getElementById("listEskalasi").innerHTML = DATA.eskalasi.length
    ? DATA.eskalasi.map((e) => `<li><div class="item-title">${esc(e.kind)}: ${esc(e.message)}</div><div class="item-actions"><button type="button" class="btn primary" onclick="handleEskalasi('${esc(e.id)}')">Setujui</button></div></li>`).join("")
    : '<li class="empty">Tidak ada keputusan mendesak.</li>';
}

function renderRules() {
  document.getElementById("displayRules").textContent = DATA.settings.rules || "Belum ada peraturan.";
}

function renderTeam() {
  document.getElementById("teamList").innerHTML = DATA.team.map((t) => `<div class="team-item"><div><strong>${esc(t.email)}</strong><br><span style="font-size:11px;color:var(--text-dim)">${esc(t.role)}</span></div>${t.role !== "founder" ? `<button type="button" class="btn danger" onclick="removeTeam('${esc(t.id)}')">Hapus</button>` : '<span class="badge pass">FOUNDER</span>'}</div>`).join("");
}

function renderDivisi() {
  const el = document.getElementById("divisiList");
  el.innerHTML = DATA.divisions.length
    ? DATA.divisions.map((d) => `<div class="card" style="margin-bottom:14px"><div class="section-head"><h3>${esc(d.name)}</h3><span class="tag">${(d.agencies || []).length} agency</span></div><div class="item-meta">${esc(d.description || "")}</div>${(d.agencies || []).map((a) => `<div class="team-item" style="margin-top:8px"><div><strong>${esc(a.name)}</strong><br><span style="font-size:11px;color:var(--text-dim)">${esc(a.type)} · ${esc(a.status)}</span></div></div>`).join("")}</div>`).join("")
    : '<div class="empty">Belum ada divisi.</div>';
}

function renderAccountList() {
  const el = document.getElementById("accountList");
  if (!el) return;
  el.innerHTML = DATA.team.map((t) => `<div class="team-item"><div><strong>${esc(t.email)}</strong><br><span style="font-size:11px;color:var(--text-dim)">${esc(t.role)} · ${esc((t.allowed_modules || []).join(", "))}</span></div>${t.role !== "founder" ? `<button type="button" class="btn danger" onclick="removeAccount('${esc(t.id)}','${esc(t.email)}')">Hapus</button>` : '<span class="badge pass">FOUNDER</span>'}</div>`).join("");
}

function renderNotif() {
  const dot = document.getElementById("bellDot");
  const list = document.getElementById("notifList");
  const items = [
    ...DATA.eskalasi.map((e) => ({ text: `Eskalasi: ${e.message}`, time: e.created_at })),
    ...DATA.logs.slice(0, 5).map((l) => ({ text: l.action, time: l.created_at }))
  ];
  if (dot) dot.hidden = items.length === 0;
  if (!list) return;
  list.innerHTML = items.length
    ? items.map((n) => `<li class="notif-item"><div>${esc(n.text)}</div><div class="time">${esc(rel(n.time))}</div></li>`).join("")
    : '<li class="notif-item"><div class="time">Belum ada notifikasi baru.</div></li>';
}

document.getElementById("bellBtn")?.addEventListener("click", () => {
  const p = document.getElementById("notifPanel");
  if (p) p.hidden = !p.hidden;
});
document.getElementById("markAllRead")?.addEventListener("click", () => {
  const dot = document.getElementById("bellDot");
  if (dot) dot.hidden = true;
  toast("Notifikasi ditandai sudah dibaca.", "ok");
});

document.getElementById("btnSettings").addEventListener("click", () => {
  if (USER_ROLE !== "founder") { toast("Hanya Founder.", "err"); return; }
  document.getElementById("settingsModal").classList.add("active");
  const t = (typeof DATA.settings.theme === "object" && DATA.settings.theme) || {};
  document.getElementById("setAccent").value = t.accent || "#C2924A";
  document.getElementById("setLoginBg").value = t.login_bg || "";
  document.getElementById("setLogo").value = t.logo || "";
  document.getElementById("setRules").value = DATA.settings.rules || "";
  switchTab("tabTeam");
});

function closeSettings() {
  document.getElementById("settingsModal").classList.remove("active");
}

function switchTab(id) {
  document.querySelectorAll(".tab").forEach((t) => {
    const active = t.dataset.tab === id;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.querySelectorAll(".tab-content").forEach((c) => c.classList.toggle("active", c.id === id));
}

async function addTeamMember() {
  const email = document.getElementById("newTeamEmail").value.trim();
  const role = document.getElementById("newTeamRole").value;
  const mods = Array.from(document.querySelectorAll("#tabTeam .module-check input:checked")).map((c) => c.value);
  if (!email) return toast("Isi email", "err");
  const uid = prompt("User ID (UUID):");
  if (!uid) return;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/team`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ id: uid.trim(), email, role, allowed_modules: mods })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Tim ditambahkan.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function removeTeam(id) {
  if (!confirm("Hapus dari tim?")) return;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/team?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders() });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Dihapus.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function createAccount() {
  const email = document.getElementById("newAccEmail").value.trim();
  const pass = document.getElementById("newAccPass").value;
  const role = document.getElementById("newAccRole").value;
  const mods = Array.from(document.querySelectorAll("#tabBuatAkun .module-check input:checked")).map((c) => c.value);
  const msg = document.getElementById("createAccMsg");
  msg.textContent = "";
  msg.style.color = "var(--text-dim)";
  if (!email || !pass) { msg.textContent = "Email & password wajib."; msg.style.color = "var(--fail)"; return; }
  if (pass.length < 6) { msg.textContent = "Password min 6."; msg.style.color = "var(--fail)"; return; }
  if (!mods.length) { msg.textContent = "Pilih 1 modul."; msg.style.color = "var(--fail)"; return; }
  if (!confirm(`Buat ${email} (${role})?`)) return;
  msg.textContent = "Membuat...";
  try {
    const ar = await fetch(`${SB_URL}/auth/v1/signup`, { method: "POST", headers: AUTH_HDR, body: JSON.stringify({ email, password: pass }) });
    const ad = await ar.json();
    if (!ar.ok) { msg.textContent = "Gagal: " + (ad.error_description || ad.msg || "email sudah ada"); msg.style.color = "var(--fail)"; return; }
    const tr = await fetch(`${SB_URL}/rest/v1/team`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ id: ad.user.id, email: ad.user.email, role, allowed_modules: mods }) });
    if (!tr.ok) throw new Error("Gagal simpan role tim (" + tr.status + ")");
    msg.textContent = `✅ ${email} dibuat.`;
    msg.style.color = "var(--pass)";
    document.getElementById("newAccEmail").value = "";
    document.getElementById("newAccPass").value = "";
    await loadAllData();
  } catch (e) { msg.textContent = "Error: " + e.message; msg.style.color = "var(--fail)"; }
}

async function removeAccount(id, email) {
  if (!confirm(`Hapus ${email}?`)) return;
  await removeTeam(id);
}

async function saveTheme() {
  const v = {
    accent: document.getElementById("setAccent").value,
    login_bg: document.getElementById("setLoginBg").value.trim(),
    logo: document.getElementById("setLogo").value.trim()
  };
  try {
    const r = await fetch(`${SB_URL}/rest/v1/settings`, {
      method: "POST",
      headers: authHeaders({ Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({ key: "theme", value: v })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Disimpan.", "ok");
    closeSettings();
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function saveRules() {
  const v = document.getElementById("setRules").value;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/settings`, {
      method: "POST",
      headers: authHeaders({ Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({ key: "rules", value: v })
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Disimpan.", "ok");
    closeSettings();
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function resetData() {
  if (USER_ROLE !== "founder") return toast("Hanya Founder.", "err");
  if (!confirm("Yakin hapus SEMUA data?")) return;
  if (!confirm("Konfirmasi lagi: hapus permanen?")) return;
  try {
    const tables = ["activity_logs", "director_chat", "submissions", "transactions"];
    for (const tbl of tables) {
      const r = await fetch(`${SB_URL}/rest/v1/${tbl}?id=not.is.null`, { method: "DELETE", headers: authHeaders() });
      if (!r.ok) throw new Error(`${tbl} HTTP ${r.status}`);
    }
    toast("Data direset.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function invokeDirectorChat(payload) {
  const r = await fetch(FN_CHAT, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: "Bearer " + getToken(), "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

async function sendChat() {
  const i = document.getElementById("chatInput");
  const m = i.value.trim();
  if (!m || isSendingChat) return;
  isSendingChat = true;
  i.disabled = true;
  const idempotencyKey = makeIdempotencyKey();
  try {
    await invokeDirectorChat({ message: m, idempotency_key: idempotencyKey });
    i.value = "";
    await loadAllData();
  } catch (e) {
    toast("Gagal kirim: " + e.message, "err");
  } finally {
    isSendingChat = false;
    i.disabled = false;
    i.focus();
  }
}

async function clearChat() {
  if (!confirm("Hapus semua chat?")) return;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/director_chat?id=not.is.null`, { method: "DELETE", headers: authHeaders() });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Chat dihapus.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function clearLogs() {
  if (!confirm("Hapus semua log?")) return;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/activity_logs?id=not.is.null`, { method: "DELETE", headers: authHeaders() });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Log dihapus.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function confirmDana(id) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/transactions?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: authHeaders(), body: JSON.stringify({ status: "verified" }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Dana dicatat.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function bukaBukti(path) {
  try {
    if (/^https?:\/\//i.test(path)) {
      window.open(path, "_blank", "noopener,noreferrer");
      return;
    }
    const slash = path.indexOf("/");
    if (slash < 1) throw new Error("Path bukti tidak valid.");
    const bucket = path.slice(0, slash);
    const objectPath = path.slice(slash + 1);
    const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
    const r = await fetch(`${SB_URL}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${encodedPath}`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ expiresIn: 300 })
    });
    if (!r.ok) throw new Error("Gagal membuka bukti.");
    const data = await r.json();
    const signed = data?.signedURL || data?.signedUrl;
    if (!signed) throw new Error("Link bukti tidak tersedia.");
    window.open(`${SB_URL}${signed.startsWith("/") ? "" : "/"}${signed}`, "_blank", "noopener,noreferrer");
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function hapusProduk(id, title) {
  if (USER_ROLE !== "founder") return toast("Hanya Founder.", "err");
  if (!confirm(`Hapus "${title}"?`)) return;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/submissions?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders() });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Produk dihapus.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function handleEskalasi(id) {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/escalations?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: authHeaders(), body: JSON.stringify({ resolved: true }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    toast("Keputusan dicatat.", "ok");
    await loadAllData();
  } catch (e) { toast("Gagal: " + e.message, "err"); }
}

async function sendChatFile() {
  const input = document.getElementById("chatFile");
  const f = input.files?.[0];
  if (!f || isSendingChat) return;
  isSendingChat = true;
  const cleanName = f.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectPath = `${Date.now()}_${cleanName}`;
  const idempotencyKey = makeIdempotencyKey();
  try {
    const r = await fetch(`${SB_URL}/storage/v1/object/chat_files/${objectPath}`, {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: "Bearer " + getToken() },
      body: f
    });
    if (!r.ok) throw new Error("Upload gagal: " + r.status);
    const url = `${SB_URL}/storage/v1/object/public/chat_files/${objectPath}`;
    await invokeDirectorChat({
      message: "File terkirim",
      file_url: url,
      file_name: f.name,
      idempotency_key: idempotencyKey
    });
    input.value = "";
    toast("File terkirim.", "ok");
    await loadAllData();
  } catch (e) {
    toast("Gagal: " + e.message, "err");
  } finally {
    isSendingChat = false;
  }
}

function toggleVoice() {
  const b = document.getElementById("btnVoice");
  if (!recognition) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast("Browser tidak support voice.", "err"); return; }
    recognition = new SR();
    recognition.lang = "id-ID";
    recognition.continuous = false;
    recognition.onresult = (e) => {
      document.getElementById("chatInput").value += e.results[0][0].transcript + " ";
    };
    recognition.onend = () => b.classList.remove("recording");
  }
  if (b.classList.contains("recording")) { recognition.stop(); }
  else { recognition.start(); b.classList.add("recording"); }
}

function goToPage(p) {
  if (p < 0 || p >= totalPages) return;
  currentPage = p;
  document.getElementById("swipeContainer").style.transform = `translateX(-${p * 100}%)`;
  document.querySelectorAll(".swipe-dot").forEach((d, i) => d.classList.toggle("active", i === p));
}

document.querySelectorAll(".swipe-dot").forEach((d, i) => {
  d.addEventListener("click", () => goToPage(Number(d.dataset.page ?? i)));
});

let touchStartX = 0;
const swipeWrapper = document.getElementById("swipeWrapper");
swipeWrapper?.addEventListener("touchstart", (e) => { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
swipeWrapper?.addEventListener("touchend", (e) => {
  const d = touchStartX - e.changedTouches[0].screenX;
  if (Math.abs(d) > 50) {
    if (d > 0) goToPage(currentPage + 1);
    else goToPage(currentPage - 1);
  }
}, { passive: true });

checkAuth();
