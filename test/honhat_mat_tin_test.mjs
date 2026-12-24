// Bầy ngang hàng khi MẤT TIN: so cách cũ (gửi 1 lần) với cách mới (phát lại trạng thái) – NGUYỄN SỸ HIỆP, ICTU
// Dùng: MAT=0,0.5 LAN=20 MAP=nha5 node test/honhat_mat_tin_test.mjs
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname, E = (k, d) => (process.env[k] || d).split(",");
globalThis.RobotCore = require(W + "core.js"); const H = globalThis.RobotHouse = require(W + "house.js"), G = require(W + "luoi.js"), HN = globalThis.HopNhat = require(W + "honhat.js");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.fetch = undefined;
try { require(W + "bando-them.js"); } catch (e) {}
for (const f of ["mo-rong", "them", "bosung", "ngang-hang", "mat-tin", "tram-chuyen"]) require(W + `honhat-${f}.js`);
const TS = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc, mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const hat = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const LAN = +E("LAN", "20")[0], VIEC = "tới tủ lạnh"; let loi = 0; const kiem = (ten, dk) => { loi += !dk; console.log((dk ? "  ĐẠT  " : "  HỎNG ") + ten); };
const h = new HN(mj, H, G, xml, TS).dung(E("MAP", "nha5")[0], 4); h.pinMul = 0; h.nhKhoiTao(); h.ngangHang = true; h.nhTam = 25; h.nhSuyHao = 0.8; h.nhTuong = 99; h.buoc(0.5);
function thu(mat, lap, lenh, seed) {      // chạy riêng phần tin nhắn, xe đứng yên → đúng 1 xe gần nhất phải giữ việc
  Math.random = hat(seed * 7919 + 13); h.nhKhoiTao(); for (const c of h.xe) { c.path = null; }
  h.nhMat = mat; h.nhLap = lap; const lam = [], oLam = h.nhLam, oDung = h.lenhChu;
  h.nhLam = function (c, txt, m) { if (c.nhDaLam.has(m.id)) return; c.nhDaLam.add(m.id); lam.push([c.i, m.id]); c.trangThai = "đang làm"; this.nhNhan(c, this.nhTao("bao", c.i, { cho: m.id, s: "" }), null); }; h.lenhChu = () => "";
  const chay = s => { for (let k = 0; k < s * 20; k++) { h.t += 0.05; h.nhTick(); } };
  chay(2); const kq = lenh(chay); delete h.nhLam; delete h.lenhChu; return kq(lam); }
const GAN = () => { const d = h.nhDich(VIEC, h.xe[0]); return h.xe.map(c => [Math.hypot(d.x - c.x, d.y - c.y), c.i]).sort((a, b) => a[0] - b[0])[0][1]; };
const DAU = c => { h.nhVao(VIEC); c(10); return () => { const g = h.nh.viec.filter(v => !v.xong); return g.length === 1 && g[0].ai === GAN(); }; };
const DUNG = c => { h.nhVao("cả bầy dừng"); c(6); return lam => new Set(lam.map(x => x[0])).size === 4; };
const DAU_DUNG = c => { h.nhVao(VIEC); c(0.4); h.nhVao("cả bầy dừng"); const id = h.nh.so; c(10); return lam => [0, 1, 2, 3].every(i => { const L = lam.filter(x => x[0] === i); return L.length && L[L.length - 1][1] >= id - 6 && L.every(x => x[1] > 0) && !h.nh.viec.some(v => !v.xong); }); };
for (const mat of E("MAT", "0,0.3,0.5").map(Number)) { const r = {};
  for (const lap of [false, true]) r[lap] = [DAU, DUNG, DAU_DUNG].map(f => { let n = 0; for (let k = 1; k <= LAN; k++) n += thu(mat, lap, f, k); return n; });
  console.log(`mất ${Math.round(mat * 100)} %: đấu giá đúng xe / cả bầy dừng / đấu giá rồi dừng – cũ ${r[false].join(" / ")}, mới ${r[true].join(" / ")} (trên ${LAN})`);
  kiem(`cách mới đạt ≥ 95 % ở mức mất ${Math.round(mat * 100)} %`, r[true].every(n => n >= 0.95 * LAN)); if (!mat) kiem("không mất tin: cách cũ vẫn đúng như trước", r[false].every(n => n === LAN)); }
thu(0.5, true, c => { c(20); return () => true; }, 5); const D = h.nhDem; kiem(`tỉ lệ mất đo được ${(100 * D.mat / D.gui).toFixed(1)} % khi đặt 50 % (${D.gui} lượt gửi)`, Math.abs(D.mat / D.gui - 0.5) < 0.04);
console.log(loi ? `CHƯA ĐẠT ${loi} mục` : "ĐẠT"); process.exitCode = loi ? 1 : 0;
