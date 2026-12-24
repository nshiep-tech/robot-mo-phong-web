"""Thử xe tự nhận tên theo seri Pi (pi/nhan_xe.py). Chạy: python3 kiem_thu/thu_nhan_xe.py – NGUYỄN SỸ HIỆP, ICTU"""
import json, math, os, subprocess, sys, tempfile
PI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pi"); sys.path.insert(0, PI)
import nhan_xe as N
tm = tempfile.mkdtemp(); hong = 0
def kiem(ten, dk):
    global hong; hong += not dk; print(("  ĐẠT  " if dk else "  HỎNG ") + ten)
def ghi(ten, s): p = os.path.join(tm, ten); open(p, "w", encoding="utf-8").write(s); return p
def bang(sua=lambda ds: None):
    b = json.load(open(N.TEP, encoding="utf-8")); ds = b["xe"]
    for x, s in zip(ds, ("aaaa0001", "aaaa0002", "aaaa0003", "aaaa0004")): x["seri"] = s
    sua(ds); return ghi("b.json", json.dumps(b))
def cfg(): return dict(MA_XE=1, VI_TRI_DAU=(0.0, 0.0, 0.0), GOC_LIDAR_0=0.0, DAO_DONG_CO=(0, 0, 1, 1))

kiem("đọc seri kiểu Pi (có ký tự 0 ở cuối)", N.doc_seri(ghi("s", "10000000ABCD1234\0")) == "abcd1234")
kiem("không có device-tree thì đọc /proc/cpuinfo", N.doc_seri("/khong/co", ghi("c", "Model\t: x\nSerial\t\t: 10000000abcd1234\n")) == "abcd1234")
kiem("máy tính không có seri → None", N.doc_seri("/khong/co", ghi("c2", "model name : x\n")) is None)
t = bang(); kq = []
for i in range(1, 5): c = cfg(); ok, _ = N.nhan(c, f"aaaa000{i}", t); kq.append((ok, c["MA_XE"], c["VI_TRI_DAU"]))
kiem("cùng mã nguồn, 4 seri → R1..R4, 4 chỗ đỗ khác nhau", [k[:2] for k in kq] == [(True, i) for i in range(1, 5)] and len({k[2] for k in kq}) == 4)
c = cfg(); N.nhan(c, "aaaa0002", bang(lambda ds: ds[1].update(huong=90, seri="10000000AAAA0002", rieng={"GOC_LIDAR_0": 2.5, "DAO_DONG_CO": [1, 0, 1, 0]})))
kiem("số đo riêng, hướng đổi ra rad, seri ghi đủ 16 ký tự hoa", c["MA_XE"] == 2 and c["GOC_LIDAR_0"] == 2.5 and c["DAO_DONG_CO"] == (1, 0, 1, 0) and abs(c["VI_TRI_DAU"][2] - math.pi / 2) < 1e-9)
c = cfg(); ok, s = N.nhan(c, "ffff9999", t); kiem("seri lạ → không nhận, cấu hình giữ nguyên", not ok and c == cfg() and "ffff9999" in s)
for ten, f in (("trùng seri", lambda d: d[1].update(seri="aaaa0001")), ("trùng mã", lambda d: d[1].update(ma=1)), ("chỗ đỗ sát nhau", lambda d: d[1].update(y=d[0]["y"])), ("tên số đo gõ sai", lambda d: d[0].update(rieng={"GOC_LIDA": 1}))):
    c = cfg(); ok, s = N.nhan(c, "aaaa0001", bang(f)); kiem(f"bảng sai ({ten}) → báo lỗi: {s}", not ok and c == cfg())
m = "import sys,time; time.sleep=lambda s:0; sys.path.insert(0,%r); import cau_hinh as C; C.CHE_DO='bay'; C.DA_NHAN_XE=False; import xe; sys.argv=['xe.py']; xe.main()" % PI
r = subprocess.run([sys.executable, "-c", m], capture_output=True, text=True, timeout=30); kiem("chế độ bầy, xe chưa có trong bảng → dừng, không giả làm R1", r.returncode == 1 and "✖" in r.stderr)
m = "import sys; sys.path.insert(0,%r); import cau_hinh as C; C.dat_xe(3); import xe, giao_thuc as G; print(C.MA_XE, C.VI_TRI_DAU)" % PI
r = subprocess.run([sys.executable, "-c", m], capture_output=True, text=True, timeout=30); kiem("--ma 3 lấy đúng mã và chỗ đỗ của R3", r.stdout.startswith("3 (0.0, -0.15"))
print("ĐẠT" if not hong else f"HỎNG {hong}"); sys.exit(bool(hong))
