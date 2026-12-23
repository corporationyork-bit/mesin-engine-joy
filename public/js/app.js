const FOUNDER_HEADERS = () => ({
  "x-user-role": "founder",
  "x-founder-key": localStorage.getItem("FOUNDER_API_KEY") || "",
  "Content-Type": "application/json",
});

async function openOrDownloadAsset(productId, download = false) {
  const res = await fetch(`/api/assets/${productId}/url`);
  const data = await res.json();
  if (!res.ok || !data.url) return alert(data.error || "File tidak tersedia");
  if (download) {
    const a = document.createElement("a");
    a.href = data.url;
    a.download = "";
    a.click();
  } else {
    window.open(data.url, "_blank", "noopener,noreferrer");
  }
}

async function deleteAssetFile(productId, name) {
  if (!confirm(`Hapus file fisik "${name}" dari penyimpanan? Riwayat produk tetap disimpan.`)) return;
  const res = await fetch(`/api/assets/${productId}`, {
    method: "DELETE",
    headers: FOUNDER_HEADERS(),
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || "Gagal menghapus file");
  alert("File fisik dihapus; metadata tetap tersimpan.");
  location.reload();
}

function renderAssetActions(product) {
  const disabledAttr = product.file_deleted ? "disabled" : "";
  return `
    <div class="asset-actions">
      <button type="button" ${disabledAttr} onclick="openOrDownloadAsset('${product.id}', false)">Buka</button>
      <button type="button" ${disabledAttr} onclick="openOrDownloadAsset('${product.id}', true)">Unduh</button>
      <button type="button" ${disabledAttr} onclick="deleteAssetFile('${product.id}', '${String(product.name || "").replace(/'/g, "\\'")}')">Hapus dari Penyimpanan</button>
    </div>
  `;
}
