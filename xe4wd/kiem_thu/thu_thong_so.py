"""Kiểm tra thông số bầy ĐỒNG BỘ giữa xe thật, mô phỏng web và ARGoS (tránh lệch luật khi lắp mạch thật).
Chạy: python3 kiem_thu/thu_thong_so.py"""
import json, os, re, sys
G = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
A = json.load(open(os.path.join(G, "xe4wd", "bay_thong_so.json"), encoding="utf-8"))
B = json.load(open(os.path.join(G, "web", "bay_thong_so.json"), encoding="utf-8"))
sys.path.insert(0, os.path.join(G, "xe4wd", "pi")); import bay
loi = []
if A != B: loi.append("web/bay_thong_so.json KHÁC xe4wd/bay_thong_so.json → chép lại: cp xe4wd/bay_thong_so.json web/")
for k, v in [("nhip_s", bay.NHIP), ("mat_s", bay.MAT), ("mat_viec_s", bay.MAT_VIEC), ("cua_so_dau_gia_s", bay.CUA_SO), ("ttl", bay.TTL)]:
    if A[k] != v: loi.append(f"bay.py dùng {k}={v} ≠ {A[k]}")
cs = open(os.path.join(G, "argos", "chay.py"), encoding="utf-8").read()
for k in ["lac_to_s", "tin_moi_o", "van_toc", "chu_ky_tron_s"]:
    if f"TS['{k}']" not in cs: loi.append(f"argos/chay.py không đọc {k} từ tệp chung")
js = open(os.path.join(G, "web", "honhat-ngang-hang.js"), encoding="utf-8").read()
if 'fetch("bay_thong_so.json"' not in js: loi.append("web/honhat-ngang-hang.js không nạp tệp thông số chung")
# cây hành vi: thứ tự nhánh ở web phải giữ đúng thứ tự trong xe4wd/cay_hanh_vi.json
J = [n["ma"] for n in json.load(open(os.path.join(G, "xe4wd", "cay_hanh_vi.json"), encoding="utf-8"))["nhanh"]]
W = re.findall(r'ma: "(\w+)"', open(os.path.join(G, "web", "honhat-cay.js"), encoding="utf-8").read())
vt = [J.index(m) for m in W if m in J]
if any(m not in J for m in W) or vt != sorted(vt): loi.append(f"thứ tự cây hành vi web {W} lệch với xe4wd/cay_hanh_vi.json")
print("\n".join(loi) if loi else "ĐẠT – thông số bầy đồng bộ ở xe thật, web, ARGoS"); sys.exit(1 if loi else 0)
