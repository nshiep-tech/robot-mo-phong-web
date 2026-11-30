"""BƯỚC 2 – In siêu âm, con quay, xung encoder, pin mỗi 0,2 s (Ctrl+C để thoát). Để xe ĐỨNG YÊN 2 s đầu (đo độ lệch con quay)."""
import sys, time; sys.path.insert(0, ".."); sys.path.insert(0, ".")
from phan_cung import PhanCungThat
hw = PhanCungThat()
try:
    while True:
        gz = hw.gyro_z(); v, pt = hw.pin()
        print(f"siêu âm {hw.sieu_am() or 0:5.2f} m | quay {0 if gz is None else gz:+6.2f} rad/s | xung {hw.xung()} | pin {'—' if v is None else f'{v:.2f} V {pt:.0f} %'}"); time.sleep(.2)
except KeyboardInterrupt: pass
finally: hw.tat()
