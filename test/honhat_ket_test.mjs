// Đo "kẹt": xe còn đường đi mà 15 s dịch chuyển < 0,15 m. Giao điểm ngẫu nhiên liên tục cho 4 xe, nhiều bản đồ.
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname; globalThis.RobotCore = require(W + "core.js");
globalThis.localStorage = { _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = v; }, removeItem(k) { delete this._[k]; } };
globalThis.btoa = s => Buffer.from(s, "binary").toString("base64"); globalThis.atob = s => Buffer.from(s, "base64").toString("binary");
const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js"); globalThis.HopNhat = HN; require(W + "honhat-mo-rong.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const MAPS = (process.env.MAPS || "nha5,kho,benhvien,toanha").split(","), T = +(process.env.T || 240);
let tong = { ket: 0, ketDai: 0, toi: 0, giao: 0 };
for (const map of MAPS) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const h = new HN(mj, H, G, xml, P).dung(map, 4); h.pinOn = false; if (process.env.TAT) h.thoatOn = false;
  const g = h.grid, tu = []; for (let k = 0; k < g.nx * g.ny; k++) if (!g.occ[k]) tu.push(k);
  const ls = h.xe.map(() => []), ket = h.xe.map(() => null); let nKet = 0, nDai = 0, nToi = 0, nGiao = 0, maxKet = 0;
  for (let s = 0; s < T * 2; s++) {
    if (process.env.MODE === "kp") { if (!h.kp || h.kp.xong) { h.kpBatDau({ song: true, moi: true }); nGiao++; } }
    else if (process.env.MODE === "tuan") { if (!h.tuanTra) h.batTuanTra(); }
    else for (const c of h.xe) if (!c.path && !c.thoat) { const k = tu[Math.floor(rnd() * tu.length)], p = G.ctr(g, k); if (c.trangThai === "xong") nToi++; nGiao++; h.lenh("diem", { i: c.i, p }); }
    h.buoc(0.5);
    h.xe.forEach((c, i) => { ls[i].push({ t: h.t, x: c.x, y: c.y }); ls[i] = ls[i].filter(q => q.t > h.t - 15.01);
      const a = ls[i][0], dd = Math.max(...ls[i].map(q => Math.hypot(c.x - q.x, c.y - q.y))), dang = (c.path || c.thoat) && h.t - a.t >= 14.9 && dd < 0.15;
      if (process.env.DBG && dang && ket[i] && Math.round(h.t * 2) % 20 === 0) { const p = c.path && c.path[c.k]; console.log("  DBG", map, c.ten, h.t.toFixed(0), c.trangThai, "pos", c.x.toFixed(2), c.y.toFixed(2), "yaw", (c.yaw * 57.3).toFixed(0), "wp", p ? p.x.toFixed(2) + "," + p.y.toFixed(2) : "-", "k", c.k + "/" + (c.path && c.path.length), "lid", [0, 1, 2, 3, 9, 10, 11].map(j => c.lid[j].toFixed(2)).join(" "), "lenh", c.lenh.map(v => v.toFixed(2)).join(","), "cham", c.cham); }
      if (dang && !ket[i]) { ket[i] = h.t; nKet++; if (process.env.DBG2) console.log("  K", map, c.ten, h.t.toFixed(0), c.trangThai, "lenh", c.lenh.map(v=>v.toFixed(2)).join(","), "choDen", (c.choDen||0).toFixed(0), "tGiao", (c.tGiaoCuoi||0).toFixed(0), "lid0", c.lid[0].toFixed(2), "k", c.k, c.path.length, "d", Math.hypot(c.path[c.k].x-c.x,c.path[c.k].y-c.y).toFixed(2), "cuoi", c.k===c.path.length-1, "vt", c.vtLs && c.vtLs.slice(-9).map(q=>Math.hypot(q.x-c.x,q.y-c.y).toFixed(2)).join(" ")); } else if (!dang && ket[i]) { const L = h.t - ket[i] + 15; maxKet = Math.max(maxKet, L); if (L > 30) nDai++; ket[i] = null; } });
  }
  h.xe.forEach((c, i) => { if (ket[i]) { const L = h.t - ket[i] + 15; maxKet = Math.max(maxKet, L); if (L > 30) nDai++; } });
  console.log(`${map.padEnd(9)}| tới đích ${nToi}/${nGiao} lần giao | lần kẹt ≥15 s: ${nKet} | kẹt >30 s: ${nDai} | kẹt lâu nhất ${maxKet.toFixed(0)} s | thoát tự động ${h.nThoat || 0} | chạm ${h.xe.map(c => c.cham).join("/")}`);
  tong.ket += nKet; tong.ketDai += nDai; tong.toi += nToi; tong.giao += nGiao;
}
console.log(`TỔNG | tới ${tong.toi}/${tong.giao} | kẹt ≥15 s: ${tong.ket} | kẹt >30 s: ${tong.ketDai}`);
