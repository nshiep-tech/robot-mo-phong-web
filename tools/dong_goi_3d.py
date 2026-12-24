"""Gộp các tệp STL + parts.json (xuất từ bản thiết kế CAD) thành 1 tệp .bin nhẹ + 1 tệp .json cho web/xem3d.js. NGUYỄN SỸ HIỆP – ICTU
Dùng: python3 tools/dong_goi_3d.py THU_MUC_CAD web/cad/ten      (toạ độ lưu int16, 1 đơn vị = "buoc" mm)"""
import json, os, struct, sys
vao, ra = sys.argv[1:3]; D = json.load(open(os.path.join(vao, "parts.json"), encoding="utf-8")); manh = [m for p in D["phan"] for m in p["manh"]]
def doc(f):
    b = open(os.path.join(vao, f), "rb").read(); n, = struct.unpack_from("<I", b, 80)
    return [v for i in range(n) for v in struct.unpack_from("<9f", b, 96 + i * 50)]
S = [doc(m["file"]) for m in manh]; buoc = max(abs(v) for s in S for v in s) / 32000
with open(ra + ".bin", "wb") as f:
    for m, s in zip(manh, S): f.write(struct.pack(f"<{len(s)}h", *(round(v / buoc) for v in s))); m["so"] = len(s); m.pop("file"); m.pop("tam_giac", None)
json.dump(dict(buoc=buoc, phan=D["phan"]), open(ra + ".json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(ra, len(S), "mảnh", os.path.getsize(ra + ".bin") // 1024, "KB")
