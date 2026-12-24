const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const isScreen = params.has("screen");
const adminKey = params.get("key"); // /?screen&key=XXXX shows remove buttons
document.body.classList.toggle("screen", isScreen);

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function ago(iso) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

// Mode badge: proves on screen which deployment you're hitting
async function loadHealth() {
  const b = $("#mode");
  try {
    const h = await (await fetch("/api/health")).json();
    b.textContent = h.mode === "easy" ? "⚡ Easy Mode · Amplify" : "🛠️ Manual Mode · EC2";
    b.dataset.mode = h.mode;
  } catch {
    b.textContent = "Offline";
  }
}

function card(i) {
  const photo = i.photoUrl
    ? `<img src="${i.photoUrl}" alt="${esc(i.title)}" loading="lazy" />`
    : `<div class="nophoto">📦</div>`;
  const action =
    i.status === "claimed"
      ? `<span class="tag">✅ Claimed${i.claimedBy ? " by " + esc(i.claimedBy) : ""}</span>`
      : isScreen ? `<span class="tag wait">Waiting for owner</span>`
      : `<button data-claim="${i.id}">This is mine!</button>`;
  const remove = isScreen && adminKey ? `<button class="remove" data-remove="${i.id}">✕</button>` : "";
  return `<article class="card ${i.status}">${remove}${photo}
    <div class="body">
      <h3>${esc(i.title)}</h3>
      <p>📍 ${esc(i.location)}</p>
      <p class="meta">${i.postedBy ? "by " + esc(i.postedBy) + " · " : ""}${ago(i.createdAt)}</p>
      ${action}
    </div></article>`;
}

let last = "";
async function loadItems() {
  try {
    const r = await fetch("/api/items");
    if (!r.ok) return;
    const items = await r.json();
    const json = JSON.stringify(items);
    if (json === last) return; // nothing changed, don't flicker
    last = json;
    $("#count").textContent = items.length;
    $("#items").innerHTML = items.length
      ? items.map(card).join("")
      : `<p class="empty">Nothing posted yet. Be the first!</p>`;
  } catch { /* try again on next poll */ }
}

// Phone photos are 3-8 MB. Shrink to ~1024px JPEG before upload.
async function shrink(file, max = 1024) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", 0.8));
  } catch {
    return file; // fall back to the original
  }
}

$("#photo").addEventListener("change", (e) => {
  const f = e.target.files[0];
  const p = $("#preview");
  if (!f) { p.hidden = true; return; }
  p.src = URL.createObjectURL(f);
  p.hidden = false;
  $("#photoLabel").textContent = "📷 Retake photo";
});

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn = $("#submit");
  const msg = $("#msg");
  btn.disabled = true;
  msg.textContent = "Posting…";
  try {
    const fd = new FormData(form);
    const f = $("#photo").files[0];
    fd.delete("photo");
    if (f) fd.append("photo", await shrink(f), "photo.jpg");
    const r = await fetch("/api/items", { method: "POST", body: fd });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `Error ${r.status}`);
    form.reset();
    $("#preview").hidden = true;
    $("#photoLabel").textContent = "📷 Take a photo";
    msg.textContent = "Posted! Look at the big screen 👀";
    await loadItems();
  } catch (err) {
    msg.textContent = `Could not post: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

$("#items").addEventListener("click", async (e) => {
  const claim = e.target.closest("[data-claim]");
  const remove = e.target.closest("[data-remove]");
  if (claim) {
    const name = prompt("Great! What's your first name?") ?? "";
    const r = await fetch(`/api/items/${claim.dataset.claim}/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!r.ok) alert("Someone already claimed this one 😅");
    await loadItems();
  }
  if (remove && confirm("Remove this post?")) {
    await fetch(`/api/items/${remove.dataset.remove}`, { method: "DELETE", headers: { "x-admin-key": adminKey } });
    await loadItems();
  }
});

if (isScreen) {
  const url = `${location.origin}/`;
  $("#url").textContent = url.replace(/^https?:\/\//, "");
  $("#qr").src = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encodeURIComponent(url)}`;
}

loadHealth();
loadItems();
setInterval(loadItems, 3000); // simple polling: good enough for a live demo
