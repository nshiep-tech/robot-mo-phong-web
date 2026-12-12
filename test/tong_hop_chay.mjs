// ĐIỀU PHỐI kiểm thử hành vi bản Hợp nhất theo kịch bản: chạy song song, gom kết quả, viết báo cáo.
// TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
// Dùng:  node test/tong_hop_chay.mjs [thu_muc_ra] ;  biến môi trường: SONG_SONG (số tiến trình), CHI=nhom1,nhom2, BO_CU=1 (bỏ 10 bài test cũ)
import { spawn } from "child_process"; import fs from "fs"; import os from "os"; import path from "path";
const T = new URL("./", import.meta.url).pathname, RA = process.argv[2] || path.join(T, "../ket_qua_tong_hop");
fs.mkdirSync(RA, { recursive: true });
const MA_TRAN = {
  toi_vat: ["nha3", "nha5", "kho", "toanha", "benhvien", "canho", "labictu"], chuoi: ["nha5", "canho", "labictu", "benhvien"], cua: ["nha5", "ngaunhien"],
  thung: ["nha3", "kho", "labictu"], su_co: ["nha3", "nha5", "benhvien", "labictu"], nhieu: ["nha3", "nha5"], pin: ["nha5", "benhvien"], do_dac: ["nha3", "nha5", "labictu"],
  canh_gioi: ["nha5", "canho", "labictu", "benhvien"], kham_pha: ["nha5", "benhvien", "labictu", "kho"], nguoi_la: ["nha5", "labictu"], lenh: ["nha5"], bao_mat: ["nha3"],
  dinh_vi: ["nha5", "labictu"], cho_dung: ["nha3", "nha5", "kho", "toanha", "benhvien", "canho", "labictu", "nha5@8", "benhvien@8", "labictu@8"], ben: ["nha5", "benhvien"],
};
const TEN = { toi_vat: "Tới vật / về trạm", chuoi: "Chuỗi lệnh", cua: "Đóng–mở cửa", thung: "Vật cản bất ngờ", su_co: "Sự cố phần cứng & liên lạc", nhieu: "Gây nhiễu sóng", pin: "Pin / thời hạn / tốc độ",
  do_dac: "Đồ đạc thay đổi", canh_gioi: "Cảnh giới", kham_pha: "Khám phá", nguoi_la: "Người lạ", lenh: "Hiểu lệnh tiếng Việt", bao_mat: "An ninh (lệnh giả)", dinh_vi: "Định vị", cho_dung: "Thiếu chỗ đứng / xếp hàng", ben: "Độ bền đi–về", cu: "10 bài test cũ" };
const CU = ["honhat_kichban", "honhat_them", "honhat_bosung", "honhat_canh_gioi", "honhat_lenh_linh_hoat", "honhat_bando_them"];   // 6 bài có tiêu chí ĐẠT/CHƯA rõ; 4 bài còn lại (mo_rong, ket, kp, loi) chỉ in số liệu
const jobs = []; const chi = process.env.CHI && process.env.CHI.split(",");
for (const [g, ms] of Object.entries(MA_TRAN)) if (!chi || chi.includes(g)) for (const m of ms) jobs.push({ nhom: g, bando: m, args: [path.join(T, "tong_hop_kichban.mjs"), g, ...m.split("@")], tmax: 1500 });
if (!process.env.BO_CU && (!chi || chi.includes("cu"))) for (const t of CU) jobs.push({ nhom: "cu", bando: t, args: [path.join(T, t + "_test.mjs")], tmax: 1500, cu: true });
// việc nặng chạy trước để cân tải
const nang = { canh_gioi: 5, kham_pha: 5, cu: 4, ben: 4, toi_vat: 3, su_co: 3, chuoi: 2 }; jobs.sort((a, b) => (nang[b.nhom] || 1) - (nang[a.nhom] || 1));
const SS = +(process.env.SONG_SONG || os.cpus().length), kq = []; let i = 0, xong = 0; const t0 = Date.now();
function chay(j) {
  return new Promise(res => {
    const s = Date.now(), p = spawn(process.execPath, j.args, { cwd: path.join(T, "..") }); let out = "", err = "";
    const kill = setTimeout(() => { p.kill("SIGKILL"); err += "\n[HẾT GIỜ " + j.tmax + " s]"; }, j.tmax * 1000);
    p.stdout.on("data", d => out += d); p.stderr.on("data", d => err += d);
    p.on("close", code => { clearTimeout(kill); const giay = (Date.now() - s) / 1000, L = [];
      if (j.cu) { const ket = out.trim().split("\n").pop(); L.push({ nhom: "cu", bando: j.bando, ma: j.bando + "_test.mjs", dat: code === 0 && !/CHƯA ĐẠT|✗/.test(out), ct: ((/ĐẠT/.test(out) ? "ĐẠT · " : "không có dòng kết luận (bài chỉ in kết quả) · mã thoát " + code + " · ") + ket).slice(0, 150) }); }
      else { for (const l of out.split("\n")) { try { if (l.startsWith("{")) L.push(JSON.parse(l)); } catch (e) {} } if (!L.length || code !== 0 && !L.some(x => !x.dat)) L.push({ nhom: j.nhom, bando: j.bando, ma: "tiến trình chạy được", dat: false, ct: `mã thoát ${code}; ${err.split("\n").filter(Boolean).slice(0, 3).join(" | ").slice(0, 300)}` }); }
      for (const x of L) kq.push(Object.assign({ giay: +giay.toFixed(0) }, x)); xong++;
      console.log(`[${xong}/${jobs.length}] ${j.nhom}/${j.bando}: ${L.filter(x => x.dat).length}/${L.length} đạt, ${giay.toFixed(0)} s`); res(); });
  });
}
await Promise.all(Array.from({ length: SS }, async () => { while (i < jobs.length) await chay(jobs[i++]); }));
kq.sort((a, b) => (a.nhom + a.bando).localeCompare(b.nhom + b.bando, "vi"));
const dat = kq.filter(x => x.dat).length, tong = kq.length, phut = ((Date.now() - t0) / 60000).toFixed(1);
fs.writeFileSync(path.join(RA, "ket_qua.json"), JSON.stringify({ ngay: new Date().toISOString(), tong, dat, phut: +phut, commit: process.env.COMMIT || "", kq }, null, 1));
let md = `# BÁO CÁO KIỂM THỬ HÀNH VI THEO KỊCH BẢN – ROBOT LINK, bản Hợp nhất\n\n**NGUYỄN SỸ HIỆP** – Bộ môn Điện tử, Khoa Kỹ thuật & Công nghệ, Trường ĐH Công nghệ Thông tin & Truyền thông (ICTU), ĐH Thái Nguyên\n\n`;
md += `Phiên bản mã: \`${process.env.COMMIT || "?"}\` · ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · ${SS} tiến trình song song · ${phut} phút\n\n## Kết luận: **${dat}/${tong}** tiêu chí đạt (${(100 * dat / tong).toFixed(1)} %)\n\n`;
const sai = kq.filter(x => !x.dat);
md += sai.length ? `### ${sai.length} tiêu chí CHƯA ĐẠT (cần xem)\n\n| Nhóm | Bản đồ | Tiêu chí | Chi tiết |\n|---|---|---|---|\n${sai.map(x => `| ${TEN[x.nhom] || x.nhom} | ${x.bando} | ${x.ma} | ${String(x.ct).replace(/\|/g, "/")} |`).join("\n")}\n\n` : "Không có tiêu chí nào rớt.\n\n";
md += `## Tổng hợp theo nhóm kịch bản\n\n| Nhóm | Đạt | Tổng |\n|---|---|---|\n`;
const nh = {}; for (const x of kq) { const o = nh[x.nhom] = nh[x.nhom] || { d: 0, t: 0 }; o.t++; if (x.dat) o.d++; }
for (const [g, o] of Object.entries(nh)) md += `| ${TEN[g] || g} | ${o.d} | ${o.t} ${o.d === o.t ? "✅" : "⚠"} |\n`;
md += `\n## Chi tiết từng tiêu chí\n\n| | Nhóm | Bản đồ | Tiêu chí | Chi tiết |\n|---|---|---|---|---|\n${kq.map(x => `| ${x.dat ? "✅" : "❌"} | ${TEN[x.nhom] || x.nhom} | ${x.bando} | ${x.ma} | ${String(x.ct).replace(/\|/g, "/")} |`).join("\n")}\n`;
md += `\n> Lưu ý trung thực: đây là kiểm thử trong mô phỏng MuJoCo (vật lý xe 4 bánh), chưa phải xe thật. Một số kịch bản dùng số ngẫu nhiên (xáo trộn đồ, hẹn sự cố ngẫu nhiên, người lạ) nên mỗi lần chạy có thể lệch nhẹ.\n`;
fs.writeFileSync(path.join(RA, "BAO_CAO.md"), md);
console.log(`\nTỔNG: ${dat}/${tong} đạt · ${phut} phút · báo cáo: ${RA}/BAO_CAO.md`); process.exitCode = dat === tong ? 0 : 1;
