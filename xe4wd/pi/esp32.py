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
