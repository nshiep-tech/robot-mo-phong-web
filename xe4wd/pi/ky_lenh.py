"""KÝ GÓI TIN TRẠM ↔ XE (chống lệnh giả và phát lại) – NGUYỄN SỸ HIỆP, ICTU.
Vì sao cần: lệnh từ trạm tới xe đi bằng UDP trên Wi-Fi TRAM-BAYROBOT, không mã hoá. Ai vào được Wi-Fi đều có thể
gửi {"t":"lenh","loai":"ve_tram"} tới cổng của xe. Có chữ ký thì xe chỉ làm theo gói do trạm thật gửi.

Cách làm:
• Khoá chung của bầy (32 byte trở lên) đọc theo thứ tự: biến môi trường ROBOTLINK_KHOA → tệp ~/.robotlink_khoa → khoá mặc định
  (khoá mặc định CÓ TRONG MÃ NGUỒN nên chỉ dùng để thử; chạy thật phải tạo khoá riêng: python3 ky_lenh.py --tao-khoa).
• Chữ ký = HMAC-SHA256(khoá, JSON chuẩn hoá của gói, bỏ trường "ky") – lấy 16 byte đầu (32 ký tự hex).
• Chống phát lại: lệnh có số thứ tự "so" tăng dần theo mili giây của trạm (trạm khởi động lại vẫn tăng).
  Xe nhớ số lớn nhất đã làm: gói có so nhỏ hơn → từ chối; bằng → chỉ gửi lại xác nhận (trạm gửi lại khi mất gói), không làm lại.
• Gói không có số thứ tự (nhịp, vị trí bầy, bản đồ chung) chỉ cần chữ ký đúng."""
import hashlib, hmac, json, os, sys

KHOA_MAC_DINH = b"ictu-robotlink-khoa-thu-0000000000000000"     # chỉ để chạy thử – ĐỔI khi chạy thật


def doc_khoa():
    k = os.environ.get("ROBOTLINK_KHOA")
    if k: return k.encode()
    p = os.path.expanduser("~/.robotlink_khoa")
    try:
        with open(p, "rb") as f:
            k = f.read().strip()
            if len(k) >= 32: return k
    except OSError: pass
    return KHOA_MAC_DINH


def _chuan(m): return json.dumps({k: v for k, v in m.items() if k != "ky"}, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def ky(m, khoa):
    """Trả gói đã gắn chữ ký (không sửa gói gốc)."""
    m = dict(m); m["ky"] = hmac.new(khoa, _chuan(m), hashlib.sha256).hexdigest()[:32]; return m


def dung_chu_ky(m, khoa):
    s = m.get("ky")
    return isinstance(s, str) and hmac.compare_digest(s, hmac.new(khoa, _chuan(m), hashlib.sha256).hexdigest()[:32])


class KiemLenh:
    """Bên xe: quyết định làm / chỉ xác nhận lại / từ chối một gói."""
    def __init__(self, khoa, bat_buoc=True):
        self.khoa = khoa; self.bat_buoc = bat_buoc; self.so_cuoi = 0; self.tu_choi = 0

    def xet(self, m):
        """→ ("lam", ly) | ("ack", ly) | ("bo", ly)"""
        if "ky" not in m:
            if self.bat_buoc: self.tu_choi += 1; return "bo", "không có chữ ký"
        elif not dung_chu_ky(m, self.khoa): self.tu_choi += 1; return "bo", "sai chữ ký"
        so = m.get("so")
        if so is None: return "lam", "ok"
        if so < self.so_cuoi: self.tu_choi += 1; return "bo", f"số thứ tự cũ #{so} (phát lại?)"
        if so == self.so_cuoi: return "ack", "đã làm – chỉ xác nhận lại"
        self.so_cuoi = so; return "lam", "ok"


if __name__ == "__main__":
    if "--tao-khoa" in sys.argv:
        p = os.path.expanduser("~/.robotlink_khoa"); k = os.urandom(32).hex()
        with open(p, "w") as f: f.write(k)
        os.chmod(p, 0o600); print(f"Đã tạo khoá mới ở {p}. Chép CÙNG tệp này sang trạm và cả 4 xe (scp), không đưa lên GitHub.")
