// Kiểm mô-đun honhat-bosung.js: khám phá kiểu kiến, ký ức dài hạn, thi đua, lệnh giả, người lạ nhiều kiểu, cảm biến định vị
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
globalThis.RobotHouse = H; globalThis.HopNhat = HN; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.RobotMemory = require(W + "kyuc.js");
require(W + "honhat-mo-rong.js"); require(W + "honhat-them.js"); require(W + "honhat-kichban.js"); require(W + "honhat-bosung.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
let loi = 0; const kiem = (ok, s) => { console.log((ok ? "✓ " : "✗ ") + s); if (!ok) loi++; };
const chay = (h, s, dk) => { for (let k = 0; k < s; k++) { h.buoc(0.5); if (dk && dk()) return k / 2; } return null; };
const moi = (map, n) => { const h = new HN(mj, H, G, xml, P).dung(map, n); h.pinOn = false; h.luuNho = () => {}; h.triNho = {}; return h; };
const log = h => h.nhatKy.map(e => e.s).join("\n");
if (process.env.CHI) {}
// 1. Khám phá kiểu kiến vs đấu giá
{ const r = {}; for (const kien of [false, true]) { const h = moi("nha5", 4); let gap = 0; const og = h.ghi.bind(h); h.ghi = s => { if (/gặp/.test(s)) gap++; og(s); };
    h.kpBatDau({ kien, song: !kien, moi: true }); const t = chay(h, 1400, () => h.kp.xong); r[kien] = { t: h.kp.tXong ?? t, pct: h.kp.pct, gap }; }
  console.log(`  đấu giá: ${r.false.t?.toFixed?.(0)} s, ${r.false.pct.toFixed(0)} % · kiểu kiến: ${r.true.t?.toFixed?.(0)} s, ${r.true.pct.toFixed(0)} %, ${r.true.gap} lần gặp trao bản đồ`);
  kiem(r.true.pct > 85 && r.true.gap > 0, "Khám phá kiểu kiến phủ > 85 % mặt bằng, có trao bản đồ khi gặp nhau"); }
// 2. Ký ức dài hạn: lần 1 thấy đồ ghi vào kho; lần 2 (trí nhớ ngắn hạn trống) dùng ký ức đi thẳng
{ const mem = new RobotMemory.Memory(); const a = moi("nha5", 2); a.kyGan(mem, true); a.kpBatDau({ tim: "tu_lanh", song: true, moi: true }); chay(a, 900, () => a.kp.xong);
  const st = mem.stats("nha5"); const b = moi("nha5", 2); b.kyGan(mem, true); b.kpBatDau({ tim: "tu_lanh", song: true, moi: true }); const t2 = chay(b, 900, () => b.kp.xong);
  kiem(st.objects > 3 && /Ký ức dài hạn nhớ Tủ lạnh/.test(log(b)) && t2 != null && b.kp.tXong < a.kp.tXong, `Ký ức dài hạn: nhớ ${st.objects} đồ, ${st.eps} nhiệm vụ; lần 1 ${a.kp.tXong?.toFixed(0)} s → lần 2 ${b.kp.tXong?.toFixed(0)} s`); }
// 3. Lệnh giả
{ const h = moi("nha3", 2); h.thuLenhGia(); h.thuLenhGia("phatlai"); kiem(/TỪ CHỐI: sai chữ ký/.test(log(h)) && /chống phát lại/.test(log(h)), "Lệnh giả / phát lại bị từ chối"); }
// 4. Người lạ bỏ chạy + chặn cửa
{ const h = moi("nha5", 3); h.phanUng = { coi: true, anh: true, bam: true, chan: true }; h.thaNguoiLa("bochay", "khach"); h.lenhChu("tuần tra"); const t = chay(h, 400, () => /🏃/.test(log(h)));
  kiem(/phát hiện NGƯỜI LẠ/.test(log(h)) && /🏃/.test(log(h)), `Người lạ “bỏ chạy”: bị phát hiện rồi chạy (${t} s)${/chặn/.test(log(h)) ? ", có xe chặn cửa" : ""}`); }
{ const h = moi("nha5", 2); h.thaNguoiLa("rinhmo"); chay(h, 120); const n = h.nguoi[0]; kiem(n.daCho || n.cho > 0, "Người lạ “rình mò”: tới đồ vật và đứng lâu"); }
// 5. Tắt IMU → sai số định vị lớn hơn
{ const e = {}; for (const imu of [true, false]) { const h = moi("nha5", 1); h.tuDinhVi = true; h.camBien = { imu, lidar: false, uwb: false }; h.lenh("vat", "giuong"); let m = 0; chay(h, 120, () => { m = Math.max(m, h.xe[0].locErr); return false; }); e[imu] = m; }
  kiem(e.false > e.true, `Tắt IMU (chỉ bánh xe): sai số lớn nhất ${e.false.toFixed(2)} m so với có IMU ${e.true.toFixed(2)} m`); }
console.log(loi ? `CHƯA ĐẠT ${loi} mục` : "ĐẠT"); process.exitCode = loi ? 1 : 0;
