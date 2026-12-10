/* YOLO THẬT TRONG TRÌNH DUYỆT – mô hình YOLO26n (Ultralytics, huấn luyện sẵn trên COCO, 80 lớp), đầu vào 320 px
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   Cùng tệp mô hình sẽ nạp lên Pi 4 (bản Pi dùng NCNN). Ở đây chạy bằng ONNX Runtime Web (WebAssembly, 1 luồng).
   Chỉ tải khi người dùng bật chế độ “YOLO thật” (mô hình 9,8 MB + bộ chạy 11 MB, trình duyệt lưu đệm sau lần đầu).
   Đầu ra mô hình: [1, 84, 2100] = (cx, cy, w, h, 80 điểm lớp) – tự lọc ngưỡng + NMS theo lớp. */
(function (root) {
  "use strict";
  const COCO = ["person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch", "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink", "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush"];
  const S = 320, DIR = (document.currentScript && document.currentScript.src || location.href).replace(/[^/]*$/, "");
  let ss = null, dang = null, loi = null, tmp = null;
  const napScript = src => new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("không tải được " + src)); document.head.appendChild(s); });
  async function nap(baoTien) {
    if (ss) return ss; if (dang) return dang;
    dang = (async () => {
      if (!root.ort) { baoTien && baoTien("Đang tải bộ chạy ONNX (11 MB)…"); await napScript(DIR + "vendor/ort/ort.wasm.min.js"); }
      const ort = root.ort; ort.env.wasm.wasmPaths = DIR + "vendor/ort/"; ort.env.wasm.numThreads = 1;
      baoTien && baoTien("Đang tải mô hình YOLO26n (9,8 MB)…");
      ss = await ort.InferenceSession.create(DIR + "vendor/yolo/yolo26n-320.onnx", { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
      return ss;
    })().catch(e => { loi = e; dang = null; throw e; });
    return dang;
  }
  const iou = (a, b) => { const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), i = w * h;
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i || 1); };
  /* nhận diện trên một canvas/ảnh bất kỳ; trả [{lop, conf, box:[x0,y0,x1,y1] theo toạ độ ảnh gốc}] */
  async function nhanDien(anh, nguong = 0.3) {
    const s = await nap(); const W = anh.width, H = anh.height, k = S / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k), px = (S - w) / 2, py = (S - h) / 2;
    if (!tmp) { tmp = document.createElement("canvas"); tmp.width = tmp.height = S; }
    const g = tmp.getContext("2d", { willReadFrequently: true }); g.fillStyle = "rgb(114,114,114)"; g.fillRect(0, 0, S, S); g.drawImage(anh, px, py, w, h);
    const d = g.getImageData(0, 0, S, S).data, n = S * S, x = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) { x[i] = d[4 * i] / 255; x[n + i] = d[4 * i + 1] / 255; x[2 * n + i] = d[4 * i + 2] / 255; }
    const t0 = performance.now(), r = await s.run({ images: new root.ort.Tensor("float32", x, [1, 3, S, S]) }), o = r[Object.keys(r)[0]].data, A = 2100, ms = performance.now() - t0;
    const ung = [];
    for (let j = 0; j < A; j++) { let b = 0, c = -1; for (let q = 0; q < 80; q++) { const v = o[(4 + q) * A + j]; if (v > b) { b = v; c = q; } } if (b < nguong) continue;
      const cx = o[j], cy = o[A + j], bw = o[2 * A + j], bh = o[3 * A + j];
      ung.push({ lop: COCO[c], conf: b, box: [(cx - bw / 2 - px) / k, (cy - bh / 2 - py) / k, (cx + bw / 2 - px) / k, (cy + bh / 2 - py) / k] }); }
    ung.sort((a, b) => b.conf - a.conf); const giu = [];
    for (const u of ung) if (giu.every(v => v.lop !== u.lop || iou(v.box, u.box) < 0.45)) giu.push(u);
    for (const v of giu) v.box = [Math.max(0, v.box[0]), Math.max(0, v.box[1]), Math.min(W, v.box[2]), Math.min(H, v.box[3])];
    const out = giu.slice(0, 30); out.ms = ms; return out;
  }
  root.YoloThat = { nap, nhanDien, COCO, get san() { return !!ss; }, get loi() { return loi; } };
})(typeof self !== "undefined" ? self : globalThis);
