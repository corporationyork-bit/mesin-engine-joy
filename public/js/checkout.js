const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const H={apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"};
const MANDIRI="1180013000012";
const PAYPAL="https://www.paypal.me/akurniasandy";
const fmt=n=>"Rp "+Number(n).toLocaleString("id-ID");
const pid=new URLSearchParams(location.search).get("product");
let product=null;

async function load(){
  const r=await fetch(`${SB_URL}/rest/v1/products?select=*&id=eq.${pid}`,{headers:H});
  product=(await r.json())[0];
  if(!product){document.getElementById("main").innerHTML='<div class="card"><h3>Produk tidak ditemukan</h3></div>';return;}
  render();
}
function render(){
  document.getElementById("main").innerHTML=`
    <div class="card"><h3>${product.name}</h3><div class="note">${product.type} · ${product.model}</div><div class="price">${fmt(product.price)}</div></div>
    <div class="card"><label>Nama / Email pembeli</label><input id="buyer" placeholder="nama atau email"/></div>
    <div class="card"><h3>💳 Mandiri</h3><div class="note">Transfer ke rekening:</div><div class="acc">${MANDIRI} a.n. AKURNIA SANDY</div><div class="note">Setelah transfer, unggah bukti:</div><input type="file" id="proof" accept="image/*"/><button class="btn" onclick="payMandiri()">Bayar via Mandiri</button></div>
    <div class="card"><h3>🅿️ PayPal</h3><div class="note">Klik tombol, bayar ${fmt(product.price)}, lalu konfirmasi.</div><button class="btn pp" onclick="openPaypal()">Buka PayPal</button><button class="btn" onclick="payPaypal()">Saya sudah bayar via PayPal</button></div>`;
}
function openPaypal(){window.open(`${PAYPAL}/${product.price}`,"_blank");}
async function uploadProof(){
  const f=document.getElementById("proof").files[0]; if(!f) return null;
  const r=await fetch(`${SB_URL}/storage/v1/object/proofs/${Date.now()}_${f.name}`,{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:f});
  if(!r.ok) return null;
  return `${SB_URL}/storage/v1/object/public/proofs/${Date.now()}_${f.name}`;
}
async function createTx(method,status,proof){
  const buyer=document.getElementById("buyer").value||"anonim";
  const r=await fetch(`${SB_URL}/rest/v1/transactions`,{method:"POST",headers:{...H,"Prefer":"return=minimal"},body:JSON.stringify({product_id:pid,amount:product.price,method,status,buyer_name:buyer,proof_url:proof})});
  if(r.ok){document.getElementById("main").innerHTML=`<div class="card ok">✅ Pesanan dibuat.<br><span class="note">Status: ${status}. Founder akan konfirmasi dana masuk, lalu file dikirim.</span></div>`;}
  else alert("Gagal: "+await r.text());
}
async function payMandiri(){const p=await uploadProof();createTx("mandiri","pending",p);}
function payPaypal(){createTx("paypal","pending",null);}
load();
