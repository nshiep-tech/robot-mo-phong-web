#!/usr/bin/env python3
"""MỤC 23 – Chỉnh PID tốc độ bánh (KÊ XE LÊN). Đổi tham số TRỰC TIẾP qua giao thức, không cần nạp lại. NGUYỄN SỸ HIỆP, ICTU.
Dùng:  python3 chinh_pid.py               → đo đáp ứng bậc 0,3 m/s với tham số hiện tại
       python3 chinh_pid.py 0.06 0.8 0.024 → thử P I FF mới (ưng thì ghi PID_P/PID_I/PID_FF vào pi/cau_hinh.py – lần khởi động sau Pi tự đồng bộ & lưu xuống ESP32)"""
import math, sys
from _chung import *
import giao_thuc as G
e = noi_esp()
if len(sys.argv) == 4:
    for k, v in zip((G.K_PID_P, G.K_PID_I, G.K_PID_FF), map(float, sys.argv[1:])): e.cau_hinh(k, v); time.sleep(0.05)
    print("Đã đặt P, I, FF =", sys.argv[1:])
muon = 0.3 / C.BAN_KINH_BANH; ls = chay(e, 0.3, 0, 2.0, 50); dung(e)
for i, ten in enumerate(["TT", "ST", "TP", "SP"]):
    w = [abs(s["toc_banh"][i]) for s in ls]; on = sum(w[-25:]) / 25; dinh = max(w)
    len_ = next((k / 50 for k, v in enumerate(w) if v >= 0.9 * muon), None)
    print(f"  {ten}: ổn định {on:5.1f}/{muon:.1f} rad/s ({100*on/muon:3.0f} %) · vọt lố {max(0, 100*(dinh-muon)/muon):3.0f} % · lên 90 % sau {len_ if len_ is not None else '—'} s")
print("Đạt khi: ổn định 95–105 %, vọt lố < 15 %, lên 90 % < 0,3 s. Chậm → tăng FF/P; dao động → giảm P; lệch dài hạn → tăng I.")
