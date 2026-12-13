"""Thử pi/xe.py ở CHẾ ĐỘ BẦY (CHE_DO="bay"): 2 xe giả lập, gói UDP broadcast thật trên máy (127.255.255.255:47100).
Lệnh vào R1 (như điện thoại nối R1) → tin lan sang R2 → R2 khám phá. Chạy: python3 kiem_thu/thu_bay_xe.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pi"))
from gia_lap import TheGioi
tg = TheGioi(); dh = tg.dong_ho_ao()
import cau_hinh as C
C.CHE_DO = "bay"; C.BROADCAST_BAY = "127.255.255.255"
from xe import Xe
nk = []
def tao(ma, vt):
    e, l = tg.them_xe(ma, vt); return e, l, Xe(e, l, ma=ma, vi_tri=vt, ip_tram="127.0.0.1", cong_tram=47999, ghi=lambda s, ma=ma: nk.append(f"R{ma}: {s}"))
A, B = tao(1, (-3.0, -2.4, 0.0)), tao(2, (2.5, 1.5, 0.0))
def chay(giay):
    for n in range(int(giay * 20)):
        for k in range(5): tg.buoc(0.01); dh.t += 0.01
        if n % 2 == 0: tg.lidar()
        for e, l, x in (A, B): x.buoc()
chay(2)
nghe = 1 in A[2].bay.nghe and 0 in B[2].bay.nghe
A[2].bay.lenh_nguoi("R2 khám phá", den=[1]); chay(3)
ok2 = B[2].nv["loai"] == "kham_pha"
pt0 = B[2].bd.phan_tram(); chay(12); pt1 = B[2].bd.phan_tram(); ptA = A[2].bd.phan_tram()
tron_ok = pt1 > pt0 and pt1 >= 0.5 * ptA
print(("ĐẠT" if nghe else "HỎNG"), "– 2 xe nghe nhịp sống của nhau qua UDP broadcast")
print(("ĐẠT" if tron_ok else "HỎNG"), f"– bản đồ lan qua bầy: R2 biết {pt0:.1f}% → {pt1:.1f}% (R1 biết {ptA:.1f}%)")
print(("ĐẠT" if ok2 else "HỎNG"), "– lệnh vào R1, R2 nhận qua bầy và bắt đầu khám phá (nv =", B[2].nv["loai"], ")")
print("\n".join(x for x in nk if "NHẬN" in x or "nghe báo" in x)[:600])
sys.exit(0 if nghe and ok2 and tron_ok else 1)
