#!/usr/bin/env python3
"""MỤC 25 – Kiểm tra LD06: góc 0°, khoảng cách, 12 cung như lúc huấn luyện. NGUYỄN SỸ HIỆP, ICTU.
Đặt một hộp NHỎ thẳng trước mũi xe, cách 50 cm, xung quanh 1 m không có gì khác."""
import numpy as np
from _chung import *
from ld06 import LD06
L = LD06(C.CONG_LIDAR, C.BAUD_LIDAR, 0.0, C.RMAX); time.sleep(1.5)
if L.mat_tin_hieu(): sys.exit("✖ Không có dữ liệu lidar – kiểm tra cổng /dev/ttyUSB0, nguồn 5 V, lidar có quay không.")
print(f"Tốc độ quay {L.tach.toc_do/360:.1f} vòng/s · lỗi CRC {L.tach.loi_crc}")
a, d = L.quet.diem(buoc=1); k = d < 1.0
if k.sum() < 3: sys.exit("✖ Không thấy vật nào trong 1 m.")
g = np.degrees(a[k]); r = d[k]; i = int(np.argmin(r)); goc0 = float(g[i])
print(f"Vật gần nhất: {r[i]*100:.0f} cm ở góc {goc0:.1f}° (chưa hiệu chỉnh).")
print(f"→ GOC_LIDAR_0 = {(-goc0) % 360:.1f}  (ghi vào pi/cau_hinh.py). Khoảng cách: thước 50 cm − 3,5 cm lệch tâm → lidar nên đọc ≈ {0.50:.2f} m tính từ lidar.")
L.tach.goc0 = (-goc0) % 360; time.sleep(0.5); print("12 cung sau hiệu chỉnh (m, 0 = trước, tăng sang trái):", np.round(L.quet.quat12(), 2).tolist())
