"""KÊNH Pi ↔ ESP32 (mục 13) – NGUYỄN SỸ HIỆP, ICTU. Luồng nền đọc TRANG_THAI 50 Hz; gửi LENH_BANH 20 Hz (cũng là nhịp sống cho watchdog)."""
import threading, time
import giao_thuc as G


class Esp32:
    def __init__(self, cong, baud, ma_xe, khi_nut=None, khi_espnow=None):
        import serial
        self.s = serial.Serial(cong, baud, timeout=0.02); self.ma = ma_xe; self.stt = 0; self.tt = None; self.tTT = 0
        self.khi_nut = khi_nut; self.khi_espnow = khi_espnow; self.tach = G.Tach(); self.khoa = threading.Lock(); self.tra_loi = {}
        threading.Thread(target=self._doc, daemon=True).start()

    def _gui(self, loai, du):
        with self.khoa: self.s.write(G.dong(self.ma, loai, self.stt, du)); self.stt = (self.stt + 1) & 0xFF

    def _doc(self):
        while True:
            b = self.s.read(256)
            for loai, xe, stt, du in self.tach.day(b) if b else []:
                if loai == G.TRANG_THAI and len(du) == G.F_TT.size: self.tt = G.doc_trang_thai(du); self.tTT = time.time()
                elif loai == G.NUT and self.khi_nut: self.khi_nut(du[0])
                elif loai == G.ESPNOW and self.khi_espnow: self.khi_espnow(bytes(du))
                elif loai == G.TRA_LOI: k, v = G.F_CH.unpack(du); self.tra_loi[k] = v

    def lenh(self, v, w, chay=True): self._gui(G.LENH_BANH, G.lenh_banh(v, w, chay))
    def hien(self, ma, huong, pin, song, d1, d2): self._gui(G.HIEN_THI, G.hien_thi(ma, huong, pin, song, d1, d2))
    def cau_hinh(self, khoa, gia_tri): self._gui(G.CAU_HINH, G.F_CH.pack(khoa, float(gia_tri)))
    def espnow(self, du): self._gui(G.ESPNOW, bytes(du)[:200])
    def mat_ket_noi(self, s=0.3): return time.time() - self.tTT > s

    def dong_bo(self, C, ghi=print):
        """Gửi mọi thông số trong pi/cau_hinh.py xuống ESP32, đọc lại giá trị ESP32 THỰC dùng, chỉ ghi NVS khi có thay đổi."""
        return dong_bo(self, C, ghi)


def dong_bo(esp, C, ghi=print, cho=1.0):
    """1) đọc mọi thông số ESP32 đang dùng  2) gửi những cái KHÁC pi/cau_hinh.py  3) đọc lại xác nhận  4) lưu NVS."""
    gan = lambda a, b: abs(a - b) <= 1e-4 * max(1, abs(b))          # NaN (ESP32 chưa có) → False → tính là khác
    bang = G.bang_cau_hinh(C); esp.tra_loi.clear()
    for k in bang: esp.cau_hinh(G.K_DOC, k); time.sleep(0.01)
    t = time.time()
    while len(esp.tra_loi) < len(bang) and time.time() - t < cho: time.sleep(0.02)
    if len(esp.tra_loi) < len(bang): ghi(f"⚠ ESP32 chỉ trả lời {len(esp.tra_loi)}/{len(bang)} thông số – firmware cũ? Hãy nạp bản mới."); return False
    khac = [k for k, v in bang.items() if not gan(esp.tra_loi[k], v)]
    if not khac: ghi("✓ ESP32 đã khớp cấu hình (không phải ghi lại)"); return True
    esp.tra_loi.clear()                                              # xoá TRƯỚC khi gửi để không lẫn trả lời cũ
    for k in khac: esp.cau_hinh(k, bang[k]); time.sleep(0.01)
    t = time.time()
    while any(k not in esp.tra_loi for k in khac) and time.time() - t < cho: time.sleep(0.02)
    sai = [k for k in khac if not gan(esp.tra_loi.get(k, float("nan")), bang[k])]
    if sai: ghi(f"✖ ESP32 không nhận thông số {sai} – kiểm tra giá trị hợp lệ"); return False
    esp.cau_hinh(G.K_LUU, 1); time.sleep(0.1); ghi(f"✓ Đã gửi {len(khac)} thông số xuống ESP32 và lưu vào bộ nhớ trong"); return True
