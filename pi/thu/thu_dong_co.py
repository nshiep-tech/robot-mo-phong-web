"""BƯỚC 1 – Kê xe cho xích quay tự do rồi chạy. Mỗi bên quay tới 1,5 s, lùi 1,5 s. Bên nào quay ngược: đổi DAO_DONG_CO_* trong cau_hinh.py"""
import sys, time; sys.path.insert(0, ".."); sys.path.insert(0, ".")
from phan_cung import PhanCungThat
hw = PhanCungThat()
try:
    for ten, a, b in (("TRÁI tới", .4, 0), ("TRÁI lùi", -.4, 0), ("PHẢI tới", 0, .4), ("PHẢI lùi", 0, -.4)):
        x0 = hw.xung(); print(ten, "…"); hw.chay(a, b); time.sleep(1.5); hw.chay(0, 0); time.sleep(.5)
        x1 = hw.xung(); print(f"   xung trái {x1[0]-x0[0]:+d}, phải {x1[1]-x0[1]:+d}  (bên chạy phải ra số + khi tới, − khi lùi)")
finally: hw.tat()
