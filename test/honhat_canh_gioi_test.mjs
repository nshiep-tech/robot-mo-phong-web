// So sánh cảnh giới: luật cũ của Hợp nhất (đi vòng theo thứ tự) và luật kiểu bản Nhà (chia vùng + mùi + giữ chỗ)
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
globalThis.RobotHouse = H; globalThis.HopNhat = HN; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require(W + "honhat-mo-rong.js"); const P0 = HN.prototype, cu = { bat: P0.batTuanTra, tiep: P0.tuanTiep };
require(W + "honhat-them.js"); require(W + "bando-them.js"); const moi = { bat: P0.batTuanTra, tiep: P0.tuanTiep };
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
function chay(luat, map, T = 300, hong = false) {
  const toi = [];
  P0.batTuanTra = luat.bat; P0.tuanTiep = function (c) { if (c.dich && Math.hypot(c.x - c.dich.x, c.y - c.dich.y) < 1.0 && this.t > 1) { const q = H.roomAt(c.x, c.y), L = toi.filter(a => a.i === c.i).pop(); if (!L || L.q !== q || this.t - L.t > 5) toi.push({ t: this.t, q, i: c.i }); } return luat.tiep.call(this, c); };
  const h = new HN(mj, H, G, xml, P).dung(map, 4); h.pinOn = false; const R = Object.keys(H.ROOMS);
  h.lenhChu("tuần tra");
  for (let s = 0; s < T * 2; s++) { h.buoc(0.5); if (hong && s === 200) h.lenhChu("R1 hỏng động cơ");
  }
  const trung = toi.filter((a, k) => toi.some((b, j) => j < k && b.q === a.q && b.i !== a.i && a.t - b.t < 15)).length;
  const lan = {}; for (const a of toi) (lan[a.q] = lan[a.q] || []).push(a.t);
  let hoMax = 0, hoQ = ''; for (const q of R) { const L = [0, ...(lan[q] || []), h.t]; for (let k = 1; k < L.length; k++) if (L[k] - L[k - 1] > hoMax) { hoMax = L[k] - L[k - 1]; hoQ = H.ROOMS[q].name; } }
  const cham = h.xe.reduce((a, c) => a + c.cham, 0);
  return { toi: toi.length, trung, hoMax: hoMax.toFixed(0) + ' (' + hoQ + ')', cham, log: h.nhatKy.filter(e => /🐝|phủ thay/.test(e.s)).length };
}
let loi = 0;
for (const map of ["nha5", "canho"]) for (const hong of [false, true]) {
  const a = chay(cu, map, 300, hong), b = chay(moi, map, 300, hong);
  console.log(`${map}${hong ? " (R1 hỏng ở 100 s)" : ""}\n  luật cũ : ${a.toi} lượt tới phòng, ${a.trung} lượt TRÙNG (2 xe cùng phòng < 15 s), phòng bỏ trống lâu nhất ${a.hoMax} s, chạm ${a.cham}\n  luật Nhà: ${b.toi} lượt tới phòng, ${b.trung} lượt TRÙNG, phòng bỏ trống lâu nhất ${b.hoMax} s, chạm ${b.cham}, ${b.log} lần nhường/phủ thay`);
  if (b.trung > a.trung || parseFloat(b.hoMax) > 150) loi++;
}
console.log(loi ? "CHƯA ĐẠT" : "ĐẠT"); process.exitCode = loi ? 1 : 0;
