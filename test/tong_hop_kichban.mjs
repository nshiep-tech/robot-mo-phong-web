// KIỂM THỬ HÀNH VI THEO KỊCH BẢN – bản Hợp nhất (MuJoCo thật + các mô-đun honhat-*.js)
// TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
// Dùng:  node test/tong_hop_kichban.mjs <nhom> <bando> [N]   → in mỗi tiêu chí 1 dòng JSON: {"ma","dat","ct"}
// Chạy cả ma trận song song: node test/tong_hop_chay.mjs
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
globalThis.RobotHouse = H; globalThis.HopNhat = HN; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.RobotMemory = require(W + "kyuc.js");
require(W + "honhat-mo-rong.js"); require(W + "honhat-them.js"); require(W + "bando-them.js"); require(W + "honhat-kichban.js"); require(W + "honhat-bosung.js"); if (!process.env.KHONG_TIM_KY) require(W + "honhat-tim-ky.js"); if (!process.env.KHONG_CHO_DUNG) require(W + "honhat-cho-dung.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
const [NHOM, MAP, NN] = process.argv.slice(2); const N = +(NN || 4);
const ra = (ma, dat, ct) => console.log(JSON.stringify({ nhom: NHOM, bando: MAP, ma, dat: !!dat, ct }));
const chay = (h, s, dk) => { for (let k = 0; k < s; k++) { h.buoc(0.5); if (dk && dk()) return k / 2; } return null; };
const moi = (map, n, pin = false) => { const h = new HN(mj, H, G, xml, P).dung(map, n); h.pinOn = pin; h.luuNho = () => {}; h.triNho = {}; h.full = []; const g0 = h.ghi.bind(h); h.ghi = x => { h.full.push(x); g0(x); }; return h; };
const log = h => (h.full || h.nhatKy.map(e => e.s)).join("\n");
const gan = (c, p, r = 0.7) => Math.hypot(c.x - p.x, c.y - p.y) < r;
const vat = h => h.sc.obstacles.filter(o => o.id && o.approach && !o.an);
const chon = (h, k) => { const L = vat(h); return L[Math.min(L.length - 1, Math.floor(k * L.length))]; };
const ten = o => o.label.replace(/\(.*?\)/g, "").trim().toLowerCase();
// nhiệm vụ coi là xong khi bầy báo xong, hoặc mọi xe được giao việc đã tới nơi và không xe nào còn đi/chờ đường
const xongViec = h => h.nhiemVu.tXong != null || (h.t - h.nhiemVu.t0 > 5 && h.xe.every(c => !c.path && !c.choDuong) && h.xe.some(c => c.trangThai === "xong"));
const cham = h => h.xe.reduce((a, c) => a + c.cham, 0);

const NHOMS = {
  // 1. Lệnh “cả bầy tới vật” rồi “về trạm”: mọi xe tới nơi, không kẹt
  toi_vat(map) {
    const h = moi(map, N); let ch0 = 0;
    for (const k of [0, 0.34, 0.67, 0.99]) { const o = chon(h, k); if (!o) continue; h.lenh("vat", o.id); const thieu = h.xe.filter(c => !c.dich).map(c => c.ten); const t = chay(h, 600, () => xongViec(h));
      ra(`mọi xe được xếp chỗ hoặc xếp hàng quanh ${o.label}`, thieu.length === 0, thieu.length ? `${thieu.join(",")} KHÔNG được giao việc (ở “${h.xe.find(c => !c.dich).trangThai}”)` : (h.xe.some(c => c.hangCho) ? "có xe xếp hàng chờ" : "đủ chỗ"));
      const kep = h.xe.filter(c => c.trangThai !== "xong").map(c => c.ten + ":" + c.trangThai);
      ra(`tới ${o.label}`, t != null, t != null ? `xong ${t.toFixed(0)} s, chạm +${cham(h) - ch0}` : `QUÁ 300 s – xe chưa xong: ${kep.join(",")}`); ch0 = cham(h); }
    h.lenh("tram"); const t = chay(h, 600, () => xongViec(h));
    ra("về trạm (cả bầy)", t != null && h.xe.every(c => gan(c, c.nha, 0.7)), t != null ? `xong ${t.toFixed(0)} s` : "QUÁ 300 s – " + h.xe.map(c => c.ten + ":" + c.trangThai + ":" + Math.hypot(c.x - c.nha.x, c.y - c.nha.y).toFixed(1) + "m").join(","));
  },
  // 2. Chuỗi lệnh: đúng xe, đúng thứ tự, có chờ/quét
  chuoi(map) {
    const h = moi(map, N), L = vat(h), a = ten(L[0]), b = ten(L[Math.floor(L.length / 2)]), c2 = ten(L[L.length - 1]);
    const x0 = h.xe.map(c => [c.x, c.y]); const tl = h.lenhChu(`R1 tới ${a} rồi chờ 2 giây rồi quét rồi tới ${b}, tới ${c2}, về trạm`);
    const hieu = /Chuỗi/.test(tl); const t = chay(h, 1400, () => !h.chuoi);
    const khac = Math.max(...h.xe.slice(1).map((c, k) => Math.hypot(c.x - x0[k + 1][0], c.y - x0[k + 1][1])));
    ra("chuỗi 6 bước hiểu đúng", hieu, tl.slice(0, 90));
    ra("chuỗi chạy xong", t != null && /Hoàn thành chuỗi/.test(log(h)), t != null ? `${t.toFixed(0)} s` : "chưa xong sau 700 s");
    ra("chỉ R1 làm việc, xe khác đứng yên", khac < 0.3, `xe khác dịch tối đa ${khac.toFixed(2)} m`);
    ra("R1 về trạm cuối chuỗi", gan(h.xe[0], h.xe[0].nha, 0.7), "");
  },
  // 3. Đóng/mở cửa khi đang chạy; đi vòng khi có đường khác
  cua(map) {
    if (map === "nha5") { const h = moi("nha5", 1), k = H.DOORS.findIndex(d => d.id === "cua_ngu"); h.lenhChu("R1 tới giường"); chay(h, 4); h.cuaDong(k, true);
      chay(h, 120, () => h.xe[0].choDuong); ra("cửa duy nhất đóng → xe thấy và chờ", /thấy cửa phòng ngủ đã đóng/.test(log(h)) && !!h.xe[0].choDuong, `chạm ${h.xe[0].cham}`);
      h.cuaDong(k, false); const t = chay(h, 400, () => !h.xe[0].path && !h.xe[0].choDuong), ap = h.sc.obstacles.find(o => o.id === "giuong").approach;
      ra("mở cửa → xe thấy, đi tiếp tới đích", t != null && gan(h.xe[0], ap, 0.6), t != null ? `${t.toFixed(0)} s` : "không tới"); }
    else for (const seed of [1, 7]) { globalThis.BanDoThem.taoNgauNhien(seed); const h = moi("ngaunhien", 1), c = h.xe[0], dich = h.H.ROOMS.p3.center; h.lenh("diem", { i: 0, p: dich }); chay(h, 2);
      const k = c.path.map(p => H.DOORS.findIndex(d => Math.hypot(d.x - p.x, d.y - p.y) < 0.7)).find(q => q >= 0);
      if (k == null) { ra(`bản đồ ngẫu nhiên #${seed}: đóng cửa giữa đường`, false, "đường đi không qua cửa nào (không dựng được kịch bản)"); continue; }
      h.cuaDong(k, true); chay(h, 4); const con = !!G.plan(h.grid, { x: c.x, y: c.y }, dich, [], false);   // sau khi xe đã thấy cửa đóng: còn đường vòng không?
      const t = chay(h, 700, () => !c.path && !c.choDuong || (!con && c.choDuong));
      if (con) ra(`bản đồ ngẫu nhiên #${seed}: đóng ${H.DOORS[k].name}, CÒN đường vòng → xe đi vòng tới đích`, t != null && gan(c, dich, 0.7), `${t != null ? t.toFixed(0) + " s" : "không tới"}, chạm ${c.cham}`);
      else ra(`bản đồ ngẫu nhiên #${seed}: đóng ${H.DOORS[k].name}, KHÔNG còn đường → xe đứng chờ, không đâm cửa`, !!c.choDuong && /không còn đường – đứng chờ/.test(log(h)) && c.cham === 0, `choDuong=${!!c.choDuong}, chạm ${c.cham}`); }
  },
  // 4. Vật cản bất ngờ giữa đường
  thung(map) {
    const h = moi(map, 1), o = chon(h, 0.5); h.lenhChu(`R1 tới ${ten(o)}`); chay(h, 3); const c = h.xe[0], p = c.path[Math.min(c.path.length - 1, c.k + 1)];
    h.thaThung(p.x, p.y); const t = chay(h, 600, () => !c.path); ra(`thùng chắn lối → né, tới ${o.label}`, t != null && gan(c, o.approach, 0.7), t != null ? `${t.toFixed(0)} s, chạm ${c.cham}` : "không tới");
  },
  // 5. Sự cố phần cứng / liên lạc
  su_co(map) {
    const o = (h => chon(h, 0.5))(moi(map, 2));
    { const h = moi(map, 2); h.lenhChu(`R1 tới ${ten(o)}`); chay(h, 6); h.henSuCo([0], "honghan", 0); chay(h, 8);
      const gi = /giao việc .* của R1 cho R2/.test(log(h)); const t = chay(h, 600, () => !h.xe[1].path); ra("R1 hỏng hẳn → R2 nhận việc và làm xong", gi && t != null, `giao lại: ${gi}; R2 ${t != null ? "xong sau " + t.toFixed(0) + " s" : "chưa xong"}`); }
    { const h = moi(map, 2); h.lenhChu(`R1 tới ${ten(o)}`); chay(h, 2); h.suCoNgay(0, "matsong"); h.xe[0].tMat60 = h.t - 59; const t = chay(h, 30, () => /mất liên lạc quá 60 s/.test(log(h)));
      ra("mất sóng > 60 s → trạm giao lại việc", t != null || h.xe[0].path == null, t != null ? "đã giao lại" : "R1 đã tới trước 60 s"); }
    { const h = moi(map, 2); h.henSuCo([1], "ket30", "ngaunhien"); let a = false; chay(h, 200, () => { a = a || /GÂY SỰ CỐ R2: kẹt 30 giây/.test(log(h)); return a && /tự thoát sau 30 s/.test(log(h)); });
      ra("kẹt 30 s rồi tự thoát", a && /tự thoát sau 30 s/.test(log(h)), ""); }
    for (const loai of ["dongco", "lidar", "sutap", "pitreo", "nhac"]) { const h = moi(map, 4); h.lenh("vat", o.id); h.buoc(6); const c = h.xe[0]; h.gayLoi(0, loai);
      let s = 0; while (!xongViec(h) && s < 400) { h.buoc(1); s++; }
      const m = log(h).match(/🔎 R1 phát hiện sau ([\d.]+) s/), ph = !!m, xong = xongViec(h);
      ra(`lỗi ${loai}: phát hiện + bầy hoàn thành nhiệm vụ`, ph && xong, `phát hiện ${ph ? "sau " + m[1] + " s" : "KHÔNG"}; nhiệm vụ ${xong ? "xong lúc " + h.t.toFixed(0) + " s" : "CHƯA"}; R1 ${c.trangThai}`); }
  },
  // 6. Gây nhiễu sóng: lệnh chờ ở trạm, hết nhiễu thì chạy
  nhieu(map) {
    const h = moi(map, 1), o = chon(h, 0.4); h.datNhieu(true); h.__tuXa = true; h.lenhChu(`R1 tới ${ten(o)}`); h.__tuXa = false; chay(h, 2); const cho = !!h.xe[0].lenhCho;
    h.datNhieu(false); chay(h, 4); ra("nhiễu: lệnh nằm chờ; hết nhiễu xe nhận lệnh và đi", cho && !h.xe[0].lenhCho && !!h.xe[0].path, `chờ=${cho}`);
  },
  // 7. Pin yếu → về sạc; thời hạn nhiệm vụ → về trạm
  pin(map) {
    { const h = moi(map, 2, true), o = chon(h, 0.9); h.lenh("vat", o.id); chay(h, 8); h.datPin(0, 5); const t = chay(h, 400, () => /về trạm sạc/.test(log(h)));
      ra("pin 5 % → R1 bỏ việc về sạc", /về trạm sạc/.test(log(h)), (log(h).split("\n").filter(l => /pin|sạc/i.test(l)).pop() || "không có dòng nhật ký về pin").slice(0, 110)); }
    { const h = moi(map, 2); h.thoiHan = 8; h.lenh("vat", chon(h, 0.9).id); chay(h, 30); ra("quá thời hạn → xe chưa xong tự về trạm", /Quá thời hạn/.test(log(h)), ""); }
    { const h = moi(map, 2); h.datVmax(0.3); h.lenh("vat", chon(h, 0.3).id); chay(h, 4); const v = Math.max(...h.xe.map(c => c.vcap)); ra("đặt tốc độ tối đa 0,3 m/s được áp dụng", v <= 0.31, `vcap lớn nhất ${v.toFixed(2)}`); }
  },
  // 8. Đồ đạc thay đổi
  do_dac(map) {
    { const h = moi(map, 1), o = chon(h, 0.3); h.triNho[o.id] = { x: 0, y: 0 }; h.anDo(o.id, true); h.lenhChu(`R1 tới ${ten(o)}`); chay(h, 400, () => /không thấy \(đã bị lấy đi\)/.test(log(h)));
      ra("đồ bị lấy đi: xe tới, không thấy, xoá nhớ", /không thấy \(đã bị lấy đi\)/.test(log(h)) && !h.triNho[o.id], o.label);
      h.traLaiTatCa(); ra("trả lại tất cả → đồ trở lại bản đồ", h.obs.includes(o), ""); }
    { const h = moi(map, 2), o = chon(h, 0.5); h.triNho = { [o.id]: { x: o.approach.x, y: o.approach.y, ox: o.x, oy: o.y } }; const toi = h.doiDo(o.id); h.kpBatDau({ tim: o.id, song: true }); const t = chay(h, 900, () => h.kp.xong);
      const nho = h.triNho[o.id], conCu = nho && Math.hypot((nho.ox ?? 1e9) - (o.goc ? o.goc.x : 1e9), (nho.oy ?? 1e9) - (o.goc ? o.goc.y : 1e9)) < 0.05;
      ra("đồ bị dời → trí nhớ không còn giữ vị trí cũ (xoá nhớ khi ghé chỗ cũ, hoặc cập nhật vị trí mới)", !!toi && !conCu, `${o.label} → ${toi}; ${/không thấy – đồ đã bị dời/.test(log(h)) ? "xe ghé chỗ cũ, không thấy" : "xe tìm thấy ở chỗ mới trước khi ghé chỗ cũ"}`);
      ra("sau đó khám phá tìm lại được đồ", t != null, t != null ? t.toFixed(0) + " s" : "không tìm thấy"); }
  },
  // 9. Cảnh giới: ít trùng lặp, không bỏ trống phòng quá lâu, phủ thay khi xe hỏng
  canh_gioi(map) {
    for (const hong of [false, true]) { const h = moi(map, 4), toi = []; const T0 = h.tuanTiep; h.lenhChu("tuần tra");
      const R = Object.keys(H.ROOMS); const lan = {}; for (let s = 0; s < 600; s++) { h.buoc(0.5); if (hong && s === 200) h.lenhChu("R1 hỏng động cơ");
        for (const c of h.xe) if (c.dich && Math.hypot(c.x - c.dich.x, c.y - c.dich.y) < 1 && h.t > 1) { const q = H.roomAt(c.x, c.y); const L = lan[q] = lan[q] || []; if (!L.length || h.t - L[L.length - 1] > 5) L.push(h.t); } }
      let ho = 0, hq = ""; for (const q of R) { const L = [0, ...(lan[q] || []), h.t]; for (let k = 1; k < L.length; k++) if (L[k] - L[k - 1] > ho) { ho = L[k] - L[k - 1]; hq = H.ROOMS[q].name; } }
      const phuHet = R.every(q => (lan[q] || []).length > 0);
      ra(`tuần tra 300 s${hong ? " (R1 hỏng ở 100 s)" : ""}: mọi phòng được ghé`, phuHet, `phòng bỏ trống lâu nhất ${ho.toFixed(0)} s (${hq}); chạm ${cham(h)}`);
      ra(`tuần tra${hong ? " có xe hỏng" : ""}: không phòng nào bỏ trống > 200 s`, ho <= 200, `${ho.toFixed(0)} s`); }
  },
  // 10. Khám phá chưa biết bản đồ: kiểu kiến và đấu giá
  kham_pha(map) {
    for (const kien of [false, true]) { const h = moi(map, 4); let gap = 0; const og = h.ghi.bind(h); h.ghi = s => { if (/gặp/.test(s)) gap++; og(s); }; h.kpBatDau({ kien, song: !kien, moi: true });
      const t = chay(h, 1600, () => h.kp.xong); ra(`khám phá kiểu ${kien ? "kiến" : "đấu giá"}: phủ ≥ 85 % bản đồ`, h.kp.pct >= 85, `${h.kp.pct.toFixed(0)} % sau ${(h.kp.tXong ?? t ?? 800).toFixed(0)} s${kien ? ", " + gap + " lần trao bản đồ" : ""}`); }
    for (const k of [0.2, 0.6, 0.95]) { const h = moi(map, 4), o = chon(h, k); let dmin = 1e9; h.kpBatDau({ tim: o.id, song: true, moi: true });
      const t = chay(h, 1600, () => { for (const c of h.xe) dmin = Math.min(dmin, Math.hypot(c.x - o.x, c.y - o.y)); return h.kp.xong; });
      const thay = /Đồng thuận:/.test(log(h)); ra(`tìm ${o.label} chưa biết chỗ`, thay, thay ? `${t.toFixed(0)} s` : `KHÔNG tìm thấy: bầy báo phủ ${h.kp.pct.toFixed(0)} % bản đồ sau ${(t ?? 800).toFixed(0)} s, xe tới gần nhất ${dmin.toFixed(1)} m (tầm camera 3 m, cung ±31°)`); }
  },
  // 11. Người lạ
  nguoi_la(map) {
    for (const kieu of ["langvang", "rinhmo", "bochay", "nap"]) { const h = moi(map, 3); h.phanUng = { coi: true, anh: true, bam: true, chan: true }; h.thaNguoiLa(kieu); h.lenhChu("tuần tra");
      const t = chay(h, 500, () => /phát hiện NGƯỜI LẠ/.test(log(h))); const ph = /phát hiện NGƯỜI LẠ/.test(log(h));
      let ct = ph ? `phát hiện sau ${t.toFixed(0)} s` : "không phát hiện trong 250 s"; let ok = ph;
      if (kieu === "bochay" && ph) { chay(h, 60); ok = /🏃/.test(log(h)); ct += ok ? "; người lạ bỏ chạy" : "; KHÔNG thấy phản ứng bỏ chạy"; }
      ra(`người lạ kiểu “${kieu}” bị phát hiện`, ok, ct); }
  },
  // 12. Hiểu lệnh tiếng Việt linh hoạt
  lenh(map) {
    const h = moi(map, 4);
    const T = [["xe 1 tới sôfa", /R1.*Sofa/i], ["r2 toi tu lanh", /R2.*Tủ lạnh/i], ["R1 và R3 tới bếp", /R1.*R3|R1.*·.*R3/i], ["tất cả về trạm", /trạm/i], ["quét", /quét|Quét/], ["bay lên trời", /Chưa hiểu/]];
    for (const [s, re] of T) { const tl = h.lenhChu(s); ra(`lệnh “${s}”`, re.test(tl + "\n" + log(h)), tl.slice(0, 80)); }
    h.lenh("tram"); ra("lệnh “phòng” không bị hiểu thành “hỏng”", !/hỏng/.test(h.lenhChu("R1 tới phòng khách")), "");
  },
  // 13. An ninh: lệnh giả, phát lại
  bao_mat(map) {
    const h = moi(map, 2); h.thuLenhGia(); h.thuLenhGia("phatlai");
    ra("lệnh giả bị từ chối (sai chữ ký)", /TỪ CHỐI: sai chữ ký/.test(log(h)), ""); ra("gói phát lại bị từ chối", /chống phát lại/.test(log(h)), "");
  },
  // 14. Định vị: bỏ IMU thì sai số tăng
  dinh_vi(map) {
    const e = {}; for (const imu of [true, false]) { const h = moi(map, 1); h.tuDinhVi = true; h.camBien = { imu, lidar: false, uwb: false }; h.lenh("vat", chon(h, 0.5).id); let m = 0; chay(h, 150, () => { m = Math.max(m, h.xe[0].locErr); return false; }); e[imu] = m; }
    ra("tắt IMU (chỉ encoder) → sai số định vị lớn hơn", e.false > e.true, `có IMU ${e.true.toFixed(2)} m · không IMU ${e.false.toFixed(2)} m`);
  },
  // 15. Độ bền: nhiều lượt đi–về liên tiếp, đếm lần kẹt
  ben(map) {
    const h = moi(map, N), L = vat(h); let ok = 0, tong = 0, kep = 0;
    for (let k = 0; k < 8; k++) { const o = L[(k * 7) % L.length]; h.lenh("vat", o.id); const t = chay(h, 400, () => xongViec(h)); tong++; if (t != null) ok++; else kep++;
      h.lenh("tram"); const t2 = chay(h, 400, () => xongViec(h)); tong++; if (t2 != null) ok++; else kep++; }
    ra("16 chặng đi–về liên tiếp: ≥ 95 % tới nơi", ok / tong >= 0.95, `${ok}/${tong} chặng; chạm ${cham(h)}`);
  },
  // 16. Thiếu chỗ đứng quanh đích: xe thừa xếp hàng, nhiệm vụ vẫn báo xong; xe giữ chỗ hỏng thì xe chờ vào thay
  cho_dung(map) {
    const h0 = moi(map, N), ds = vat(h0).filter(o => h0.vongQuanh(o.approach || o, N).length < N).slice(0, 3);
    if (!ds.length) return ra(`${map}: không có vật nào thiếu chỗ cho ${N} xe`, true, "không áp dụng (không dựng được kịch bản)");
    for (const o of ds) {
      const h = moi(map, N); h.lenh("vat", o.id); const hang = h.xe.filter(c => c.hangCho).map(c => c.ten), t = chay(h, 600, () => h.nhiemVu.tXong != null);
      ra(`${o.label}: thiếu chỗ → xe thừa (${hang.join(",") || "?"}) xếp hàng, nhiệm vụ báo xong`, hang.length > 0 && t != null && /xếp hàng chờ gần đó/.test(log(h)), t != null ? `${t.toFixed(0)} s, chạm ${cham(h)}` : "nhiệm vụ KHÔNG báo xong sau 300 s");
      const gv = h.xe.find(c => c.slotCho); if (!gv || !hang.length) continue; const cho = gv.dich; h.suCoNgay(gv.i, "honghan");
      const t2 = chay(h, 120, () => h.xe.some(c => hang.includes(c.ten) && c.dich && Math.hypot(c.dich.x - cho.x, c.dich.y - cho.y) < 0.3));
      ra(`${o.label}: xe giữ chỗ (${gv.ten}) hỏng → xe đang chờ vào thay`, t2 != null, t2 != null ? `${t2.toFixed(0)} s: ${h.xe.filter(c => hang.includes(c.ten) && c.dich && Math.hypot(c.dich.x - cho.x, c.dich.y - cho.y) < 0.3).map(c => c.ten).join(",")} nhận chỗ` : "không xe đang chờ nào nhận chỗ trống"); }
  },
};
const f = NHOMS[NHOM]; if (!f) { console.error("nhóm không có:", NHOM); process.exit(2); }
try { await f(MAP); } catch (e) { ra("LỖI CHẠY KỊCH BẢN", false, String(e && e.stack || e).split("\n").slice(0, 3).join(" | ").slice(0, 300)); }
