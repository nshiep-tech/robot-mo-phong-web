// Kiểm mô-đun honhat-them.js: chuỗi lệnh, đóng cửa khi đang chạy, dời đồ (trí nhớ sai), thùng chắn lối, YOLO giả lập
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js";
import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
globalThis.RobotHouse = H; globalThis.HopNhat = HN; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require(W + "honhat-mo-rong.js"); require(W + "honhat-them.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url).pathname)).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url).pathname, "utf8");
let loi = 0; const kiem = (ok, s) => { console.log((ok ? "✓ " : "✗ ") + s); if (!ok) loi++; };
const chay = (h, s, dk) => { for (let k = 0; k < s; k++) { h.buoc(0.5); if (dk && dk()) return k / 2; } return null; };
const moi = (map, n) => { const h = new HN(mj, H, G, xml, P).dung(map, n); h.pinOn = false; return h; };
// 1. Chuỗi lệnh
{ const h = moi("nha5", 2); const tl = h.lenhChu("R1 tới tủ lạnh rồi chờ 2 giây, R1 tới giường, về trạm");
  const t = chay(h, 600, () => !h.chuoi); const log = h.nhatKy.map(e => e.s).join("\n");
  kiem(/Chuỗi 4 bước/.test(tl) && t != null && /Hoàn thành chuỗi 4 bước/.test(log), `Chuỗi 4 bước xong sau ${t} s`); }
// 2. Đóng cửa phòng ngủ (lối duy nhất) khi R1 đang đi tới giường → xe thấy, đứng chờ; mở cửa → xe thấy, đi tiếp
{ const h = moi("nha5", 1); const k = H.DOORS.findIndex(d => d.id === "cua_ngu"); h.lenhChu("R1 tới giường"); chay(h, 4);
  h.cuaDong(k, true); chay(h, 120, () => h.xe[0].choDuong); const log = h.nhatKy.map(e => e.s).join("\n"), c = h.xe[0];
  kiem(/thấy cửa phòng ngủ đã đóng/.test(log) && !!c.choDuong, `Xe thấy cửa đóng, không còn đường → đứng chờ (chạm ${c.cham})`);
  h.cuaDong(k, false); const t = chay(h, 400, () => !c.path && !c.choDuong); const ap = h.sc.obstacles.find(o => o.id === "giuong").approach;
  kiem(t != null && Math.hypot(c.x - ap.x, c.y - ap.y) < 0.6, `Mở cửa → xe thấy, tự đi tiếp tới giường (${t} s, chạm ${c.cham})`); }
// 2b. Bản đồ nhiều cửa: đóng một cửa → xe đi vòng
{ globalThis.BanDoThem || require(W + "bando-them.js"); globalThis.BanDoThem.taoNgauNhien(1);
  const h = moi("ngaunhien", 1), c = h.xe[0]; const dich = h.H.ROOMS.p3.center; h.lenh("diem", { i: 0, p: dich }); chay(h, 2);
  const cuaTren = c.path.map(p => H.DOORS.findIndex(d => Math.hypot(d.x - p.x, d.y - p.y) < 0.7)).find(k => k >= 0);
  h.cuaDong(cuaTren, true); const t = chay(h, 600, () => !c.path && !c.choDuong); const log = h.nhatKy.map(e => e.s).join("\n");
  kiem(t != null && Math.hypot(c.x - dich.x, c.y - dich.y) < 0.6 && /thấy cửa/.test(log), `Đóng ${H.DOORS[cuaTren].name} giữa đường → xe thấy, đi vòng tới Phòng 3 (${t} s, chạm ${c.cham})`); }
// 3. Dời tủ lạnh sau khi bầy đã nhớ chỗ
{ const h = moi("nha5", 2); h.triNho = { tu_lanh: (o => ({ x: o.approach.x, y: o.approach.y, ox: o.x, oy: o.y }))(h.sc.obstacles.find(o => o.id === "tu_lanh")) };
  const toi = h.doiDo("tu_lanh"); h.kpBatDau({ tim: "tu_lanh", song: true }); const t = chay(h, 900, () => h.kp.xong); const log = h.nhatKy.map(e => e.s).join("\n");
  kiem(!!toi && /không thấy – đồ đã bị dời/.test(log), `Dời tủ lạnh sang ${toi}; xe tới chỗ nhớ, không thấy, xoá nhớ`);
  kiem(t != null && /tu_lanh|Tủ lạnh/i.test(JSON.stringify(h.triNho)) !== null, `Khám phá tìm lại được sau ${t} s`); }
// 4. Thùng chắn lối giữa đường
{ const h = moi("nha3", 1); h.lenhChu("R1 tới tủ lạnh"); chay(h, 3); const c = h.xe[0], p = c.path[Math.min(c.path.length - 1, c.k + 1)];
  h.thaThung(p.x, p.y); const t = chay(h, 300, () => !c.path); const o = h.sc.obstacles.find(o => o.id === "tu_lanh").approach;
  kiem(t != null && Math.hypot(c.x - o.x, c.y - o.y) < 0.6, `Né thùng chắn lối, tới tủ lạnh (${t} s, chạm ${c.cham})`); }
// 5. YOLO giả lập
{ const h = moi("nha5", 1); const tl = h.sc.obstacles.find(o => o.id === "sofa"); h.lenhChu("R1 tới sofa"); chay(h, 200, () => !h.xe[0].path);
  const ds = globalThis.YoloSim.yoloGiaLap(h, 0); console.log("  nhìn thấy:", ds.map(v => `${v.lop} ${v.conf.toFixed(2)} (${v.ten}, ${v.d.toFixed(1)} m)`).join("; ") || "không có");
  kiem(ds.length > 0 && ds.every(v => v.conf >= 0.35 && v.box[2] > v.box[0]), "YOLO giả lập trả khung hợp lệ"); }
console.log(loi ? `CHƯA ĐẠT ${loi} mục` : "ĐẠT"); process.exitCode = loi ? 1 : 0;
