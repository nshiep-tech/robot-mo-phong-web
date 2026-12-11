"""BÀI THỬ CHỮ KÝ GÓI TIN: gói đúng làm, gửi lại chỉ xác nhận, phát lại / giả / sửa nội dung bị từ chối. NGUYỄN SỸ HIỆP, ICTU."""
import os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pi"))
import ky_lenh as K
k = b"k" * 32; x = K.KiemLenh(k); loi = 0
def thu(ten, m, mong):
    global loi; kq, ly = x.xet(m); ok = kq == mong; loi += not ok; print(("✓ " if ok else "✗ ") + f"{ten}: {kq} ({ly})")
so = int(time.time() * 1000); m = K.ky(dict(t="lenh", cho=1, so=so, loai="ve_tram"), k)
thu("Gói đúng chữ ký", m, "lam")
thu("Trạm gửi lại đúng gói đó", m, "ack")
thu("Phát lại gói cũ hơn", K.ky(dict(t="lenh", cho=1, so=so - 5, loai="ve_tram"), k), "bo")
thu("Không có chữ ký", dict(t="lenh", cho=1, so=so + 1, loai="ve_tram"), "bo")
thu("Ký bằng khoá khác", K.ky(dict(t="lenh", cho=1, so=so + 2, loai="ve_tram"), b"x" * 32), "bo")
g = dict(m, so=so + 3); thu("Sửa nội dung sau khi ký", dict(g, loai="dung"), "bo")
thu("Gói không số thứ tự (vị trí bầy) ký đúng", K.ky(dict(t="bay", xe=[]), k), "lam")
thu("Gói mới hơn", K.ky(dict(t="lenh", cho=1, so=so + 10, loai="dung"), k), "lam")
print("ĐẠT" if not loi else f"CHƯA ĐẠT {loi}"); sys.exit(1 if loi else 0)
