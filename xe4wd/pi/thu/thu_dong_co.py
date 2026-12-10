#!/usr/bin/env python3
"""MỤC 23 – Thử chiều quay 4 động cơ + encoder. KÊ XE LÊN cho bánh quay tự do! NGUYỄN SỸ HIỆP, ICTU.
Tiến 0,1 m/s 2 s rồi xoay trái 1 rad/s 2 s; xem bánh nào đếm ngược / không đếm."""
from _chung import *
TEN = ["trước-trái", "sau-trái", "trước-phải", "sau-phải"]
e = noi_esp(); print(f"Pin {e.tt['pin_mv']/1000:.2f} V · lỗi {e.tt['loi']:#04x}")
input("⚠ Đã KÊ XE cho 4 bánh không chạm đất? Enter để chạy…")
x0 = list(e.tt["xung"]); chay(e, 0.1, 0, 2); x1 = list(e.tt["xung"]); dung(e)
x2 = list(e.tt["xung"]); chay(e, 0, 1.0, 2); x3 = list(e.tt["xung"]); dung(e)
ok = True
for i in range(4):
    tien = x1[i] - x0[i]; xoay = x3[i] - x2[i]; muon_xoay = -1 if i < 2 else 1
    tt = "ĐẠT" if tien > 50 and xoay * muon_xoay > 50 else "KHÔNG ĐẠT"
    if tien == 0: tt += " – encoder không đếm (dây A/B? nguồn 3,3 V?)"
    elif tien < 0: tt += " – đếm ngược khi tiến: đảo DAO_ENCODER (nếu bánh quay đúng) hoặc DAO_DONG_CO (nếu bánh quay sai)"
    ok &= tt == "ĐẠT"; print(f"  {TEN[i]:11s}: tiến {tien:+6d} xung · xoay trái {xoay:+6d} xung → {tt}")
print("✔ Cả 4 bánh đúng chiều." if ok else "✖ Sửa DAO_DONG_CO / DAO_ENCODER trong pi/cau_hinh.py rồi chạy: python3 dong_bo.py (không cần nạp lại firmware).")
