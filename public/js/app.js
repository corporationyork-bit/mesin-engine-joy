async function sendChat(){
  const i=document.getElementById("chatInput"),m=i.value.trim();
  if(!m)return;
  try{
    await safeFetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:HDR,body:JSON.stringify({sender:"founder",message:m})});
    i.value="";
    loadAllData();
    
    // Panggil Gemini AI untuk balasan
    const apiKey=DATA.settings.api_key_direktur||"TEMPEL_API_KEY_GEMINI_DISINI";
    if(apiKey&&apiKey!=="TEMPEL_API_KEY_GEMINI_DISINI"){
      const sysPrompt="Kamu adalah Direktur JOY CORPORATION, asisten pribadi Founder (Ade). Tugasmu: Membantu manajemen produksi produk digital, QC, strategi harga, dan motivasi. Gaya bicara: Profesional, tegas, singkat, padat, dan solutif. Gunakan bahasa Indonesia.";
      const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({contents:[{parts:[{text:`${sysPrompt}\n\nPesan dari Founder: "${m}"`}]}]})
      });
      const d=await r.json();
      const reply=d.candidates?.[0]?.content?.parts?.[0]?.text||"Maaf, sistem sedang gangguan.";
      await safeFetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:HDR,body:JSON.stringify({sender:"director",message:reply})});
    }else{
      // Fallback kalau API key belum diisi
      await safeFetch(`${SB_URL}/rest/v1/director_chat`,{method:"POST",headers:HDR,body:JSON.stringify({sender:"director",message:"API Key Gemini belum diatur. Silakan update di settings."})});
    }
    loadAllData();
  }catch(e){toast("Gagal kirim: "+e.message,"err");}
}
