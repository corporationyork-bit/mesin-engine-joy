const SB_URL = "https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const HDR = { apikey: SB_KEY, Authorization: "Bearer ", "Content-Type": "application/json" };
const DEFAULT_PIN = "444033";

let DATA = { saldo:0, produkLive:0, eskalasi:[], pendingTx:[], products:[], logs:[], chats:[], team:[], settings:{}, divisions:[] };
let CURRENT_USER = null, USER_ROLE = null, FOUNDER_PIN = DEFAULT_PIN;

const fmt = n => "Rp " + Number(n).toLocaleString("id-ID");
const rel = iso => { const m=Math.floor((Date.now()-new Date(iso).getTime())/60000); if(m<1)return"baru saja"; if(m<60)return m+"m lalu"; const h=Math.floor(m/60); if(h<24)return h+"j lalu"; return Math.floor(h/24)+"h lalu"; };

// ===== AUTH =====
async function checkAuth(){
  const token=localStorage.getItem("joy_token"), u=localStorage.getItem("joy_user");
  if(!token||!u){showLogin();return;}
  HDR.Authorization="Bearer "+token;
  try{CURRENT_USER=JSON.parse(u);}catch(e){showLogin();return;}
  try{
    const r=await fetch(`${SB_URL}/rest/v1/team?select=*&id=eq.${CURRENT_USER.id}`,{headers:HDR});
    const d=await r.json();
    if(!d.length){alert("Akun tidak terdaftar di tim.");doLogout();return;}
    USER_ROLE=d[0].role;
    document.getElementById("loginScreen").style.display="none";
    document.getElementById("dashboardContent").style.display="block";
    document.getElementById("userAvatar").textContent=CURRENT_USER.email.charAt(0).toUpperCase();
    if(!(d[0].allowed_modules||[]).includes('products'))document.getElementById("produkSection").style.display="none";
    loadAllData();
  }catch(e){console.error(e);showLogin();}
}
function showLogin(){document.getElementById("loginScreen").style.display="flex";document.getElementById("dashboardContent").style.display="none";}
async function doLogin(){
  const email=document.getElementById("loginEmail").value.trim(), pass=document.getElementById("loginPass").value, err=document.getElementById("loginErr");
  err.textContent="";
  try{
    const r=await fetch(`${SB_URL}/auth/v1/token?grant_type=password`,{method:"POST",headers:{apikey:SB_KEY,"Content-Type":"application/json"},body:JSON.stringify({email,password:pass})});
    const d=await r.json();
    if(!r.ok){err.textContent="Login gagal: "+(d.error_description||"cek email/password");return;}
    localStorage.setItem("joy_token",d.access_token);
    localStorage.setItem("joy_user",JSON.stringify(d.user));
    CURRENT_USER=d.user; checkAuth();
  }catch(e){err.textContent="Koneksi gagal. Cek internet.";}
}
function doLogout(){localStorage.removeItem("joy_token");localStorage.removeItem("joy_user");location.reload();}

// ===== LUPA PIN =====
function showForgotPin(){document.getElementById("forgotPinModal").classList.add("active");}
function closeForgotPin(){document.getElementById("forgotPinModal").classList.remove("active");}
async function resetPin(){
  const email=document.getElementById("forgotEmail").value.trim(), msg=document.getElementById("forgotPinMsg");
  msg.textContent=""; msg.style.color="var(--text-dim)";
  if(!email){msg.textContent="Isi email Founder.";msg.style.color="var(--fail)";return;}
  const r=await fetch(`${SB_URL}/rest/v1/team?select=role&email=eq.${email}`,{headers:{apikey:SB_KEY}});
  const d=await r.json();
  if(!d.length||d[0].role!=='founder'){msg.textContent="Email ini bukan Founder.";msg.style.color="var(--fail)";return;}
  await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...HDR,"Prefer":"resolution=merge-duplicates"},body:JSON.stringify({key:"founder_pin",value:JSON.stringify(DEFAULT_PIN)})});
  msg.textContent="PIN direset ke default.";msg.style.color="var(--pass)";setTimeout(closeForgotPin,2000);
}

// ===== LOAD =====
async function loadAllData(){
  try{
    const [p,tv,ta,es,pt,prod,log,chat,setRes,teamRes,divRes]=await Promise.all([
      fetch(`${SB_URL}/rest/v1/products?select=*`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/transactions?select=amount&status=eq.verified`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&order=created_at.desc&limit=10`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/escalations?select=*&resolved=eq.false`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&status=eq.pending`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/submissions?select=*&order=created_at.desc`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/activity_logs?select=*&order=created_at.desc&limit=6`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/director_chat?select=*&order=created_at.asc`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/settings?select=*`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/team?select=*`,{headers:HDR}).then(r=>r.json()),
      fetch(`${SB_URL}/rest/v1/divisions?select=*,agencies(*)`,{headers:HDR}).then(r=>r.json()),
    ]);
    DATA.saldo=(tv||[]).reduce((s,t)=>s+Number(t.amount),0);
    DATA.produkLive=(p||[]).filter(x=>x.status==="live").length;
    DATA.eskalasi=es||[];DATA.pendingTx=pt||[];DATA.products=prod||[];DATA.logs=log||[];DATA.chats=chat||[];DATA.team=teamRes||[];DATA.divisions=divRes||[];
    DATA.settings={};(setRes||[]).forEach(s=>{try{DATA.settings[s.key]=JSON.parse(s.value);}catch(e){}});
    if(DATA.settings.founder_pin)FOUNDER_PIN=DATA.settings.founder_pin;
    applyTheme();renderAll();
  }catch(e){console.error(e);}
}
function applyTheme(){const t=DATA.settings.theme||{};if(t.accent)document.documentElement.style.setProperty('--accent',t.accent);if(t.login_bg)document.getElementById("loginScreen").style.backgroundImage=`url(${t.login_bg})`;if(t.logo)document.getElementById("userAvatar").innerHTML=`<img src="${t.logo}" style="width:100%;height:100%;border-radius:50%;object-fit:cover">`;}
function renderAll(){renderMetrics();renderProgres();renderAntrianQC();renderDanaMasuk();renderProduk();renderLog();renderChat();renderEskalasi();renderRules();renderTeam();renderDivisi();renderAccountList();}
function renderMetrics(){document.getElementById("mSaldo").textContent=fmt(DATA.saldo);document.getElementById("mProduk").textContent=DATA.produkLive;document.getElementById("mTarget").textContent=`${DATA.products.filter(p=>p.status==='LIVE').length}/3`;}
function renderProgres(){const t=DATA.products.length,l=DATA.products.filter(p=>p.status==='LIVE').length,pct=t?Math.round(l/t*100):0;document.getElementById("tagProgres").textContent=`${pct}%`;document.getElementById("progFill").style.width=`${pct}%`;}
function renderAntrianQC(){const a=DATA.products.filter(p=>['SUBMITTED','IN_QC'].includes(p.status)).length;document.getElementById("mQC").textContent=a;document.getElementById("mQC").style.color=a>0?"var(--accent)":"var(--text)";}
function renderDanaMasuk(){const l=document.getElementById("listDana");document.getElementById("tagDana").textContent=DATA.pendingTx.length;l.innerHTML=DATA.pendingTx.length?DATA.pendingTx.map(t=>`<li><div class="item-head"><span class="item-title">${t.products?.name||"?"} — ${fmt(t.amount)}</span></div><button class="btn primary" onclick="confirmDana('${t.id}')">Konfirmasi</button></li>`).join(""):'<li class="empty">Aman.</li>';}
function renderProduk(){const l=document.getElementById("listProduk");document.getElementById("tagProduk").textContent=DATA.products.length;l.innerHTML=DATA.products.length?DATA.products.map(p=>`<li><div class="item-head"><span class="item-title">${p.title}</span><span class="badge ${p.status==='LIVE'?'pass':'warn'}">${p.status}</span></div><div class="item-actions"><a href="${p.pdf_url}" target="_blank" class="btn primary">⬇</a>${USER_ROLE==='founder'?`<button class="btn danger" onclick="hapusProduk('${p.id}','${p.title}')">🗑</button>`:''}</div></li>`).join(""):'<li class="empty">Belum ada produk.</li>';}
function renderLog(){document.getElementById("listLog").innerHTML=DATA.logs.length?DATA.logs.map(l=>`<li><div class="item-title">${l.action}</div><div class="item-meta">${rel(l.created_at)}</div></li>`).join(""):'<li class="empty">Kosong.</li>';}
function renderChat(){const b=document.getElementById("chatMessages");b.innerHTML=DATA.chats.map(c=>`<div class="chat-bubble ${c.sender}">${c.message||''}<span class="time">${rel(c.created_at)}</span></div>`).join("");b.scrollTop=b.scrollHeight;}
function renderEskalasi(){document.getElementById("tagEskalasi").textContent=DATA.eskalasi.length;document.getElementById("listEskalasi").innerHTML=DATA.eskalasi.length?DATA.eskalasi.map(e=>`<li><div class="item-title">${e.kind}: ${e.message}</div><div class="item-actions"><button class="btn primary" onclick="handleEskalasi('${e.id}')">Setujui</button></div></li>`).join(""):'<li class="empty">Aman.</li>';}
function renderRules(){document.getElementById("displayRules").textContent=DATA.settings.rules||"Belum ada peraturan.";}
function renderTeam(){document.getElementById("teamList").innerHTML=DATA.team.map(t=>`<div class="team-item"><div><strong>${t.email}</strong><br><span style="font-size:11px;color:var(--text-dim)">${t.role}</span></div>${t.role!=='founder'?`<button class="btn danger" onclick="removeTeam('${t.id}')">Hapus</button>`:'<span class="badge pass">FOUNDER</span>'}</div>`).join("");}
function renderDivisi(){document.getElementById("divisiList").innerHTML=DATA.divisions.length?DATA.divisions.map(d=>`<div class="card" style="margin-bottom:14px"><div class="section-head"><h3>${d.name}</h3><span class="tag">${d.agencies?.length||0} agency</span></div><div class="item-meta">${d.description||''}</div>${d.agencies?.map(a=>`<div class="team-item" style="margin-top:8px"><div><strong>${a.name}</strong><br><span style="font-size:11px;color:var(--text-dim)">${a.type} · ${a.status}</span></div></div>`).join('')||''}</div>`).join(""):'<div class="empty">Belum ada divisi.</div>';}
function renderAccountList(){const el=document.getElementById("accountList");if(!el)return;el.innerHTML=DATA.team.map(t=>`<div class="team-item"><div><strong>${t.email}</strong><br><span style="font-size:11px;color:var(--text-dim)">${t.role} · ${(t.allowed_modules||[]).join(', ')}</span></div>${t.role!=='founder'?`<button class="btn danger" onclick="removeAccount('${t.id}','${t.email}')">Hapus</button>`:'<span class="badge pass">FOUNDER</span>'}</div>`).join("");}

// ===== SETTINGS =====
document.getElementById("btnSettings").onclick=()=>{if(USER_ROLE!=='founder'){alert("Hanya Founder.");return;}document.getElementById("settingsModal").classList.add("active");const t=DATA.settings.theme||{};document.getElementById("setAccent").value=t.accent||"#C2924A";document.getElementById("setLoginBg").value=t.login_bg||"";document.getElementById("setLogo").value=t.logo||"";document.getElementById("setRules").value=DATA.settings.rules||"";};
function closeSettings(){document.getElementById("settingsModal").classList.remove("active");}
function switchTab(id){document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));document.querySelectorAll(".tab-content").forEach(t=>t.classList.remove("active"));document.getElementById(id).classList.add("active");event.target.classList.add("active");}
async function addTeamMember(){const email=document.getElementById("newTeamEmail").value.trim(),role=document.getElementById("newTeamRole").value,mods=Array.from(document.querySelectorAll("#tabTeam .module-check input:checked")).map(c=>c.value);if(!email)return alert("Isi email");const userId=prompt("User ID (UUID):");if(!userId)return;await fetch(`${SB_URL}/rest/v1/team`,{method:"POST",headers:HDR,body:JSON.stringify({id:userId,email,role,allowed_modules:mods})});alert("Tim ditambahkan.");loadAllData();}
async function removeTeam(id){if(!confirm("Hapus dari tim?"))return;await fetch(`${SB_URL}/rest/v1/team?id=eq.${id}`,{method:"DELETE",headers:HDR});loadAllData();}
async function createAccount(){const email=document.getElementById("newAccEmail").value.trim(),pass=document.getElementById("newAccPass").value,role=document.getElementById("newAccRole").value,mods=Array.from(document.querySelectorAll("#tabBuatAkun .module-check input:checked")).map(c=>c.value),msg=document.getElementById("createAccMsg");msg.textContent="";msg.style.color="var(--text-dim)";if(!email||!pass){msg.textContent="Email & password wajib.";msg.style.color="var(--fail)";return;}if(pass.length<6){msg.textContent="Password min 6.";msg.style.color="var(--fail)";return;}if(!mods.length){msg.textContent="Pilih 1 modul.";msg.style.color="var(--fail)";return;}const pin=prompt("PIN Founder:");if(pin!==FOUNDER_PIN){msg.textContent="PIN salah.";msg.style.color="var(--fail)";return;}if(!confirm(`Buat ${email} (${role})?`))return;msg.textContent="Membuat...";try{const ar=await fetch(`${SB_URL}/auth/v1/signup`,{method:"POST",headers:{apikey:SB_KEY,"Content-Type":"application/json"},body:JSON.stringify({email,password:pass})});const ad=await ar.json();if(!ar.ok){msg.textContent="Gagal: "+(ad.error_description||"email sudah ada");msg.style.color="var(--fail)";return;}const tr=await fetch(`${SB_URL}/rest/v1/team`,{method:"POST",headers:{...HDR,"Prefer":"return=representation"},body:JSON.stringify({id:ad.user.id,email:ad.user.email,role,allowed_modules:mods})});if(!tr.ok){msg.textContent="Akun dibuat, tim gagal.";msg.style.color="var(--warn)";return;}msg.textContent=`✅ ${email} dibuat.`;msg.style.color="var(--pass)";document.getElementById("newAccEmail").value="";document.getElementById("newAccPass").value="";loadAllData();}catch(e){msg.textContent="Error: "+e.message;msg.style.color="var(--fail)";}}
async function removeAccount(id,email){if(!confirm(`Hapus ${email}?`))return;const pin=prompt("PIN Founder:");if(pin!==FOUNDER_PIN)return alert("PIN salah");await fetch(`${SB_URL}/rest/v1/team?id=eq.${id}`,{method:"DELETE",headers:HDR});loadAllData();}
async function saveTheme(){const v={accent:document.getElementById("setAccent").value,login_bg:document.getElementById("setLoginBg").value,logo:document.getElementById("setLogo").value};await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...HDR,"Prefer":"resolution=merge-duplicates"},body:JSON.stringify({key:"theme",value:v})});alert("Disimpan.");closeSettings();loadAllData();}
async function saveRules(){const v=document.getElementById("setRules").value;await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...HDR,"Prefer":"resolution=merge-duplicates"},body:JSON.stringify({key:"rules",value:v})});alert("Disimpan.");closeSettings();loadAllData();}
async function changePin(){const n=document.getElementById("setNewPin").value;if(!n||n.length<4)return alert("PIN min 4");await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...HDR,"Prefer":"resolution=merge-duplicates"},body:JSON.stringify({key:"founder_pin",value:n})});alert("PIN diganti.");document.getElementById("setNewPin").value="";FOUNDER_PIN=n;}
async function resetData(){const pin=prompt("PIN Founder:");if(pin!==FOUNDER_PIN)return alert("PIN salah");if(!confirm("Yakin hapus SEMUA?"))return;await fetch(`${SB_URL}/rest/v1/activity_logs`,{method:"DELETE",headers:HDR});await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"DELETE",headers:HDR});await fetch(`${SB_URL}/rest/v1/submissions`,{method:"DELETE",headers:HDR});await fetch(`${SB_URL}/rest/v1/transactions`,{method:"DELETE",headers:HDR});alert("Reset.");loadAllData();}

// ===== CHAT =====
async function sendChat(){const i=document.getElementById("chatInput"),m=i.value.trim();if(!m)return;await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:HDR,body:JSON.stringify({sender:"founder",message:m})});i.value="";loadAllData();setTimeout(async()=>{await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:HDR,body:JSON.stringify({sender:"director",message:"Perintah dicatat, Founder."})});loadAllData();},1000);}
async function clearChat(){if(confirm("Hapus chat?")){await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"DELETE",headers:HDR});loadAllData();}}
async function clearLogs(){if(confirm("Hapus log?")){await fetch(`${SB_URL}/rest/v1/activity_logs`,{method:"DELETE",headers:HDR});loadAllData();}}
async function confirmDana(id){await fetch(`${SB_URL}/rest/v1/transactions?id=eq.${id}`,{method:"PATCH",headers:HDR,body:JSON.stringify({status:"verified"})});loadAllData();}
async function hapusProduk(id,title){const pin=prompt(`PIN hapus "${title}":`);if(pin!==FOUNDER_PIN)return alert("PIN salah");await fetch(`${SB_URL}/rest/v1/submissions?id=eq.${id}`,{method:"DELETE",headers:HDR});loadAllData();}
async function handleEskalasi(id){await fetch(`${SB_URL}/rest/v1/escalations?id=eq.${id}`,{method:"PATCH",headers:HDR,body:JSON.stringify({resolved:true})});loadAllData();}
async function sendChatFile(){const f=document.getElementById("chatFile").files[0];if(!f)return;const r=await fetch(`${SB_URL}/storage/v1/object/chat_files/${Date.now()}_${f.name}`,{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+localStorage.getItem("joy_token")},body:f});if(r.ok){const url=`${SB_URL}/storage/v1/object/public/chat_files/${Date.now()}_${f.name}`;await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:HDR,body:JSON.stringify({sender:"founder",message:"File terkirim",file_url:url,file_name:f.name})});loadAllData();}}
let recognition=null;
function toggleVoice(){const b=document.getElementById("btnVoice");if(!recognition){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){alert("Browser tidak support voice.");return;}recognition=new SR();recognition.lang="id-ID";recognition.continuous=false;recognition.onresult=e=>{document.getElementById("chatInput").value+=e.results[0][0].transcript+" ";};recognition.onend=()=>b.classList.remove("recording");}if(b.classList.contains("recording")){recognition.stop();}else{recognition.start();b.classList.add("recording");}}

// ===== SWIPE =====
let currentPage=0;const totalPages=2;
function goToPage(p){if(p<0||p>=totalPages)return;currentPage=p;document.getElementById("swipeContainer").style.transform=`translateX(-${p*100}vw)`;document.querySelectorAll(".swipe-dot").forEach((d,i)=>d.classList.toggle("active",i===p));}
let touchStartX=0;
document.getElementById("swipeWrapper").addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0].screenX;},{passive:true});
document.getElementById("swipeWrapper").addEventListener("touchend",e=>{const d=touchStartX-e.changedTouches[0].screenX;if(Math.abs(d)>50){if(d>0)goToPage(currentPage+1);else goToPage(currentPage-1);}},{passive:true});

checkAuth();
