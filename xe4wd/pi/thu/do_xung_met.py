#!/usr/bin/env python3
"""MỤC 24 – Đo số xung/vòng thật, tốc độ tối đa, độ trượt khi xoay. ĐẶT XE XUỐNG SÀN, trước mặt trống 1,5 m. NGUYỄN SỸ HIỆP, ICTU."""
import math
from _chung import *
e = noi_esp()
input("Đánh dấu vị trí bánh trước, Enter để xe chạy thẳng đúng 1 m theo encoder…")
x0 = sum(e.tt["xung"]) / 4; muc = 1.0 / (2 * math.pi * C.BAN_KINH_BANH) * C.XUNG_MOI_VONG
while sum(e.tt["xung"]) / 4 - x0 < muc: e.lenh(0.15, 0, True); time.sleep(0.05)
dung(e); thuc = float(input("Thước đo được bao nhiêu mét? ").replace(",", "."))
moi = C.XUNG_MOI_VONG / thuc; print(f"→ XUNG_MOI_VONG = {moi:.0f} (đang {C.XUNG_MOI_VONG:.0f}) – ghi vào pi/cau_hinh.py VÀ esp32/include/cau_hinh.h")
input("Quay đầu xe lại, Enter để đo tốc độ tối đa (chạy 1,5 s)…")
ls = chay(e, 0.55, 0, 1.5); dung(e); v = sum(sum(abs(x) for x in s["toc_banh"]) / 4 for s in ls[-10:]) / 10 * C.BAN_KINH_BANH
print(f"→ tốc độ đạt {v:.2f} m/s (bộ lái cần 0,55). {'ĐẠT' if v > 0.5 else 'THẤP – động cơ yếu/ pin yếu; giảm VMAX còn ' + format(v*0.9, '.2f')}")
input("Enter để xoay tại chỗ 1 vòng theo encoder (đo trượt bằng IMU)…")
y0 = e.tt["yaw"]; ls = chay(e, 0, 1.5, 2 * math.pi / 1.5); dung(e, 1); y1 = e.tt["yaw"]
quay = (y1 - y0 + 540) % 360 - 180; print(f"→ IMU thấy lệch {quay:+.0f}° sau 1 vòng lệnh (0° = không trượt). Trượt ~{abs(quay)/3.6:.0f} %. Định vị dùng IMU nên trượt không làm sai hướng.")
