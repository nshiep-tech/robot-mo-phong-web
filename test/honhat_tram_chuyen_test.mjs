// So 2 cách khi đi xa mất sóng: xe tự đứng làm TRẠM CHUYỂN TIN (bật) và tự MANG TIN VỀ TỔ (tắt) – NGUYỄN SỸ HIỆP, ICTU
// Dùng: MAPS=nha5,benhvien TAM=5,8 TUONG=0.6 HAT=1,2,3 node test/honhat_tram_chuyen_test.mjs
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname, E = (k, d) => (process.env[k] || d).split(",");
globalThis.RobotCore = require(W + "core.js"); const H = globalThis.RobotHouse = require(W + "house.js"), G = require(W + "luoi.js"), HN = globalThis.HopNhat = require(W + "honhat.js");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; const fetch0 = globalThis.fetch; globalThis.fetch = undefined;
try { require(W + "bando-them.js"); } catch (e) {}
for (const f of ["mo-rong", "them", "bosung", "ngang-hang", "tram-chuyen"]) require(W + `honhat-${f}.js`);
const TS = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const hat = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let loi = 0;
for (const map of E("MAPS", "nha5")) for (const tam of E("TAM", "5")) for (const seed of E("HAT", "1")) for (const on of [true, false]) {
  Math.random = hat(+seed * 7919); const h = new HN(mj, H, G, xml, TS).dung(map, 4); h.pinMul = 1; h.nhKhoiTao(); h.ngangHang = true; h.nhTam = +tam; h.nhSuyHao = +E("TUONG", "0.6")[0]; h.nhTuong = 99; h.nhGiuSong = on; Object.assign(h.nhTsTram, JSON.parse(process.env.TS || "{}"));
  const ph = Object.values(H.ROOMS), r0 = ph[(+seed - 1) % ph.length]; h.nhDatTo(r0.center || { x: (r0.x0 + r0.x1) / 2, y: (r0.y0 + r0.y1) / 2 });   // HAT = tổ đặt ở phòng thứ mấy (vật lý chạy lại y hệt, không có ngẫu nhiên)
  h.buoc(0.5); h.nhVao("khám phá"); let s = 0, noi = 0, dem = 0, t90 = null, itDo = 9; const K = () => h.kp;
  while (s < 600 && !(K() && K().xong)) { h.buoc(1); s++; if (!K() || !K().nhTo) continue; for (const c of h.xe) { dem++; noi += !!c.nhVeTo; } itDo = Math.min(itDo, h.xe.filter(c => !c.nhTram).length);
    let b = 0; for (let k = 0; k < K().N; k++) if (!h.grid.occ[k] && K().nhTo[k]) b++; K().to = 100 * b / K().free; if (t90 == null && K().to >= 90) t90 = s; }
  const con = h.xe.filter(c => c.nhTram).length; if (itDo < 2 || !on && h.nhSoTram || !h.kp || h.kp.xong && con) loi++;
  console.log(JSON.stringify({ map, tam: +tam, seed: +seed, on, xong: h.kp?.xong ? s : null, to90: t90, to: +(K()?.to || 0).toFixed(1), noi: +(100 * noi / dem).toFixed(0), tram: h.nhSoTram || 0, itDo, cham: h.xe.reduce((a, c) => a + (c.cham || 0), 0) }));
}
console.log(loi ? `CHƯA ĐẠT ${loi} mục` : "ĐẠT"); process.exitCode = loi ? 1 : 0;
