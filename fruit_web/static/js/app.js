// ===== Elements =====
const fileInput = document.getElementById("file");
const browseBtn = document.getElementById("browse");
const drop = document.getElementById("drop");
const previewImg = document.getElementById("previewImg");
const removeBtn = document.getElementById("removeBtn");
const analyzeBtn = document.getElementById("analyzeBtn");

const badge = document.getElementById("badge");
const fruitText = document.getElementById("fruitText");
const confText = document.getElementById("confText");
const confBar = document.getElementById("confBar");

const freshText = document.getElementById("freshText");
const freshBar = document.getElementById("freshBar");
const rottenText = document.getElementById("rottenText");
const rottenBar = document.getElementById("rottenBar");

let currentFile = null;

// ===== Upload handlers =====
browseBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  fileInput.click();
});

drop?.addEventListener("click", () => fileInput.click());

drop?.addEventListener("dragover", (e) => {
  e.preventDefault();
  drop.style.opacity = "0.85";
});

drop?.addEventListener("dragleave", () => {
  drop.style.opacity = "1";
});

drop?.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.style.opacity = "1";
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) setFile(f);
});

fileInput?.addEventListener("change", () => {
  const f = fileInput.files && fileInput.files[0];
  if (f) setFile(f);
});

removeBtn?.addEventListener("click", () => {
  currentFile = null;
  fileInput.value = "";
  previewImg.src = "";
  previewImg.style.display = "none";
  removeBtn.style.display = "none";
  analyzeBtn.disabled = true;
});

function setFile(f) {
  if (!f.type.startsWith("image/")) {
    alert("กรุณาเลือกไฟล์รูปภาพ");
    return;
  }
  currentFile = f;
  previewImg.src = URL.createObjectURL(f);
  previewImg.style.display = "block";
  removeBtn.style.display = "inline-block";
  analyzeBtn.disabled = false;
}

// ===== UI update helper (ใช้ทั้ง Analyze และ Live) =====
function updateUI(data) {
  badge.textContent = data.label;
  fruitText.textContent = data.fruit;

  if (data.label === "Rotten") badge.classList.add("red");
  else badge.classList.remove("red");

  confText.textContent = Number(data.confidence).toFixed(2) + "%";
  confBar.style.width = data.confidence + "%";

  freshText.textContent = Number(data.fresh_pct).toFixed(2) + "%";
  freshBar.style.width = data.fresh_pct + "%";

  rottenText.textContent = Number(data.rotten_pct).toFixed(2) + "%";
  rottenBar.style.width = data.rotten_pct + "%";
}

// ===== Analyze (manual) =====
analyzeBtn?.addEventListener("click", async () => {
  if (!currentFile) {
    alert("กรุณาเลือกรูปก่อน");
    return;
  }

  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "Analyzing...";

  const form = new FormData();
  form.append("image", currentFile);

  try {
    const res = await fetch("/predict", { method: "POST", body: form });

    let data = {};
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("application/json")) data = await res.json();
    else data = { error: await res.text() };

    if (!res.ok) throw new Error(data.error || "Predict failed");

    updateUI(data);
  } catch (err) {
    alert(err.message);
    console.error(err);
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Analyze Image →";
  }
});

// ===== Camera (Laptop) =====
const cam = document.getElementById("cam");
const canvas = document.getElementById("canvas");
const startCamBtn = document.getElementById("startCam");
const snapBtn = document.getElementById("snap");
const stopCamBtn = document.getElementById("stopCam");
const resSelect = document.getElementById("res");
const camSelect = document.getElementById("camSelect");
const flipBtn = document.getElementById("flip");

// ✅ Live buttons (ต้องมีใน HTML)
const liveOnBtn = document.getElementById("liveOn");
const liveOffBtn = document.getElementById("liveOff");

let stream = null;
let devices = [];
let currentDeviceId = null;

let liveTimer = null;
let isLive = false;

function parseRes(val) {
  const [w, h] = val.split("x").map(Number);
  return { width: w, height: h };
}

async function listCameras() {
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    devices = all.filter(d => d.kind === "videoinput");

    if (!camSelect) return;
    camSelect.innerHTML = "";

    devices.forEach((d, idx) => {
      const opt = document.createElement("option");
      opt.value = d.deviceId;
      opt.textContent = d.label || `Camera ${idx + 1}`;
      camSelect.appendChild(opt);
    });

    camSelect.disabled = devices.length <= 1;
    if (flipBtn) flipBtn.disabled = devices.length <= 1;

    if (devices.length > 0 && !currentDeviceId) {
      currentDeviceId = devices[0].deviceId;
      camSelect.value = currentDeviceId;
    }
  } catch (e) {
    console.warn("enumerateDevices failed:", e);
  }
}

function stopLive() {
  isLive = false;
  badge.classList.remove("live");

  if (liveTimer) {
    clearInterval(liveTimer);
    liveTimer = null;
  }

  if (liveOnBtn) liveOnBtn.disabled = !stream;
  if (liveOffBtn) liveOffBtn.disabled = true;
}

async function startCamera(deviceId = null) {
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      alert("Browser นี้ไม่รองรับการเปิดกล้อง");
      return;
    }

    // stop old stream + stop live
    stopLive();
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }

    // constraints
    const baseConstraints = { video: true, audio: false };
    const { width, height } = resSelect ? parseRes(resSelect.value) : { width: 1280, height: 720 };

    const constraints = {
      video: {
        width: { ideal: width },
        height: { ideal: height },
        deviceId: deviceId ? { exact: deviceId } : undefined
      },
      audio: false
    };

    // try detailed then fallback
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (e1) {
      console.warn("Try detailed constraints failed, fallback video:true", e1);
      stream = await navigator.mediaDevices.getUserMedia(baseConstraints);
    }

    cam.srcObject = stream;

    await listCameras();

    if (snapBtn) snapBtn.disabled = false;
    if (stopCamBtn) stopCamBtn.disabled = false;
    if (startCamBtn) startCamBtn.textContent = "Restart Camera";

    // enable live buttons
    if (liveOnBtn) liveOnBtn.disabled = false;
    if (liveOffBtn) liveOffBtn.disabled = true;

  } catch (e) {
    console.error("Camera error:", e);
    alert(
      "เปิดกล้องไม่ได้: " + (e.name || "") + " - " + (e.message || "") +
      "\n\nเช็คเร็ว:\n" +
      "1) อนุญาตกล้อง (icon 🔒 ข้าง URL → Camera = Allow)\n" +
      "2) ปิด Zoom/Teams/Line/OBS ที่ใช้กล้อง\n" +
      "3) Windows Settings → Privacy → Camera = On\n" +
      "4) รีเฟรชหน้าแล้วลองใหม่"
    );
  }
}

function stopCamera() {
  stopLive();

  if (stream) {
    stream.getTracks().forEach(t => t.stop());
    stream = null;
    cam.srcObject = null;
  }
  if (snapBtn) snapBtn.disabled = true;
  if (stopCamBtn) stopCamBtn.disabled = true;
  if (startCamBtn) startCamBtn.textContent = "Start Camera";

  if (liveOnBtn) liveOnBtn.disabled = true;
  if (liveOffBtn) liveOffBtn.disabled = true;
}

startCamBtn?.addEventListener("click", async () => {
  await startCamera(currentDeviceId);
});

stopCamBtn?.addEventListener("click", () => {
  stopCamera();
});

resSelect?.addEventListener("change", async () => {
  if (stream) await startCamera(currentDeviceId);
});

camSelect?.addEventListener("change", async () => {
  currentDeviceId = camSelect.value;
  if (stream) await startCamera(currentDeviceId);
});

flipBtn?.addEventListener("click", async () => {
  if (devices.length <= 1) return;
  const idx = devices.findIndex(d => d.deviceId === currentDeviceId);
  const next = devices[(idx + 1) % devices.length];
  currentDeviceId = next.deviceId;
  if (camSelect) camSelect.value = currentDeviceId;
  if (stream) await startCamera(currentDeviceId);
});

// Capture -> ใช้เหมือน upload
snapBtn?.addEventListener("click", () => {
  if (!stream) return;

  const vw = cam.videoWidth;
  const vh = cam.videoHeight;
  if (!vw || !vh) {
    alert("กล้องยังไม่พร้อม ลองใหม่อีกครั้ง");
    return;
  }

  canvas.width = vw;
  canvas.height = vh;

  const ctx = canvas.getContext("2d");
  ctx.drawImage(cam, 0, 0, vw, vh);

  canvas.toBlob((blob) => {
    const file = new File([blob], "camera.jpg", { type: "image/jpeg" });
    setFile(file);
  }, "image/jpeg", 0.95);
});

// ===== Live Detect (Realtime) =====
async function predictFromCameraFrame() {
  if (!stream || !cam.videoWidth || !cam.videoHeight) return;

  // ลดขนาดเพื่อให้เร็ว (สำคัญ)
  const targetW = 320;
  const ratio = cam.videoHeight / cam.videoWidth;
  const targetH = Math.round(targetW * ratio);

  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(cam, 0, 0, targetW, targetH);

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85)
  );

  const form = new FormData();
  form.append("image", new File([blob], "frame.jpg", { type: "image/jpeg" }));

  const res = await fetch("/predict", { method: "POST", body: form });

  let data = {};
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) data = await res.json();
  else data = { error: await res.text() };

  if (!res.ok) throw new Error(data.error || "Predict failed");

  updateUI(data);
}

liveOnBtn?.addEventListener("click", () => {
  if (!stream) {
    alert("กรุณา Start Camera ก่อน");
    return;
  }
  if (isLive) return;

  isLive = true;
  badge.classList.add("live");
  liveOnBtn.disabled = true;
  liveOffBtn.disabled = false;

  // ทำนายทุก 1000ms (ปรับได้ 700–1500)
  liveTimer = setInterval(async () => {
    try {
      await predictFromCameraFrame();
    } catch (e) {
      console.error(e);
    }
  }, 1000);
});

liveOffBtn?.addEventListener("click", () => {
  stopLive();
});

// เตรียมรายชื่อกล้อง (ชื่ออาจจะว่างจนกว่าจะอนุญาตกล้อง)
if (navigator.mediaDevices?.enumerateDevices) {
  listCameras();
}