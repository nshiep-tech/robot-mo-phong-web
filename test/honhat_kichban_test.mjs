// Kiểm mô-đun honhat-kichban.js (kịch bản/tình huống chuyển từ bản Nhà) + chuỗi lệnh giữ đúng xe
import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W = new URL("../web/", import.meta.url).pathname;
globalThis.RobotCore = require(W + "core.js"); const H = require(W + "house.js"), G = require(W + "luoi.js"), HN = require(W + "honhat.js");
globalThis.RobotHouse = H; globalThis.HopNhat = HN; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require(W + "honhat-mo-rong.js"); require(W + "honhat-them.js"); require(W + "honhat-kichban.js");
const P = JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;
const mj = await load(), xml = fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url), "utf8");
let loi = 0; const kiem = (ok, s) => { console.log((ok ? "✓ " : "✗ ") + s); if (!ok) loi++; };
const chay = (h, s, dk) => { for (let k = 0; k < s; k++) { h.buoc(0.5); if (dk && dk()) return k / 2; } return null; };
const moi = (map, n) => { const h = new HN(mj, H, G, xml, P).dung(map, n); h.pinOn = false; return h; };
const log = h => h.nhatKy.map(e => e.s).join("\n");
const CHI = process.env.CHI; if (CHI) console.log("chỉ mục", CHI);
// 1. Chuỗi chỉ R1 làm, có bước quét
{ const h = moi("nha5", 4); const x0 = h.xe.map(c => [c.x, c.y]);
  h.lenhChu("r1 vào tủ lạnh rồi quét rồi vào giường"); const t = chay(h, 400, () => !h.chuoi);
  const dichuyen = h.xe.slice(1).map((c, k) => Math.hypot(c.x - x0[k + 1][0], c.y - x0[k + 1][1])), g = h.sc.obstacles.find(o => o.id === "giuong").approach;
  kiem(t != null && Math.hypot(h.xe[0].x - g.x, h.xe[0].y - g.y) < 0.6 && Math.max(...dichuyen) < 0.3 && /quét 360° xong/.test(log(h)), `“r1 vào tủ lạnh rồi quét rồi vào giường”: chỉ R1 đi (xe khác dịch tối đa ${Math.max(...dichuyen).toFixed(2)} m), xong sau ${t} s`); }
// 2. Hỏng hẳn giữa đường → giao việc cho xe khác
{ const h = moi("nha5", 2); h.lenhChu("R1 tới giường"); chay(h, 6); h.henSuCo([0], "honghan", 0); chay(h, 6);
  kiem(/giao việc .* của R1 cho R2/.test(log(h)) && h.xe[1].path, "Hỏng hẳn: R1 đứng yên, việc giao cho R2"); }
// 3. Cắt sóng R1 khi đang đi → quá 60 s giao lại
{ const h = moi("nha5", 2); h.lenhChu("R1 tới giường"); chay(h, 2); h.suCoNgay(0, "matsong"); h.xe[0].tMat60 = h.t - 59;
  const t = chay(h, 20, () => /mất liên lạc quá 60 s/.test(log(h)));
  kiem(t != null || h.xe[0].path == null, `Cắt sóng: ${t != null ? "quá 60 s → trạm giao lại việc" : "R1 đã tới nơi trước 60 s (không cần giao)"}`); }
// 4. Gây nhiễu → lệnh chờ ở trạm, hết nhiễu → xe nhận
{ const h = moi("nha3", 1); h.datNhieu(true); h.__tuXa = true; h.lenhChu("R1 tới tủ lạnh"); h.__tuXa = false; chay(h, 2); const cho = !!h.xe[0].lenhCho;
  h.datNhieu(false); chay(h, 4); kiem(cho && !h.xe[0].lenhCho && h.xe[0].path, "Gây nhiễu: lệnh nằm chờ; hết nhiễu thì xe nhận và đi"); }
// 5. Lấy tủ lạnh khỏi nhà → xe tới, không thấy, xoá nhớ, về trạm
{ const h = moi("nha3", 1); h.triNho.tu_lanh = { x: 0, y: 0 }; h.anDo("tu_lanh", true); h.lenhChu("R1 tới tủ lạnh"); chay(h, 200, () => /không thấy \(đã bị lấy đi\)/.test(log(h)));
  kiem(/không thấy \(đã bị lấy đi\)/.test(log(h)) && !h.triNho.tu_lanh, "Đồ bị lấy đi: xe tới, không thấy, xoá trí nhớ, tự về trạm");
  h.traLaiTatCa(); kiem(h.obs.includes(h.sc.obstacles.find(o => o.id === "tu_lanh")), "Trả lại tất cả: tủ lạnh có lại"); }
// 6. Cảnh giới cố định theo vùng: R1 hỏng → xe gần nhất nhận thêm vùng
{ const h = moi("nha5", 3); h.ttCheDo = "codinh"; h.ttChuKy = 15; h.lenhChu("tuần tra"); chay(h, 20); h.suCoNgay(0, "honghan"); chay(h, 6);
  kiem(/nhận thêm vùng/.test(log(h)), "Cảnh giới cố định: R1 hỏng → xe khác nhận thêm vùng"); }
// 7. Thời hạn
{ const h = moi("nha5", 2); h.thoiHan = 8; h.lenh("vat", "giuong"); chay(h, 30); kiem(/Quá thời hạn/.test(log(h)), "Quá thời hạn → xe chưa xong tự về trạm"); }
// 8. Hẹn sự cố ngẫu nhiên
{ const h = moi("nha3", 2); h.henSuCo([1], "ket30", "ngaunhien"); let a = false; chay(h, 200, () => (a = a || /GÂY SỰ CỐ R2: kẹt 30 giây/.test(log(h))) && /tự thoát sau 30 s/.test(log(h))); kiem(a && /GÂY SỰ CỐ R2: kẹt 30 giây/.test(log(h)) && /tự thoát sau 30 s/.test(log(h)), "Hẹn ngẫu nhiên trong 60 s: kẹt 30 s rồi tự thoát"); }
console.log(loi ? `CHƯA ĐẠT ${loi} mục` : "ĐẠT"); process.exitCode = loi ? 1 : 0;
