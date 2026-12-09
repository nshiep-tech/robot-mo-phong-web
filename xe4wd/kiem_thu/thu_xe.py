"""BÀI THỬ mã Pi trên phần cứng giả lập (đồng hồ ảo, nhanh hơn thời gian thật). NGUYỄN SỸ HIỆP, ICTU.
Chạy:  python3 kiem_thu/thu_xe.py   – in kết quả: tới đích, thời gian, va chạm, sai số định vị, khám phá, thoát kẹt."""
import math, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pi"))
import numpy as np
from gia_lap import TheGioi
tg = TheGioi(); dh = tg.dong_ho_ao()
import cau_hinh as C
from xe import Xe

def tao(ma, vt, tep=None):
    e, l = tg.them_xe(ma, vt); x = Xe(e, l, ma=ma, vi_tri=vt, ip_tram="127.0.0.1", cong_tram=47999, tep_ban_do=tep, ghi=lambda s: nk.append(s)); return e, l, x

def chay(xe_ds, giay, dung=lambda: False):
    sai = 0.0
    for n in range(int(giay * 20)):
        for k in range(5): tg.buoc(0.01); dh.t += 0.01
        if n % 2 == 0: tg.lidar()
        for e, l, x in xe_ds: x.buoc(); sai = max(sai, math.hypot(e.x - x.dv.x, e.y - x.dv.y))
        if dung(): return n / 20, sai
    return giay, sai

kq = []; nk = []
# 1) tới điểm ở phòng khác (qua cửa)
A = tao(1, (-3.0, -2.4, 0.0)); A[2].nhan_lenh(dict(loai="diem", x=3.0, y=2.2))
t, sai = chay([A], 120, lambda: A[2].trang_thai == "xong")
kq.append(f"1) Tới điểm qua 2 cửa: {'ĐẠT' if A[2].trang_thai == 'xong' else 'CHƯA'} sau {t:.0f} s · va chạm {A[0].cham} · sai số định vị tối đa {sai*100:.0f} cm · lệch cuối {math.hypot(A[0].x-3, A[0].y-2.2)*100:.0f} cm")
# 2) khám phá rồi về trạm
A[2].nhan_lenh(dict(loai="kham_pha", moi=True)); t, sai = chay([A], 600, lambda: A[2].nv["loai"] in ("cho",) and A[2].trang_thai == "xong")
import gia_lap
def phu(bd):
    n = b = 0
    for x in np.arange(-3.9, 3.9, 0.1):
        for y in np.arange(-2.9, 2.9, 0.1):
            if not tg.trong(x, y, None, 0.05): continue
            i, j = bd.o_cua(x, y); n += 1; b += bd.lo[j, i] != 0
    return 100 * b / n
kq.append(f"2) Khám phá: phủ {phu(A[2].bd):.0f} % mặt sàn căn hộ · xong {'CÓ' if A[2].trang_thai == 'xong' else 'CHƯA'} sau {t:.0f} s · va chạm {A[0].cham} · sai số tối đa {sai*100:.0f} cm · lệch về trạm {math.hypot(A[0].x+3, A[0].y+2.4)*100:.0f} cm")
# 3) vật THẤP (lidar không thấy, chỉ ToF và thân xe chạm) chắn ngang đường → xe phải tự phát hiện kẹt, thoát, đi vòng
tg2 = TheGioi(); tg = tg2; tg.dh = dh; tg.thap.append((-1.6, -2.95, -1.45, -1.3))                # gờ thấp dài 1,65 m từ tường dưới lên
nk.clear(); B = tao(2, (-3.0, -2.4, 0.0)); B[2].nhan_lenh(dict(loai="diem", x=0.3, y=-2.4)); t, sai = chay([B], 120, lambda: B[2].trang_thai == "xong")
kq.append(f"3) Gờ thấp lidar không thấy: {'ĐẠT' if B[2].trang_thai=='xong' else 'CHƯA'} sau {t:.0f} s · số lần tự thoát kẹt {sum('ưu tiên thoát' in s for s in nk)} · va chạm {B[0].cham} · lệch cuối {math.hypot(B[0].x-0.3, B[0].y+2.4)*100:.0f} cm")
print("\n".join(kq)); print("--- nhật ký cuối ---"); print("\n".join(nk[-12:]))
