const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const H={apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"};
const MANDIRI="1180013000012";
const PAYPAL="https://www.paypal.me/akurniasandy";
const fmt=n=>"Rp "+Number(n).toLocaleString("id-ID");
const pid=new URLSearchParams(location.search).get("product");
let product=null;
let submitting=false;

function escapeHtml(value){
  return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
}

async function load(){
  try{
    if(!pid) throw new Error("Produk tidak dipilih.");
    const r=await fetch(`${SB_URL}/rest/v1/products?select=*&id=eq.${encodeURIComponent(pid)}&status=eq.live`,{headers:H});
    if(!r.ok) throw new Error("Gagal memuat produk.");
    const rows=await r.json();
    product=rows[0];
    if(!product) throw new Error("Produk tidak ditemukan atau belum live.");
    render();
  }catch(error){
    document.getElementById("main").innerHTML=`<div class="card"><h3>Checkout tidak tersedia</h3><p class="note">${escapeHtml(error.message)}</p><a class="btn" href="shop.html">Kembali ke toko</a></div>`;
  }
}

function render(){
  document.getElementById("main").innerHTML=`
    <div class="card"><h3>${escapeHtml(product.name||product.title)}</h3><div class="note">${escapeHtml(product.type||"")} · ${escapeHtml(product.model||"")}</div><div class="price">${fmt(product.price)}</div></div>
    <div class="card"><label for="buyer">Nama pembeli</label><input id="buyer" autocomplete="name" maxlength="100" placeholder="Nama lengkap"/>
      <label for="buyerEmail" style="display:block;margin-top:10px">Email untuk pengiriman produk</label><input id="buyerEmail" type="email" autocomplete="email" maxlength="160" placeholder="nama@email.com"/></div>
    <div class="card"><h3>💳 Mandiri</h3><div class="note">Transfer tepat ${fmt(product.price)} ke rekening:</div><div class="acc">${MANDIRI}<br>a.n. AKURNIA SANDY</div><div class="note">Unggah bukti transfer (JPG, PNG, atau WebP, maks. 5 MB).</div><input type="file" id="proof" accept="image/jpeg,image/png,image/webp"/><button class="btn" id="mandiriBtn" onclick="payMandiri()">Kirim bukti & buat pesanan</button></div>
    <div class="card"><h3>🅿️ PayPal</h3><div class="note">Bayar ${fmt(product.price)} melalui PayPal. Masukkan kode/referensi transaksi untuk diverifikasi.</div><button class="btn pp" type="button" onclick="openPaypal()">Buka pembayaran PayPal</button><label for="paypalRef" style="display:block;margin-top:10px">Referensi PayPal</label><input id="paypalRef" maxlength="100" placeholder="Contoh: 8XY12345AB"/><button class="btn" id="paypalBtn" onclick="payPaypal()">Konfirmasi pembayaran PayPal</button></div>`;
}

function openPaypal(){
  window.open(`${PAYPAL}/${encodeURIComponent(product.price)}`,"_blank","noopener,noreferrer");
}

async function uploadProof(){
  const f=document.getElementById("proof").files[0];
  if(!f) throw new Error("Bukti transfer wajib diunggah.");
  if(!["image/jpeg","image/png","image/webp"].includes(f.type)) throw new Error("Format bukti hanya JPG, PNG, atau WebP.");
  if(f.size>5*1024*1024) throw new Error("Ukuran bukti maksimal 5 MB.");
  const safeName=f.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const path=`proofs/${Date.now()}_${crypto.randomUUID()}_${safeName}`;
  const r=await fetch(`${SB_URL}/storage/v1/object/${path}`,{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":f.type,"x-upsert":"false"},body:f});
  if(!r.ok) throw new Error("Gagal mengunggah bukti transfer.");
  return path;
}

async function createTx(method,status,proof){
  if(submitting)return;
  const buyer=document.getElementById("buyer").value.trim();
  const email=document.getElementById("buyerEmail").value.trim();
  if(!buyer) throw new Error("Nama pembeli wajib diisi.");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email pembeli tidak valid.");
  const paypalRef=method==="paypal"?document.getElementById("paypalRef").value.trim():null;
  if(method==="paypal"&&!paypalRef) throw new Error("Referensi PayPal wajib diisi.");
  submitting=true;
  const button=document.getElementById(method==="paypal"?"paypalBtn":"mandiriBtn");
  if(button)button.disabled=true;
  try{
    const r=await fetch(`${SB_URL}/rest/v1/transactions`,{
      method:"POST",
      headers:{...H,"Prefer":"return=representation"},
      body:JSON.stringify({product_id:pid,amount:product.price,method,status,buyer_name:buyer,buyer_email:email,proof_url:proof,payment_reference:paypalRef})
    });
    if(!r.ok) throw new Error("Pesanan gagal dibuat: "+await r.text());
    const rows=await r.json();
    const tx=rows[0];
    const order=tx?.order_reference||tx?.id||"Tercatat";
    document.getElementById("main").innerHTML=`<div class="card ok">✅ Pesanan dibuat<br><span class="note">Kode pesanan: ${escapeHtml(order)}<br>Status: menunggu verifikasi.<br>Jangan membayar lagi. Konfirmasi akan dikirim ke email yang terdaftar.</span></div>`;
  }finally{
    submitting=false;
    if(button)button.disabled=false;
  }
}

async function payMandiri(){
  try{
    const p=await uploadProof();
    await createTx("mandiri","pending",p);
  }catch(error){alert(error.message||"Gagal membuat pesanan.");}
}

async function payPaypal(){
  try{await createTx("paypal","pending",null);}
  catch(error){alert(error.message||"Gagal membuat pesanan.");}
}

load();
