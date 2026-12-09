import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js";
import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/", import.meta.url).pathname + "ketqua/huan_luyen.json")).tham_so_hoc;
if (process.env.VMAX) P[1] = +process.env.VMAX;
const mj = await load(); const xml = fs.readFileSync(new URL("../mujoco/", import.meta.url).pathname + "xe4wd.xml", "utf8");
const MAPS = (process.env.MAPS || "nha5").split(","), N = +(process.env.N || 4);
for (const map of MAPS) {
  const h = new HN(mj, H, G, xml, P).dung(map, N); const t0 = Date.now();
  const nv = [["vat", h.sc.obstacles.filter(o => o.id)[Math.floor(h.sc.obstacles.filter(o => o.id).length / 2)].id], ["tram"]];
  for (const [l, a] of nv) { h.lenh(l, a); let s = 0; while (h.nhiemVu.tXong == null && s < 240) { h.buoc(1); s++; }
    console.log(map, N, "xe", l, a || "", "| xong", h.nhiemVu.tXong ? h.nhiemVu.tXong.toFixed(1) + " s" : "CHƯA (" + h.xe.map(c => c.ten + ":" + c.trangThai).join(",") + ")",
      "| chạm", h.xe.map(c => c.cham).join("/"), "| phanh", h.xe.map(c => c.phanh).join("/"), "| trượt TB", h.xe.map(c => (100 * c.truot / Math.max(1, c.nTruot)).toFixed(0) + "%").join("/"), "| quãng", h.xe.map(c => c.quang.toFixed(1)).join("/"), `| máy ${((Date.now() - t0) / 1000).toFixed(0)}s`); }
  console.log(h.nhatKy.slice(-6).map(e => e.t.toFixed(0) + "s " + e.s).join("\n"));
}
