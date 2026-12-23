const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const FN_CHAT="https://laukqlxtjvdtyftatoit.functions.supabase.co/director-chat";

let DATA={saldo:0,produkLive:0,eskalasi:[],pendingTx:[],products:[],logs:[],chats:[],team:[],settings:{},divisions:[]};
let CURRENT_USER=null,USER_ROLE=null,TOKEN=null,POLL=null;
const fmt=n=>"Rp "+Number(n).toLocaleString("id-ID");
const rel=iso=>{const m=Math.floor((Date.now()-new Date(iso).getTime())/60000);if(m<1)return"baru saja";if(m<60)return m+"m lalu";const h=Math.floor(m/60);if(h<24)return h+"j lalu";return Math.floor(h/24)+"h lalu";};

function toast(msg,type=""){const t=document.getElementById("toast");t.textContent=msg;t.className="toast show "+type;setTimeout(()=>t.className="toast",3500);}

function getToken(){
  const t=localStorage.getItem("joy_token");
  console.log("getToken:", t ? t.substring(0,20)+"..." : "null");
  return t;
}

function authHeaders(){
  const t=getToken();
  const h={apikey:SB_KEY,"Content-Type":"application/json"};
  if(t) h.Authorization="Bearer "+t;
  console.log("authHeaders:", h);
  return h;
}

const AUTH_HDR={apikey:SB_KEY,"Content-Type":"application/json"};

async function checkAuth(){
  console.log("=== checkAuth start ===");
  const u=localStorage.getItem("joy_user");
  if(!u){console.log("No user in localStorage");showLogin();return;}
  try{CURRENT_USER=JSON.parse(u);TOKEN=getToken();}catch(e){console.error("Parse user error:",e);showLogin();return;}
  if(!TOKEN){console.log("No token");showLogin();return;}
  
  console.log("Checking team for user:", CURRENT_USER.id);
  try{
    const url=`${SB_URL}/rest/v1/team?select=*&id=eq.${CURRENT_USER.id}`;
    console.log("Request URL:", url);
    const headers=authHeaders();
    console.log("Request headers:", headers);
    
    const r=await fetch(url,{headers});
    console.log("Response status:", r.status);
    
    if(!r.ok){
      const text=await r.text();
      console.error("Response body:", text);
      showLogin();
      document.getElementById("loginErr").textContent="Gagal cek tim: "+r.status+" - "+text.substring(0,100);
      return;
    }
    
    const d=await r.json();
    console.log("Team data:", d);
    
    if(!d.length){alert("Akun tidak terdaftar di tim.");doLogout();return;}
    
    USER_ROLE=d[0].role;
    console.log("User role:", USER_ROLE);
    
    document.getElementById("loginScreen").style.display="none";
    document.getElementById("dashboardContent").style.display="block";
    document.getElementById("userAvatar").textContent=CURRENT_USER.email.charAt(0).toUpperCase();
    
    if(!(d[0].allowed_modules||[]).includes('products'))document.getElementById("produkSection").style.display="none";
    
    loadAllData();startPoll();
  }catch(e){console.error("checkAuth error:",e);showLogin();document.getElementById("loginErr").textContent="Error: "+e.message;}
}

function showLogin(){document.getElementById("loginScreen").style.display="flex";document.getElementById("dashboardContent").style.display="none";if(POLL)clearInterval(POLL);}

async function doLogin(){
  console.log("=== doLogin start ===");
  const e=document.getElementById("loginEmail").value.trim(),p=document.getElementById("loginPass").value,err=document.getElementById("loginErr");err.textContent="";
  try{
    const url=`${SB_URL}/auth/v1/token?grant_type=password`;
    const body={email:e,password:p};
    console.log("Login request:", url, body);
    
    const r=await fetch(url,{method:"POST",headers:AUTH_HDR,body:JSON.stringify(body)});
    console.log("Login response status:", r.status);
    
    const d=await r.json();
    console.log("Login response:", d);
    
    if(!r.ok){err.textContent="Login gagal: "+(d.error_description||"cek email/password");return;}
    
    console.log("Saving token:", d.access_token ? d.access_token.substring(0,20)+"..." : "null");
    localStorage.setItem("joy_token",d.access_token);
    localStorage.setItem("joy_user",JSON.stringify(d.user));
    CURRENT_USER=d.user;
    TOKEN=d.access_token;
    
    checkAuth();
  }catch(x){console.error("Login error:",x);err.textContent="Koneksi gagal. Cek internet.";}
}

function doLogout(){console.log("=== doLogout ===");localStorage.removeItem("joy_token");localStorage.removeItem("joy_user");TOKEN=null;location.reload();}
function startPoll(){if(POLL)clearInterval(POLL);POLL=setInterval(()=>{if(USER_ROLE&&getToken())loadAllData();},15000);}

async function loadAllData(){
  if(!getToken()){showLogin();return;}
  try{
    const [p,tv,ta,es,pt,prod,log,chat,setRes,teamRes,divRes]=await Promise.all([
      fetch(`${SB_URL}/rest/v1/products?select=*`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/transactions?select=amount&status=eq.verified`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&order=created_at.desc&limit=10`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/escalations?select=*&resolved=eq.false`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&status=eq.pending`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/submissions?select=*&order=created_at.desc`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/activity_logs?select=*&order=created_at.desc&limit=6`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/director_chat?select=*&order=created_at.asc`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/settings?select=*`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/team?select=*`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
      fetch(`${SB_URL}/rest/v1/divisions?select=*,agencies(*)`,{headers:authHeaders()}).then(r=>r.json()).catch(()=>[]),
    ]);
    DATA.saldo=(tv||[]).reduce((s,t)=>s+Number(t.amount),0);
    DATA.produkLive=(p||[]).filter(x=>x.status==="live").length;
    DATA.eskalasi=es||[];DATA.pendingTx=pt||[];DATA.products=prod||[];DATA.logs=log||[];DATA.chats=chat||[];DATA.team=teamRes||[];DATA.divisions=divRes||[];
    DATA.settings={};(setRes||[]).forEach(s=>{try{DATA.settings[s.key]=JSON.parse(s.value);}catch(e){}});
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

document.getElementById("btnSettings").onclick=()=>{if(USER_ROLE!=='founder'){toast("Hanya Founder.","err");return;}document.getElementById("settingsModal").classList.add("active");const t=DATA.settings.theme||{};document.getElementById("setAccent").value=t.accent||"#C2924A";document.getElementById("setLoginBg").value=t.login_bg||"";document.getElementById("setLogo").value=t.logo||"";document.getElementById("setRules").value=DATA.settings.rules||"";};
function closeSettings(){document.getElementById("settingsModal").classList.remove("active");}
function switchTab(id){document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));document.querySelectorAll(".tab-content").forEach(t=>t.classList.remove("active"));document.getElementById(id).classList.add("active");event.target.classList.add("active");}
async function addTeamMember(){const email=document.getElementById("newTeamEmail").value.trim(),role=document.getElementById("newTeamRole").value,mods=Array.from(document.querySelectorAll("#tabTeam .module-check input:checked")).map(c=>c.value);if(!email)return toast("Isi email","err");const uid=prompt("User ID (UUID):");if(!uid)return;try{await fetch(`${SB_URL}/rest/v1/team`,{method:"POST",headers:authHeaders(),body:JSON.stringify({id:uid,email,role,allowed_modules:mods})});toast("Tim ditambahkan.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function removeTeam(id){if(!confirm("Hapus dari tim?"))return;try{await fetch(`${SB_URL}/rest/v1/team?id=eq.${id}`,{method:"DELETE",headers:authHeaders()});toast("Dihapus.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function createAccount(){const email=document.getElementById("newAccEmail").value.trim(),pass=document.getElementById("newAccPass").value,role=document.getElementById("newAccRole").value,mods=Array.from(document.querySelectorAll("#tabBuatAkun .module-check input:checked")).map(c=>c.value),msg=document.getElementById("createAccMsg");msg.textContent="";msg.style.color="var(--text-dim)";if(!email||!pass){msg.textContent="Email & password wajib.";msg.style.color="var(--fail)";return;}if(pass.length<6){msg.textContent="Password min 6.";msg.style.color="var(--fail)";return;}if(!mods.length){msg.textContent="Pilih 1 modul.";msg.style.color="var(--fail)";return;}if(!confirm(`Buat ${email} (${role})?`))return;msg.textContent="Membuat...";try{const ar=await fetch(`${SB_URL}/auth/v1/signup`,{method:"POST",headers:AUTH_HDR,body:JSON.stringify({email,password:pass})});const ad=await ar.json();if(!ar.ok){msg.textContent="Gagal: "+(ad.error_description||"email sudah ada");msg.style.color="var(--fail)";return;}await fetch(`${SB_URL}/rest/v1/team`,{method:"POST",headers:authHeaders(),body:JSON.stringify({id:ad.user.id,email:ad.user.email,role,allowed_modules:mods})});msg.textContent=`✅ ${email} dibuat.`;msg.style.color="var(--pass)";document.getElementById("newAccEmail").value="";document.getElementById("newAccPass").value="";loadAllData();}catch(e){msg.textContent="Error: "+e.message;msg.style.color="var(--fail)";}}
async function removeAccount(id,email){if(!confirm(`Hapus ${email}?`))return;try{await fetch(`${SB_URL}/rest/v1/team?id=eq.${id}`,{method:"DELETE",headers:authHeaders()});toast("Dihapus.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function saveTheme(){const v={accent:document.getElementById("setAccent").value,login_bg:document.getElementById("setLoginBg").value,logo:document.getElementById("setLogo").value};try{await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...authHeaders(),"Prefer":"resolution=merge-duplicates"},body:JSON.stringify({key:"theme",value:v})});toast("Disimpan.","ok");closeSettings();loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function saveRules(){const v=document.getElementById("setRules").value;try{await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...authHeaders(),"Prefer":"resolution=merge-duplicates"},body:JSON.stringify({key:"rules",value:v})});toast("Disimpan.","ok");closeSettings();loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function resetData(){if(USER_ROLE!=='founder')return toast("Hanya Founder.","err");if(!confirm("Yakin hapus SEMUA data?"))return;if(!confirm("Konfirmasi lagi: hapus permanen?"))return;try{await fetch(`${SB_URL}/rest/v1/activity_logs`,{method:"DELETE",headers:authHeaders()});await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"DELETE",headers:authHeaders()});await fetch(`${SB_URL}/rest/v1/submissions`,{method:"DELETE",headers:authHeaders()});await fetch(`${SB_URL}/rest/v1/transactions`,{method:"DELETE",headers:authHeaders()});toast("Data direset.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}

async function sendChat(){
  const i=document.getElementById("chatInput"),m=i.value.trim();if(!m)return;
  try{
    await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:authHeaders(),body:JSON.stringify({sender:"founder",message:m})});
    i.value="";loadAllData();
    let reply="Maaf, sistem gangguan.";
    try{
      const r=await fetch(FN_CHAT,{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+getToken(),"Content-Type":"application/json"},body:JSON.stringify({message:m})});
      const d=await r.json();reply=d.reply||reply;
    }catch(e){console.error("Function error:",e);}
    await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:authHeaders(),body:JSON.stringify({sender:"director",message:reply})});
    loadAllData();
  }catch(e){toast("Gagal kirim: "+e.message,"err");}
}
async function clearChat(){if(!confirm("Hapus semua chat?"))return;try{await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"DELETE",headers:authHeaders()});toast("Chat dihapus.","ok");loadAllData();}catch(e){toast("Gagal hapus chat: "+e.message,"err");}}
async function clearLogs(){if(!confirm("Hapus semua log?"))return;try{await fetch(`${SB_URL}/rest/v1/activity_logs`,{method:"DELETE",headers:authHeaders()});toast("Log dihapus.","ok");loadAllData();}catch(e){toast("Gagal hapus log: "+e.message,"err");}}
async function confirmDana(id){try{await fetch(`${SB_URL}/rest/v1/transactions?id=eq.${id}`,{method:"PATCH",headers:authHeaders(),body:JSON.stringify({status:"verified"})});toast("Dana dicatat.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function hapusProduk(id,title){if(USER_ROLE!=='founder')return toast("Hanya Founder.","err");if(!confirm(`Hapus "${title}"?`))return;try{await fetch(`${SB_URL}/rest/v1/submissions?id=eq.${id}`,{method:"DELETE",headers:authHeaders()});toast("Produk dihapus.","ok");loadAllData();}catch(e){toast("Gagal hapus: "+e.message,"err");}}
async function handleEskalasi(id){try{await fetch(`${SB_URL}/rest/v1/escalations?id=eq.${id}`,{method:"PATCH",headers:authHeaders(),body:JSON.stringify({resolved:true})});toast("Keputusan dicatat.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
async function sendChatFile(){const f=document.getElementById("chatFile").files[0];if(!f)return;try{const r=await fetch(`${SB_URL}/storage/v1/object/chat_files/${Date.now()}_${f.name}`,{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+getToken()},body:f});if(!r.ok)throw new Error("Upload gagal: "+r.status);const url=`${SB_URL}/storage/v1/object/public/chat_files/${Date.now()}_${f.name}`;await fetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:authHeaders(),body:JSON.stringify({sender:"founder",message:"File terkirim",file_url:url,file_name:f.name})});toast("File terkirim.","ok");loadAllData();}catch(e){toast("Gagal: "+e.message,"err");}}
let recognition=null;
function toggleVoice(){const b=document.getElementById("btnVoice");if(!recognition){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){toast("Browser tidak support voice.","err");return;}recognition=new SR();recognition.lang="id-ID";recognition.continuous=false;recognition.onresult=e=>{document.getElementById("chatInput").value+=e.results[0][0].transcript+" ";};recognition.onend=()=>b.classList.remove("recording");}if(b.classList.contains("recording")){recognition.stop();}else{recognition.start();b.classList.add("recording");}}

let currentPage=0;const totalPages=2;
function goToPage(p){if(p<0||p>=totalPages)return;currentPage=p;document.getElementById("swipeContainer").style.transform=`translateX(-${p*100}vw)`;document.querySelectorAll(".swipe-dot").forEach((d,i)=>d.classList.toggle("active",i===p));}
let touchStartX=0;
document.getElementById("swipeWrapper").addEventListener("touchstart",e=>{touchStartX=e.changedTouches[0].screenX;},{passive:true});
document.getElementById("swipeWrapper").addEventListener("touchend",e=>{const d=touchStartX-e.changedTouches[0].screenX;if(Math.abs(d)>50){if(d>0)goToPage(currentPage+1);else goToPage(currentPage-1);}},{passive:true});

checkAuth();
