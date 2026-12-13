// Kiểm tra cú pháp mọi đoạn <script> viết thẳng trong các trang web (chống lỗi làm trang kẹt "Đang khởi động") – NGUYỄN SỸ HIỆP, ICTU
import fs from "fs"; import vm from "vm";
const W = new URL("../web/", import.meta.url).pathname; let loi = 0;
for (const f of fs.readdirSync(W).filter(f => f.endsWith(".html"))) {
  const s = fs.readFileSync(W + f, "utf8"), re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g; let m, i = 0;
  while ((m = re.exec(s))) { i++; if (/type="(module|application\/json|text\/template)"/.test(m[1])) continue;
    try { new vm.Script(m[2], { filename: `${f}#${i}` }); } catch (e) { loi++; console.log(`LỖI ${f} đoạn script ${i}: ${e.message}`); } }
}
console.log(loi ? "CHƯA ĐẠT" : "ĐẠT – cú pháp mọi trang web"); process.exitCode = loi ? 1 : 0;
