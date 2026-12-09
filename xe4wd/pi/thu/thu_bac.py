#!/usr/bin/env python3
"""MỤC 26–27 – CHẠY THỬ THEO BẬC trên xe thật, có báo ĐẠT/KHÔNG ĐẠT. NGUYỄN SỸ HIỆP, ICTU.
Bậc 1 an toàn (watchdog, phanh ToF, nút B) → Bậc 2 đi thẳng/xoay → Bậc 3 tới điểm bằng bộ não đầy đủ (xe.py).
Không chuyển bậc khi bậc trước chưa ĐẠT."""
import math, subprocess
from _chung import *
import giao_thuc as G
e = noi_esp(); kq = []
def ghi(ten, ok, ct=""): kq.append(ok); print(f"  {'✔ ĐẠT' if ok else '✖ KHÔNG ĐẠT'} – {ten} {ct}")
print("BẬC 1 – AN TOÀN (đặt xe xuống sàn, trước mặt trống 1 m)")
chay(e, 0.15, 0, 1.0); time.sleep(0.4); w = max(abs(x) for x in e.tt["toc_banh"])
ghi("Watchdog: Pi ngừng gửi lệnh 0,4 s → bánh dừng", w < 0.5 and e.tt["loi"] & G.L_WATCHDOG, f"(tốc độ bánh còn {w:.1f} rad/s)")
input("  Đặt tay/hộp trước mũi xe cách ~8 cm rồi Enter…"); ls = chay(e, 0.2, 0, 1.0); w = max(abs(x) for x in ls[-1]["toc_banh"])
ghi("Phanh ToF: có vật < 10 cm → không cho tiến", w < 0.5 and ls[-1]["loi"] & G.L_TOF_PHANH, f"(ToF {ls[-1]['tof'][:2]})")
ls = chay(e, -0.1, 0, 0.8); ghi("Có vật phía trước vẫn LÙI được (để thoát kẹt)", max(abs(x) for x in ls[-1]["toc_banh"]) > 1); dung(e)
print("  Giữ nút B 2 giây để BẬT dừng khẩn…"); t = time.time(); ok = False
while time.time() - t < 8 and not ok: e.lenh(0, 0, True); time.sleep(0.05); ok = bool(e.tt["loi"] & G.L_DUNG_KHAN)
ghi("Nút B giữ 2 s → dừng khẩn", ok); print("  Giữ B 2 s lần nữa để TẮT dừng khẩn."); time.sleep(4)
if not all(kq): sys.exit("Dừng lại: bậc 1 chưa đạt – sửa trước khi cho xe tự chạy.")
print("BẬC 2 – ĐI THẲNG & XOAY (trước mặt trống 1,5 m)")
x0 = sum(e.tt["xung"]) / 4; y0 = e.tt["yaw"]; chay(e, 0.3, 0, 2.0); dung(e, 0.6)
dm = (sum(e.tt["xung"]) / 4 - x0) / C.XUNG_MOI_VONG * 2 * math.pi * C.BAN_KINH_BANH; lech = (e.tt["yaw"] - y0 + 540) % 360 - 180
ghi("Đi thẳng 0,6 m", 0.5 < dm < 0.7 and abs(lech) < 8, f"(encoder {dm:.2f} m, lệch hướng {lech:+.0f}°)")
y0 = e.tt["yaw"]; chay(e, 0, 1.5, math.pi / 1.5); dung(e, 0.6); q = (e.tt["yaw"] - y0 + 540) % 360 - 180
ghi("Xoay trái ~180°", abs(abs(q) - 180) < 40, f"(IMU {q:+.0f}°)")
if not all(kq): sys.exit("Dừng lại: bậc 2 chưa đạt – chỉnh PID / XUNG_MOI_VONG.")
print("BẬC 3 – BỘ NÃO ĐẦY ĐỦ: chạy  python3 ../xe.py  rồi từ điện thoại ra lệnh tới một điểm cách 2 m, sau đó qua cửa, sau đó khám phá 1 phòng.")
print("   Đạt khi: tới nơi lệch < 20 cm · không va chạm · bản đồ trên điện thoại khớp phòng thật.")
