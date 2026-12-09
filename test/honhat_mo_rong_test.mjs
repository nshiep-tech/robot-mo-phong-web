// Hợp nhất mở rộng: pin, sóng tự nối, trí nhớ, an ninh, tự định vị, lệnh chữ – NGUYỄN SỸ HIỆP, ICTU
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname; globalThis.RobotCore = require(W + "core.js");
globalThis.localStorage = { _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = v; } };
const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js"); globalThis.HopNhat = HN; require(W + "honhat-mo-rong.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const map = process.env.MAP || "nha5", K = (process.env.CASE || "pin,song,nho,anninh,dinhvi,lenh").split(",");
const chay = (h, s, dk) => { for (let i = 0; i < s; i++) { h.buoc(1); if (dk && dk()) return i + 1; } return s; };
const dem = (h, re) => h.nhatKy.filter(e => re.test(e.s)).length, kt = h => h.nhatKy.slice(-40).map(e => e.s);
if (K.includes("pin")) { const h = new HN(mj, H, G, xml, P).dung(map, 4); h.pinMul = 20; h.xe.forEach((c, i) => c.pin = [80, 45, 30, 60][i]);
  h.batTuanTra(); chay(h, 600);
  console.log(`PIN   | về sạc ${dem(h, /về trạm sạc/)} · cắm sạc ${dem(h, /cắm sạc/)} · sạc đầy ${dem(h, /sạc đầy/)} · nhường trạm ${dem(h, /NHƯỜNG/)} · HẾT PIN ${dem(h, /HẾT PIN/)} · giao việc ${dem(h, /🔁|📋/)} · chạm ${h.xe.map(c => c.cham).join("/")} · pin cuối ${h.xe.map(c => c.pin.toFixed(0)).join("/")}`); }
if (K.includes("song")) { const h = new HN(mj, H, G, xml, P).dung(map, 4); h.pinOn = false; h.songTam = 5; h.songTuong = 1; h.lenh("phong", Object.keys(H.ROOMS)[0]); chay(h, 25, () => h.nhiemVu.tXong != null); h.xe.forEach(c => c.trangThai = "rảnh");
  const xa = Object.values(H.ROOMS).sort((a, b) => Math.hypot(b.center.x - h.dock.x, b.center.y - h.dock.y) - Math.hypot(a.center.x - h.dock.x, a.center.y - h.dock.y))[0];
  h.giao(h.xe[1], xa.center, "đi xa"); chay(h, 80);
  console.log(`SÓNG  | ${dem(h, /tự ra giữa đường/)} lần tự cử chuyển tiếp · R2 cách trạm ${h.xe[1].buocMang ?? "∞"} bước sóng lúc cuối · ${kt(h).filter(s => /📡/.test(s)).slice(0, 2).join(" | ")}`); }
if (K.includes("nho")) for (const nx of [1, 4]) { const h = new HN(mj, H, G, xml, P).dung(map, nx); h.pinOn = false; const id = h.sc.obstacles.filter(o => o.id).sort((a, b) => Math.hypot(b.x - h.dock.x, b.y - h.dock.y) - Math.hypot(a.x - h.dock.x, a.y - h.dock.y))[0].id; h.triNho = {};
  h.kpBatDau({ tim: id }); const t1 = chay(h, 300, () => h.kp.xong); chay(h, 60, () => h.nhiemVu.tXong != null); h.lenh("tram"); chay(h, 80, () => h.nhiemVu.tXong != null);
  h.kpBatDau({ tim: id }); const t2 = chay(h, 300, () => h.kp.xong);
  console.log(`NHỚ ${nx} xe | lần 1 (chưa nhớ) tìm thấy sau ${t1} s · lần 2 (đã nhớ) ${t2} s · số đồ vật nhớ ${Object.keys(h.triNho).length}`); }
if (K.includes("anninh")) { const h = new HN(mj, H, G, xml, P).dung(map, 4); h.pinOn = false; h.batTuanTra(); h.thaNguoi(1); h.thaNguoi(2); chay(h, 20); h.thaNguoi(0);
  const t = chay(h, 150, () => h.anNinh); chay(h, 60);
  console.log(`ANNINH| phát hiện người lạ sau ${t} s · ${kt(h).filter(s => /🚨|👣|📸|🙂/.test(s)).slice(0, 4).join(" | ")} · chạm ${h.xe.map(c => c.cham).join("/")}`); }
if (K.includes("dinhvi")) { for (const on of [false, true]) { const h = new HN(mj, H, G, xml, P).dung(map, 4); h.pinOn = false; h.tuDinhVi = on;
  if (on) h.khopLidar = function () {}; const vat = h.sc.obstacles.filter(o => o.id); h.lenh("vat", vat[Math.floor(vat.length / 2)].id); let mx = 0; for (let i = 0; i < 60 && h.nhiemVu.tXong == null; i++) { h.buoc(1); mx = Math.max(mx, ...h.xe.map(c => c.locErr)); }
  const loi = mx; const h2 = new HN(mj, H, G, xml, P).dung(map, 4); h2.pinOn = false; h2.tuDinhVi = on; h2.lenh("vat", vat[Math.floor(vat.length / 2)].id); let mx2 = 0, i2 = 0; for (; i2 < 60 && h2.nhiemVu.tXong == null; i2++) { h2.buoc(1); mx2 = Math.max(mx2, ...h2.xe.map(c => c.locErr)); }
  console.log(`ĐỊNHVỊ| ${on ? "tự định vị" : "biết vị trí đúng"} | chỉ bánh xe+con quay: sai số tối đa ${(100 * loi).toFixed(0)} cm · có khớp lidar: ${(100 * mx2).toFixed(0)} cm, nhiệm vụ ${h2.nhiemVu.tXong != null ? "xong " + h2.nhiemVu.tXong.toFixed(0) + " s" : "CHƯA"}, chạm ${h2.xe.map(c => c.cham).join("/")}`); } }
if (K.includes("lenh")) { const h = new HN(mj, H, G, xml, P).dung(map, 4);
  for (const l of ["tìm tủ lạnh", "R2 tới bếp", "R3 hết pin", "tuần tra", "thả người lạ", "R1 hỏng", "sửa R1", "khám phá", "về trạm", "dừng lại", "bay lên trời"]) console.log(`LỆNH  | "${l}" → ${h.lenhChu(l)}`); }
