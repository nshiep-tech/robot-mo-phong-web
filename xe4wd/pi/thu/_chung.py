"""Phần dùng chung cho các công cụ thử trên xe thật. NGUYỄN SỸ HIỆP, ICTU."""
import os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import cau_hinh as C


def noi_esp():
    from esp32 import Esp32
    e = Esp32(C.CONG_ESP32, C.BAUD_ESP32, C.MA_XE); t = time.time()
    while e.tt is None and time.time() - t < 3: time.sleep(0.05)
    if e.tt is None: sys.exit("✖ Không nhận được trạng thái từ ESP32 – kiểm tra dây TX/RX chéo nhau, GND chung, baud, đã nạp firmware chưa.")
    return e


def chay(e, v, w, giay, hz=20):
    """Gửi lệnh đều 20 Hz (watchdog ESP32 cần) trong `giay` giây; trả danh sách trạng thái."""
    ls = []; n = int(giay * hz)
    for _ in range(n): e.lenh(v, w, True); time.sleep(1 / hz); ls.append(dict(e.tt))
    return ls


def dung(e, giay=0.5): chay(e, 0, 0, giay)
def hoi(s): return input(s + " ").strip().lower() in ("c", "co", "có", "y", "yes", "")
