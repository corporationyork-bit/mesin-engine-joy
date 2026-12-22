const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const HDR={apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"};

let DATA={saldo:0,produkLive:0,butuhKeputusan:0,eskalasi:[],qc:[],keuangan:[],pendingTx:[]};
const fmt=n=>"Rp "+Number(n).toLocaleString("id-ID");
const rel=iso=>{const m=Math.floor((Date.now()-new Date(iso).getTime())/60000);if(m<1)return"baru saja";if(m<60)return m+" menit lalu";const h=Math.floor(m/60);if(h<24)return h+" jam lalu";return Math.floor(h/24)+" hari lalu";};

async function loadDashboard(){
  const [p,tv,ta,es]=await Promise.all([
    fetch(`${SB_URL}/rest/v1/products?select=*&order=created_at.desc`,{headers:HDR}).then(r=>r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=amount&status=eq.verified`,{headers:HDR}).then(r=>r.json()),
    fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&order=created_at.desc&limit=10`,{headers:HDR}).then(r=>r.json()),
    fetch(`${SB_URL}/rest/v1/escalations?select=*&resolved=eq.false&order=created_at.desc`,{headers:HDR}).then(r=>r.json()),
  ]);
  const pt=await fetch(`${SB_URL}/rest/v1/transactions?select=*,products(name)&status=eq.pending&order=created_at.desc`,{headers:HDR}).then(r=>r.json());
  DATA.saldo=(tv||[]).reduce((s,t)=>s+Number(t.amount),0);
  DATA.produkLive=(p||[]).filter(x=>x.status==="live").length;
  DATA.butuhKeputusan=(es||[]).length+(pt||[]).length;
  DATA.eskalasi=es||[];
  DATA.pendingTx=pt||[];
  DATA.qc=(p||[]).filter(x=>x.qc_score!=null).map(x=>({name:x.name,score:x.qc_score,status:x.qc_status}));
  DATA.keuangan=(ta||[]).map(t=>({product:t.products?.name||"Unknown",amount:Number(t.amount),method:t.method,status:t.status,time:rel(t.created_at)}));
  renderAll();
}

function renderAll(){renderMetrics();renderNotif();renderEskalasi();renderDanaMasuk();renderQC();renderKeuangan();}
function renderMetrics(){
  document.getElementById("mSaldo").textContent=fmt(DATA.saldo);
  document.getElementById("mProduk").textContent=DATA.produkLive;
  document.getElementById("mKeputusan").textContent=DATA.butuhKeputusan;
}
function renderNotif(){
  const list=document.getElementById("notifList");
  const notifs=[
    ...DATA.keuangan.map(k=>({text:`Produk "${k.product}" — ${fmt(k.amount)} (${k.method}).`,time:k.time,read:k.status==="verified"})),
    ...DATA.eskalasi.map(e=>({text:`Direktur butuh keputusan: ${e.message}`,time:rel(e.created_at),read:false})),
    ...DATA.pendingTx.map(t=>({text:`Dana masuk ${fmt(t.amount)} dari ${t.buyer_name||"anonim"} (${t.method}). Konfirmasi untuk catat ke Keuangan.`,time:rel(t.created_at),read:false})),
  ];
  document.getElementById("bellDot").hidden=notifs.filter(n=>!n.read).length===0;
  list.innerHTML=notifs.length?notifs.map(n=>`<li class="notif-item" style="${n.read?"opacity:.6":""}"><div>${n.text}</div><div class="time">${n.time}</div></li>`).join(""):'<li class="notif-item">Tidak ada notifikasi.</li>';
}
function renderEskalasi(){
  const list=document.getElementById("listEskalasi");
  document.getElementById("tagEskalasi").textContent=`${DATA.eskalasi.length} butuh keputusan`;
  list.innerHTML=DATA.eskalasi.length?DATA.eskalasi.map(e=>`<li><div class="item-head"><span class="item-title">${e.kind.toUpperCase()}: ${e.message}</span><span class="tag warn">Butuh keputusan</span></div><div class="item-meta">${rel(e.created_at)}</div><div class="item-actions"><button class="btn primary" onclick="handleEskalasi('${e.id}','setuju')">Setujui</button><button class="btn" onclick="handleEskalasi('${e.id}','tolak')">Tolak</button><button class="btn" onclick="handleEskalasi('${e.id}','tanya')">Minta Penjelasan</button></div></li>`).join(""):'<li class="empty">Belum ada keputusan yang butuh Anda.</li>';
}
function renderDanaMasuk(){
  const list=document.getElementById("listDana");
  document.getElementById("tagDana").textContent=`${DATA.pendingTx.length} menunggu konfirmasi`;
  if(!DATA.pendingTx.length){list.innerHTML='<li class="empty">Tidak ada dana menunggu konfirmasi.</li>';return;}
  list.innerHTML=DATA.pendingTx.map(t=>`<li><div class="item-head"><span class="item-title">${t.products?.name||"?"} — ${fmt(t.amount)}</span><span class="tag warn">Menunggu</span></div><div class="item-meta">${t.buyer_name||"anonim"} · ${t.method}${t.proof_url?' · <a href="'+t.proof_url+'" target="_blank" style="color:var(--accent)">lihat bukti</a>':''} · ${rel(t.created_at)}</div><button class="btn primary" onclick="confirmDana('${t.id}')">Konfirmasi Dana Masuk</button></li>`).join("");
}
function renderQC(){
  const list=document.getElementById("listQC");
  list.innerHTML=DATA.qc.length?DATA.qc.map(q=>{const cls=q.status==="LOLOS"?"pass":q.status==="REVISI"?"warn":"fail";return`<li><div class="item-head"><span class="item-title">${q.name}</span><span class="badge ${cls}">${q.status}</span></div><div class="item-meta">Skor: ${q.score}/100</div></li>`;}).join(""):'<li class="empty">Belum ada produk di-QC.</li>';
}
function renderKeuangan(){
  const list=document.getElementById("listKeuangan");
  list.innerHTML=DATA.keuangan.length?DATA.keuangan.map(k=>`<li><div class="item-head"><span class="item-title">${k.product}</span><span style="color:var(--pass);font-weight:600">+${fmt(k.amount)}</span></div><div class="item-meta">${k.method} · ${k.status} · ${k.time}</div></li>`).join(""):'<li class="empty">Belum ada transaksi.</li>';
}

async function handleEskalasi(id,action){
  await fetch(`${SB_URL}/rest/v1/escalations?id=eq.${id}`,{method:"PATCH",headers:HDR,body:JSON.stringify({resolved:true})});
  alert(`Eskalasi ${action} — tersimpan.`);
  loadDashboard();
}
async function confirmDana(id){
  await fetch(`${SB_URL}/rest/v1/transactions?id=eq.${id}`,{method:"PATCH",headers:HDR,body:JSON.stringify({status:"verified"})});
  alert("Dana masuk dicatat Keuangan. Saldo update.");
  loadDashboard();
}

const bellBtn=document.getElementById("bellBtn"),notifPanel=document.getElementById("notifPanel");
bellBtn.addEventListener("click",()=>notifPanel.hidden=!notifPanel.hidden);
document.getElementById("markAllRead").addEventListener("click",()=>notifPanel.hidden=true);
document.addEventListener("click",e=>{if(!notifPanel.contains(e.target)&&!bellBtn.contains(e.target))notifPanel.hidden=true;});

loadDashboard();
