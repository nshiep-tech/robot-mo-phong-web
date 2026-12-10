// Kiểm 3 bản đồ mới của bản hợp nhất: dựng được, xe tới từng đồ vật và về trạm
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js";
import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
globalThis.RobotHouse = H; globalThis.HopNhat = HN; require(W + "honhat-mo-rong.js"); require(W + "bando-them.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url).pathname)).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url).pathname, "utf8");
let loi = 0;
for (const [map, seed] of [["canho"], ["labictu"], ["ngaunhien", 1], ["ngaunhien", 7], ["ngaunhien", 42]].filter(([m]) => !process.env.MAPS || process.env.MAPS.split(",").includes(m))) {
  if (seed) globalThis.BanDoThem.taoNgauNhien(seed);
  const h = new HN(mj, H, G, xml, P).dung(map, 4), vat = h.sc.obstacles.filter(o => o.id);
  let ok = 0, ko = [];
  for (const o of vat) { h.lenh("vat", o.id); let s = 0; while (h.nhiemVu.tXong == null && s < 120) { h.buoc(1); s++; } if (h.nhiemVu.tXong != null) ok++; else ko.push(o.label); }
  h.lenh("tram"); let s = 0; while (h.nhiemVu.tXong == null && s < 120) { h.buoc(1); s++; }
  const cham = h.xe.reduce((a, c) => a + c.cham, 0);
  console.log(`${map}${seed ? "#" + seed : ""}: ${h.xe.length} xe, ${vat.length} đồ, tới được ${ok}/${vat.length}${ko.length ? " (không: " + ko.join(", ") + ")" : ""}, về trạm ${h.nhiemVu.tXong != null ? "✓" : "✗"}, chạm ${cham}`);
  if (ok < vat.length || h.nhiemVu.tXong == null) loi++;
}
console.log(loi ? `CHƯA ĐẠT ${loi} bản đồ` : "ĐẠT"); process.exit(loi ? 1 : 0);
