"""GIAO THỨC Pi ↔ ESP32 – bản Python của esp32/include/giao_thuc.h (phải giống hệt). NGUYỄN SỸ HIỆP, ICTU."""
import struct

DAU = b"\xAA\x55"
LENH_BANH, TRANG_THAI, HIEN_THI, CAU_HINH, NUT, ESPNOW, TRA_LOI = 1, 2, 3, 4, 5, 7, 8
L_WATCHDOG, L_TOF_PHANH, L_HUT_CHAN, L_KET_BANH, L_PIN_YEU, L_IMU, L_TOF, L_DUNG_KHAN = 1, 2, 4, 8, 16, 32, 64, 128
K_PID_P, K_PID_I, K_PID_FF, K_VMAX, K_TOF_PHANH_MM, K_TOF_SAN_MM, K_WATCHDOG_MS = 1, 2, 3, 4, 5, 6, 7
K_DAO_DONG_CO, K_XUNG_MOI_VONG, K_BAN_KINH, K_VET_BANH, K_DAO_ENCODER, K_MA_XE, K_PIN_YEU_MV, K_PIN_CAT_MV, K_LUU, K_DOC = 8, 9, 10, 11, 12, 13, 14, 15, 30, 31
MA = dict(xong=0, di=1, mua=2, cho=3, tram=4, nhan=5, vesac=6, sac=7, hetpin=8, loi=9, baodong=10, ket=11)

F_LENH = struct.Struct("<ffB")
F_TT = struct.Struct("<I4i4hhhhh4HHhBB")
F_HT = struct.Struct("<BBBB20s26s")
F_CH = struct.Struct("<Bf")


def crc16(b):
    c = 0xFFFF
    for x in b:
        c ^= x << 8
        for _ in range(8):
            c = ((c << 1) ^ 0x1021) & 0xFFFF if c & 0x8000 else (c << 1) & 0xFFFF
    return c


def dong(ma_xe, loai, stt, du=b""):
    th = bytes([len(du), ma_xe & 0xFF, loai, stt & 0xFF]) + du
    c = crc16(th)
    return DAU + th + bytes([c & 0xFF, c >> 8])


class Tach:
    """Tách khung từ luồng byte. day(bytes) → danh sách (loai, ma_xe, stt, du)."""
    def __init__(self):
        self.b = bytearray(); self.loi_crc = 0

    def day(self, data):
        self.b += data; ra = []
        while True:
            i = self.b.find(DAU)
            if i < 0: self.b = self.b[-1:]; return ra
            if i: del self.b[:i]
            if len(self.b) < 3: return ra
            n = self.b[2]
            if n > 220: del self.b[:2]; continue
            if len(self.b) < n + 8: return ra
            k = bytes(self.b[:n + 8]); del self.b[:n + 8]
            c = crc16(k[2:6 + n])
            if k[6 + n] != (c & 0xFF) or k[7 + n] != (c >> 8): self.loi_crc += 1; continue
            ra.append((k[4], k[3], k[5], k[6:6 + n]))


def lenh_banh(v, w, chay=True): return F_LENH.pack(float(v), float(w), 1 if chay else 0)


def hien_thi(ma, huong, pin, song, dong1, dong2):
    e = lambda s, n: s.encode("utf-8")[:n - 1].decode("utf-8", "ignore").encode("utf-8").ljust(n, b"\0")   # không cắt giữa chữ có dấu
    return F_HT.pack(MA.get(ma, ma) if isinstance(ma, str) else ma, huong % 12, int(max(0, min(100, pin))), song, e(dong1, 20), e(dong2, 26))


def doc_trang_thai(du):
    v = F_TT.unpack(du)
    return dict(t_ms=v[0], xung=list(v[1:5]), toc_banh=[x / 1000 for x in v[5:9]], gz=v[9] / 1000, yaw=v[10] / 100, ax=v[11] / 1000, ay=v[12] / 1000,
                tof=[x / 1000 if x else None for x in v[13:17]], pin_mv=v[17], dong_ma=v[18], loi=v[19], banh_ket=v[20])


def bang_cau_hinh(C):
    """Bảng khoá → giá trị lấy từ pi/cau_hinh.py để gửi xuống ESP32."""
    bit = lambda t: sum((1 if v else 0) << i for i, v in enumerate(t))
    return {K_PID_P: C.PID_P, K_PID_I: C.PID_I, K_PID_FF: C.PID_FF, K_VMAX: C.VMAX, K_TOF_PHANH_MM: C.TOF_PHANH_MM, K_TOF_SAN_MM: C.TOF_SAN_MM,
            K_WATCHDOG_MS: C.WATCHDOG_MS, K_DAO_DONG_CO: bit(C.DAO_DONG_CO), K_DAO_ENCODER: bit(C.DAO_ENCODER), K_XUNG_MOI_VONG: C.XUNG_MOI_VONG,
            K_BAN_KINH: C.BAN_KINH_BANH, K_VET_BANH: C.VET_BANH, K_MA_XE: C.MA_XE, K_PIN_YEU_MV: C.PIN_YEU_MV, K_PIN_CAT_MV: C.PIN_CAT_MV}
