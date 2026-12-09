// Hợp nhất: khám phá chung + tìm đồ vật có đồng thuận + điều phối (vật lý MuJoCo) – NGUYỄN SỸ HIỆP, ICTU
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname; globalThis.RobotCore = require(W + "core.js");
const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const MAPS = (process.env.MAPS || "nha5,benhvien").split(","), CASE = (process.env.CASE || "kham1,kham4,kham4mat,tim4,tim4nham,tim4pitreo").split(",");
for (const map of MAPS) for (const cs of CASE) {
  const n = cs.includes("1") && !cs.includes("4") ? 1 : 4, h = new HN(mj, H, G, xml, P).dung(map, n), t0 = Date.now();
  const vat = h.sc.obstacles.filter(o => o.id), tim = cs.startsWith("tim") ? vat[vat.length - 2].id : null;
  h.kpBatDau({ tim, song: !cs.includes("mat") });
  let s = 0, t95 = null, gia = false, treo = false;
  while (s < 600) { h.buoc(1); s++; if (t95 == null && h.kp.pct >= 95) t95 = s;
    if (cs.includes("nham") && !gia && s === 15) { h.gaNhamCamera(); gia = true; }
    if (cs.includes("pitreo") && !treo && s === 10) { h.gayLoi(1, "pitreo"); treo = true; }
    if (h.kp.xong && h.nhiemVu.tXong != null) break; if (h.kp.xong && h.nhiemVu.loai === "tram" && h.xe.every(c => !c.path)) break; }
  const K = h.kp, ev = h.nhatKy.map(e => e.s);
  console.log(`${map.padEnd(8)} ${cs.padEnd(11)} ${n} xe | bản đồ ${K.pct.toFixed(0)}% | 95%: ${t95 ?? "–"} s | ${tim ? (ev.find(e => e.startsWith("✅")) ? "TÌM THẤY sau " + K.tXong.toFixed(0) + " s" : "KHÔNG THẤY") : "xong " + (K.tXong ?? -1).toFixed(0) + " s"} | chặn tin nhầm ${ev.filter(e => e.startsWith("❎")).length} | mất liên lạc ${ev.filter(e => e.startsWith("📴")).length} | chạm ${h.xe.map(c => c.cham).join("/")} | máy ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
