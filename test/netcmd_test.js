// Lệnh đi qua mạng: robot ở sâu sau tường bê tông nhận lệnh gián tiếp qua các robot làm cầu
const C = require("../web/core.js"), H = require("../web/house.js"), SW = require("../web/swarm.js");
const brain = new C.MLPBrain(require("../web/brains/hoc_thang_300k.json"));
H.use("toanha"); const sc = H.buildScenario(H.START, null, []), st = [H.START].concat(H.MAPS.toanha.STARTS);
const R = st.map((s, k) => { const sim = new C.Sim(), c = JSON.parse(JSON.stringify(sc)); c.start = s; sim.load(c, { seed: 3 + k, randomize: true, endOnGoal: false, maxSteps: 1e9, bump: true }); return { sim, nav: new H.Navigator() }; });
const sw = new SW.Swarm(H); sw.setup(R[0], R.slice(1));
const run = (n, until) => { for (let i = 0; i < n; i++) { sw.sync(); sw.coordinate(0.1); if (i % 5 === 0) { sw.mesh(); sw.relay(); } for (const r of R) r.sim.step(r.nav.busy && !r.hold ? r.nav.act(r.sim, o => brain.act(o)) : [0, 0]); if (until && until()) return true; } return false; };
sw.mesh(); sw.sendCmd(0, "tới hộp sơ cứu"); run(9000, () => !R.some(r => r.nav.busy) && !sw.cmds.some(c => !c.done));
console.log("Bước 1:", R.map(r => `${r.name}@${H.roomAt(r.sim.x, r.sim.y)}:${r.nav.phase}`).join(" "));
sw.sendCmd(0, "tới tủ điện tầng rồi quay về trạm");
run(12000, () => !R.some(r => r.nav.busy) && !sw.cmds.some(c => !c.done));
console.log("Bước 2:", R.map(r => `${r.name}@${H.roomAt(r.sim.x, r.sim.y)}:${r.nav.phase}`).join(" "));
console.log(sw.events.filter(e => /📡|tiếp sóng/.test(e.msg)).map(e => "  " + e.msg).join("\n"));
