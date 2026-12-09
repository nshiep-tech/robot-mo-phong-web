// Kịch bản hỏng phần cứng trên bộ não hợp nhất (vật lý MuJoCo) – NGUYỄN SỸ HIỆP, ICTU
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname; globalThis.RobotCore = require(W + "core.js");
const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const MAPS = (process.env.MAPS || "nha5,benhvien").split(",");
for (const map of MAPS) for (const loai of ["dongco", "lidar", "sutap", "pitreo", "nhac"]) {
  const h = new HN(mj, H, G, xml, P).dung(map, 4); const vat = h.sc.obstacles.filter(o => o.id); h.lenh("vat", vat[Math.floor(vat.length / 2)].id);
  h.buoc(6); const c = h.xe[0], d0 = c.dich; h.gayLoi(0, loai); let s = 0;
  while (h.nhiemVu.tXong == null && s < 300) { h.buoc(1); s++; }
  const L = c.loi[loai], ph = h.nhatKy.find(e => e.s.startsWith("🔎 R1")), ve = Math.hypot(c.x - c.nha.x, c.y - c.nha.y);
  const thay = h.nhatKy.find(e => e.s.startsWith("🔁")), xong = h.xe.filter(o => o.trangThai === "xong").length;
  console.log(`${map.padEnd(8)} ${loai.padEnd(6)} | phát hiện: ${ph ? ph.s.match(/sau ([\d.]+) s/)[1] + " s" : "–"} | nhiệm vụ ${h.nhiemVu.tXong != null ? "xong " + h.nhiemVu.tXong.toFixed(0) + " s" : "CHƯA"} | R1: ${c.trangThai}, cách trạm ${ve.toFixed(2)} m | giao lại việc: ${thay ? thay.s.replace("🔁 ", "") : "không"} | xe xong ${xong}/4 | chạm ${h.xe.map(o => o.cham).join("/")}`);
}
