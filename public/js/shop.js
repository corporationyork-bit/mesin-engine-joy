const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const fmt=n=>"Rp "+Number(n).toLocaleString("id-ID");
(async()=>{
  const r=await fetch(`${SB_URL}/rest/v1/products?select=*&status=eq.live&order=created_at.desc`,{headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY}});
  const p=await r.json();
  const g=document.getElementById("grid");
  if(!p.length){g.innerHTML='<div class="empty">Belum ada produk live.</div>';return;}
  g.innerHTML=p.map(x=>`<div class="card"><div class="type">${x.type}</div><h3>${x.name}</h3><div class="desc">Klik untuk beli. File dikirim setelah pembayaran terverifikasi.</div><div class="price">${fmt(x.price)}</div><a class="btn" href="checkout.html?product=${x.id}">Beli Sekarang</a></div>`).join("");
})();
