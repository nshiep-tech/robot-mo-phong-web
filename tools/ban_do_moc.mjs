// BẢN ĐỒ MÓC – các module bọc (ghi đè) hàm nào của HopNhat.prototype, theo thứ tự nạp trong honhat.html.
// TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
// Dùng:  node tools/ban_do_moc.mjs        → ghi BAN_DO_MOC.md
//        node tools/ban_do_moc.mjs --kiem → chỉ kiểm tra BAN_DO_MOC.md còn khớp mã (dùng trong kiểm thử)
// Lớp nạp SAU nằm NGOÀI: nó chạy trước và quyết định có gọi lớp trong hay không.
import fs from "fs"; import path from "path";
const GOC = path.join(new URL(".", import.meta.url).pathname, ".."), W = path.join(GOC, "web");
const html = fs.readFileSync(path.join(W, "honhat.html"), "utf8");
const tep = [...html.matchAll(/<script src="(honhat[\w-]*\.js)"/g)].map(m => m[1]);
const moc = {};   // tên hàm → [{ tep, kieu }]
for (const t of tep) {
  const s = fs.readFileSync(path.join(W, t), "utf8"), boc = new Set();
  for (const m of s.matchAll(/\b(\w+) = P\.(\w+)[,;]/g)) if (new RegExp(`\\b${m[1]}\\b[^;]*\\.(call|apply)\\(`).test(s)) boc.add(m[2]);
  for (const m of s.matchAll(/\bP\.(\w+) = (?:function|\()/g)) {
    const ten = m[1]; (moc[ten] ||= []);
    if (!moc[ten].some(x => x.tep === t)) moc[ten].push({ tep: t, kieu: boc.has(ten) ? "bọc" : moc[ten].length ? "THAY HẲN" : "gốc" });
  }
}
for (const v of Object.values(moc)) if (v[0].kieu === "bọc") v.unshift({ tep: "honhat.js", kieu: "gốc" });   // gốc là phương thức của lớp HopNhat
const ds = Object.entries(moc).filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
let md = `# Bản đồ móc – HopNhat.prototype\n\nTự sinh bởi \`node tools/ban_do_moc.mjs\` – không sửa tay.\n\n` +
  `Thứ tự nạp: ${tep.map(t => "`" + t + "`").join(" → ")}\n\n` +
  `Mỗi dòng đọc từ trong ra ngoài. **bọc**: lớp này gọi lại lớp trước. **THAY HẲN**: lớp trước không còn chạy trên web.\n\n` +
  `| Hàm | Số lớp | Chuỗi (trong → ngoài) |\n|---|---|---|\n`;
for (const [ten, v] of ds) md += `| \`${ten}\` | ${v.length} | ${v.map(x => `${x.tep.replace(/\.js$/, "")} (${x.kieu})`).join(" → ")} |\n`;
md += `\nTổng: ${ds.length} hàm có từ 2 lớp trở lên.\n`;
const ra = path.join(GOC, "BAN_DO_MOC.md");
if (process.argv.includes("--kiem")) {
  const cu = fs.existsSync(ra) ? fs.readFileSync(ra, "utf8") : "";
  if (cu !== md) { console.log("✗ BAN_DO_MOC.md đã cũ – chạy: node tools/ban_do_moc.mjs"); process.exit(1); }
  console.log("✓ BAN_DO_MOC.md khớp mã (" + ds.length + " hàm nhiều lớp)");
} else { fs.writeFileSync(ra, md); console.log("đã ghi BAN_DO_MOC.md: " + ds.length + " hàm nhiều lớp"); }
