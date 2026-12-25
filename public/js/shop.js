const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const fmt=n=>"Rp "+Number(n).toLocaleString("id-ID");

function escapeHtml(value){
  return String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
}

(async()=>{
  const g=document.getElementById("grid");
  try{
    const r=await fetch(`${SB_URL}/rest/v1/products?select=*&status=eq.live&order=created_at.desc`,{headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY}});
    if(!r.ok) throw new Error("Gagal memuat katalog.");
    const p=await r.json();
    if(!p.length){g.innerHTML='<div class="empty">Belum ada produk live.</div>';return;}
    g.innerHTML=p.map(x=>`<div class="card"><div class="type">${escapeHtml(x.type)}</div><h3>${escapeHtml(x.name||x.title)}</h3><div class="desc">Pembayaran diverifikasi sebelum file dikirim.</div><div class="price">${fmt(x.price)}</div><a class="btn" href="checkout.html?product=${encodeURIComponent(x.id)}">Beli Sekarang</a></div>`).join("");
  }catch(error){
    g.innerHTML=`<div class="empty">Toko sementara tidak dapat dimuat.<br><span class="note">${escapeHtml(error.message)}</span></div>`;
  }
})();
