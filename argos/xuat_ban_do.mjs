// Xuất hình học sân từ mô phỏng web (đúng bản đồ bản Hợp nhất) sang JSON cho ARGoS – NGUYỄN SỸ HIỆP, ICTU
// Chạy: node argos/xuat_ban_do.mjs nha5 canho ...
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname; globalThis.RobotCore = require(W + "core.js");
const H = require(W + "house.js"); try { require(W + "bando-them.js"); } catch (e) {} const G = require(W + "luoi.js"), HN = require(W + "honhat.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
for (const map of (process.argv.slice(2).length ? process.argv.slice(2) : ["nha5"])) {
  const h = new HN(mj, H, G, xml, P).dung(map, 4);
  const vat = h.obs.map(o => o.kind === "cyl" ? { loai: "tru", x: +o.x.toFixed(3), y: +o.y.toFixed(3), r: +o.r.toFixed(3), ten: o.label || "" }
                                              : { loai: o.kind === "wall" ? "tuong" : "hop", x: +o.x.toFixed(3), y: +o.y.toFixed(3), hx: +o.hx.toFixed(3), hy: +o.hy.toFixed(3), ten: o.label || "" });
  const out = { ten: map, bien: h.bounds, tram: { x: h.dock.x, y: h.dock.y }, xe: h.xe.map(c => ({ x: +c.x.toFixed(3), y: +c.y.toFixed(3), yaw: +c.yaw.toFixed(3) })),
    phong: Object.values(h.H.ROOMS).map(r => ({ ten: r.name, x: r.center ? r.center.x : 0, y: r.center ? r.center.y : 0 })), vat };
  fs.writeFileSync(new URL(`./ban_do/${map}.json`, import.meta.url), JSON.stringify(out, null, 1));
  console.log(map, "→", vat.length, "vật,", out.xe.length, "xe, biên", JSON.stringify(h.bounds));
}
