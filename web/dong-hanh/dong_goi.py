"""Gộp STL + parts.json (xuất từ bản CAD "Xe đi theo người cao tuổi") thành xe.bin + xe.json cho trang này. NGUYỄN SỸ HIỆP – ICTU
Dùng: python3 web/dong-hanh/dong_goi.py THU_MUC_CAD        (chỉ phục vụ xe đồng hành, không dùng cho robot bầy đàn)"""
import json, os, struct, sys
vao, ra = sys.argv[1], os.path.dirname(os.path.abspath(__file__)); D = json.load(open(os.path.join(vao, "parts.json"), encoding="utf-8"))
TACH = {"khung-gam": 0, "cau-gia-lac": -60, "mo-to": 0, "lop": 0, "phanh": 0, "pin": 130, "ngan-pin": 40, "may-tinh": 130, "mach-cong-suat": 130, "cam-bien": 330, "san-chan": 130, "cot-truoc": 330, "tay-cam": 480,
        "man-hinh-mat": 480, "khung-ghe": 560, "vo-than": 330, "khoang-do": 680, "yen": 820, "tay-vin-trai": 700, "tay-vin-phai": 700, "the-deo": 480, "thung-hang": 380, "nap-thung-hang": 620}
def doc(f):
    b = open(os.path.join(vao, f), "rb").read(); n, = struct.unpack_from("<I", b, 80); return [v for i in range(n) for v in struct.unpack_from("<9f", b, 96 + i * 50)]
S = {f["file"]: doc(f["file"]) for p in D["parts"] for f in p["files"]}; buoc = max(abs(v) for s in S.values() for v in s) / 32000; P = []
with open(os.path.join(ra, "xe.bin"), "wb") as o:
    for p in D["parts"]:
        manh = []
        for f in p["files"]: s = S[f["file"]]; o.write(struct.pack(f"<{len(s)}h", *(round(v / buoc) for v in s))); manh.append(dict(so=len(s), mau=f["color"]))
        P.append(dict(ma=p["id"], ten=p["name"], viec=p["does"], mau=p["color"], nhom=p["module"], tach_z=TACH[p["id"]], dong=p.get("motion"), manh=manh))
json.dump(dict(buoc=buoc, phan=P), open(os.path.join(ra, "xe.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); print(len(P), "phần", os.path.getsize(os.path.join(ra, "xe.bin")) // 1024, "KB")
