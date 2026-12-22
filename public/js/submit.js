const SB_URL="https://laukqlxtjvdtyftatoit.supabase.co";
const SB_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhdWtxbHh0anZkdHlmdGF0b2l0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MzczMzMsImV4cCI6MjExMzUxMzMzM30.zJT71-kI-bIXLDD1bJx_d57bRYDUg11XzTRbpWJdrQg";
const ANON={apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"};
let TOKEN=localStorage.getItem("joy_token")||null;
let UID=localStorage.getItem("joy_uid")||null;

// ============ AUTH ============
async function doSignup(){
  const email=document.getElementById("email").value.trim();
  const pass=document.getElementById("pass").value;
  const err=document.getElementById("authErr");err.textContent="";
  if(!email||!pass){err.textContent="Isi email & password.";return;}
  const r=await fetch(`${SB_URL}/auth/v1/signup`,{method:"POST",headers:ANON,body:JSON.stringify({email,password:pass})});
  const d=await r.json();
  if(!r.ok){err.textContent="Gagal: "+(d.error_description||d.msg||"coba login saja");return;}
  err.textContent="Akun dibuat. Silakan Login.";
}
async function doLogin(){
  const email=document.getElementById("email").value.trim();
  const pass=document.getElementById("pass").value;
  const err=document.getElementById("authErr");err.textContent="";
  const r=await fetch(`${SB_URL}/auth/v1/token?grant_type=password`,{method:"POST",headers:ANON,body:JSON.stringify({email,password:pass})});
  const d=await r.json();
  if(!r.ok){err.textContent="Login gagal: "+(d.error_description||"cek email/password");return;}
  TOKEN=d.access_token;UID=d.user.id;
  localStorage.setItem("joy_token",TOKEN);localStorage.setItem("joy_uid",UID);
  showForm();
}
function logout(){localStorage.removeItem("joy_token");localStorage.removeItem("joy_uid");TOKEN=null;UID=null;showAuth();}

// ============ UI ============
function showAuth(){document.getElementById("authBox").classList.remove("hidden");document.getElementById("formBox").classList.add("hidden");document.getElementById("doneBox").classList.add("hidden");}
function showForm(){document.getElementById("authBox").classList.add("hidden");document.getElementById("formBox").classList.remove("hidden");document.getElementById("doneBox").classList.add("hidden");}
function showDone(){document.getElementById("formBox").classList.add("hidden");document.getElementById("doneBox").classList.remove("hidden");}
function resetForm(){["title","desc"].forEach(id=>document.getElementById(id).value="");document.getElementById("pdf").value="";document.getElementById("cover").value="";for(let i=1;i<=7;i++)document.getElementById("c"+i).checked=false;showForm();}

// ============ UPLOAD FILE ============
async function uploadFile(file,bucket){
  const name=Date.now()+"_"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const r=await fetch(`${SB_URL}/storage/v1/object/${bucket}/${name}`,{
    method:"POST",
    headers:{apikey:SB_KEY,Authorization:"Bearer "+TOKEN,"Content-Type":file.type,"x-upsert":"false"},
    body:file
  });
  if(!r.ok) throw new Error("Upload gagal: "+await r.text());
  return `${SB_URL}/storage/v1/object/public/${bucket}/${name}`;
}

// ============ SUBMIT PRODUK ============
async function submitProduct(){
  const err=document.getElementById("formErr");err.textContent="";
  const title=document.getElementById("title").value.trim();
  const desc=document.getElementById("desc").value.trim();
  const type=document.getElementById("type").value;
  const pdf=document.getElementById("pdf").files[0];
  const cover=document.getElementById("cover").files[0];
  if(!title||!desc){err.textContent="Judul & deskripsi wajib diisi.";return;}
  if(!pdf){err.textContent="File PDF wajib diupload.";return;}
  if(!cover){err.textContent="Cover/thumbnail wajib diupload.";return;}

  err.textContent="Mengunggah file...";
  let pdfUrl,coverUrl;
  try{pdfUrl=await uploadFile(pdf,"products");coverUrl=await uploadFile(cover,"products");}
  catch(e){err.textContent=e.message;return;}

  const checklist={framework:document.getElementById("c1").checked,template:document.getElementById("c2").checked,database:document.getElementById("c3").checked,kalkulator:document.getElementById("c4").checked,studi_kasus:document.getElementById("c5").checked,cheat_sheet:document.getElementById("c6").checked,struktur:document.getElementById("c7").checked};
  const filled=Object.values(checklist).filter(Boolean).length;

  err.textContent="Mencatat ke database...";
  const r=await fetch(`${SB_URL}/rest/v1/submissions`,{
    method:"POST",
    headers:{apikey:SB_KEY,Authorization:"Bearer "+TOKEN,"Content-Type":"application/json","Prefer":"return=minimal"},
    body:JSON.stringify({creator_id:UID,title,description:desc,product_type:type,pdf_url:pdfUrl,cover_url:coverUrl,status:"SUBMITTED",qc_score:null,qc_data:{checklist,filled}})
  });
  if(!r.ok){err.textContent="Gagal simpan: "+await r.text();return;}
  showDone();
}

// auto-restore session
if(TOKEN&&UID)showForm();else showAuth();
