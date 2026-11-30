"""BƯỚC 3 – Đo thông số xe thật rồi ghi vào cau_hinh.py
  python3 hieu_chinh.py --met     : xe chạy thẳng ~1 m. Đo quãng đường thật bằng thước → ra XUNG_MOI_MET và VMAX
  python3 hieu_chinh.py --quay    : xe quay tại chỗ 1 vòng theo con quay → ra B_HIEU_DUNG"""
import sys, time, math; sys.path.insert(0, ".."); sys.path.insert(0, ".")
import cau_hinh as C
from phan_cung import PhanCungThat
hw = PhanCungThat()
try:
    if "--met" in sys.argv:
        x0 = hw.xung(); t0 = time.time(); hw.chay(1.0, 1.0); time.sleep(1.0 / 0.22 * 1.0 * 0.9); hw.chay(0, 0); t = time.time() - t0; time.sleep(.5); x1 = hw.xung()
        d = float(input("Xe đi được bao nhiêu mét (đo thước)? ").replace(",", "."))
        print(f"XUNG_MOI_MET_TRAI = {(x1[0]-x0[0])/d:.0f}\nXUNG_MOI_MET_PHAI = {(x1[1]-x0[1])/d:.0f}\nVMAX = {d/t/C.PWM_TOI_DA:.3f}   (đo ở PWM {C.PWM_TOI_DA:.0%}, quy về 100 %)")
    elif "--quay" in sys.argv:
        x0 = hw.xung(); goc = 0.0; t = time.time(); hw.chay(-.5, .5)
        while goc < 2 * math.pi:
            time.sleep(.01); now = time.time(); goc += abs(hw.gyro_z() or 0) * (now - t); t = now
        hw.chay(0, 0); x1 = hw.xung()
        dl = (x1[0]-x0[0]) / C.XUNG_MOI_MET_TRAI; dr = (x1[1]-x0[1]) / C.XUNG_MOI_MET_PHAI
        print(f"B_HIEU_DUNG = {(abs(dl)+abs(dr)) / (2*math.pi):.3f}   (quãng đường 2 xích / 2π – đã tính cả trượt xích)")
    else: print(__doc__)
finally: hw.tat()
