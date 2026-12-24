"""Thử giữ đường sóng (pi/tram_chuyen.py): 4 xe + điện thoại ở tổ, mạng giả có tầm sóng. Chạy: python3 kiem_thu/thu_tram_chuyen.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pi"))
from bay import Bay
from tram_chuyen import TramChuyen
KHOA = b"khoa-thu-tram-chuyen-tin-0123456789abcdef"


class To(Bay):                             # điện thoại ở tổ: chỉ phát/nghe nhịp và chuyển tiếp tin
    def xu_ly(s, m):
        if m["loai"] == "nhip": super().xu_ly(m)

    def tick(s):
        if s.t() - s.tNhip >= 0.5: s.tNhip = s.t(); s.tao("nhip", x=0, y=0, pin=100, viec=None, nk=s.nghe_thang())


class San:
    def __init__(s, vt, pin, bat=True, tam=5.0):
        s.t = 0.0; s.hang = []; s.nk = []; s.tam = tam; s.xe = []; s.do = [True] * 4; s.chet = set(); s.lam = [None] * 4; s.solan = 0
        for i, p in enumerate(vt):
            b = Bay(i, KHOA, gui=lambda g, i=i: s.hang.append((i, g)), dong_ho=lambda i=i: s.t + 7 * i, bao=lambda x, i=i: s.nk.append((i, x))); b.vi_tri = p; b.pin = pin[i]
            def nhan(x, y, i=i): s.xe[i].vi_tri = (x, y); s.do[i] = False; s.lam[i] = (x, y); s.solan += 1
            def tha(i=i): s.do[i] = True; s.lam[i] = None
            b.ts = TramChuyen(b, lambda i=i: s.do[i], nhan, tha) if bat else None; s.xe.append(b)
        s.to = To("to", KHOA, gui=lambda g: s.hang.append((9, g)), dong_ho=lambda: s.t); s.to.vi_tri = (0, 0)

    def chay(s, giay):
        for _ in range(int(giay / 0.05)):
            s.t += 0.05; h, s.hang = s.hang, []; N = dict(enumerate(s.xe)); N[9] = s.to
            for i, g in h:
                for j, b in N.items():
                    if i != j and not {i, j} & s.chet and ((b.vi_tri[0] - N[i].vi_tri[0]) ** 2 + (b.vi_tri[1] - N[i].vi_tri[1]) ** 2) ** .5 <= s.tam: b.nhan(g)
            for i, b in N.items():
                if i in s.chet: continue
                if i != 9 and b.ts: b.ts.tick()
                b.tick()

    def tram(s): return [i for i, p in enumerate(s.lam) if p]
    def to_nghe(s, i): return s.t - s.to.nghe.get(i, (-9,))[0] < 3


loi = 0
def kiem(ten, dk):
    global loi; loi += not dk; print("  ĐẠT  " if dk else "  HỎNG ", ten)

def di_xa(**k):
    S = San([(1, 0), (0, 2), (2, 0), (4, 0)], k.pop("pin", [90, 90, 40, 90]), **k); S.chay(3); S.xe[3].vi_tri = (4.8, 0); S.chay(1); S.xe[3].vi_tri = (8, 0); return S

S = di_xa(); S.chay(1); kiem("vừa mất 1 s: chưa cử trạm", not S.tram())
S.chay(7); kiem(f"R4 mất sóng → đúng 1 trạm, là R3 (gần, pin ít nhất): {[i + 1 for i in S.tram()]}", S.tram() == [2])
kiem("tổ nghe lại được R4 qua trạm", S.to_nghe(3)); S.chay(20); kiem("trạm đứng yên giữ sóng, không cử thêm", S.tram() == [2] and S.solan == 1 and S.to_nghe(3))
S.xe[3].vi_tri = (3, 0); S.chay(9); kiem("R4 về gần, tự nối được tổ → thả trạm, đi dò tiếp", not S.tram() and S.do[2])
S = di_xa(); S.chay(8); S.do[3] = False; S.chay(3); kiem("R4 khám phá xong → thả trạm", not S.tram())
S = di_xa(); S.chay(8); S.xe[2].pin = 20; S.chay(2); kiem("trạm yếu pin → tự thôi", S.lam[2] is None)
S = di_xa(pin=[90, 90, 20, 90]); S.chay(8); kiem(f"xe pin yếu không được chọn: {[i + 1 for i in S.tram()]}", len(S.tram()) == 1 and 2 not in S.tram())
S = di_xa(); S.chay(8); S.chet.add(2); S.chay(14); kiem(f"trạm hỏng → xe khác thay: {[i + 1 for i in S.tram() if i != 2]}", len([i for i in S.tram() if i != 2]) == 1)
S = di_xa(); S.chet.add(3); S.chay(45); kiem("R4 hỏng hẳn → trạm chờ rồi tự thôi, không cử mãi", not S.tram() and S.solan == 1)
S = di_xa(bat=False); S.chay(20); kiem("tắt giữ sóng → như cũ, không ai làm trạm, tổ không nghe R4", not S.tram() and not S.to_nghe(3))
sys.exit(1 if loi else 0)
