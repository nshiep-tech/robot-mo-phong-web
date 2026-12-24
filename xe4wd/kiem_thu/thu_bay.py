"""Thử giao thức bầy ngang hàng (pi/bay.py) trên máy tính: 4 xe, mạng giả có TẦM SÓNG, đồng hồ giả.
Chạy:  python3 kiem_thu/thu_bay.py      (từ thư mục xe4wd)"""
import os, sys, json, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "pi"))
from bay import Bay
from ky_lenh import ky

KHOA = b"khoa-thu-bay-ngang-hang-0123456789abcdef"


class Mang:
    def __init__(self, vt, tam, lech=None, mat=0.0, hat=0):       # lech: giờ mỗi xe chênh bao nhiêu giây (xe bật lệch nhau) · mat: tỉ lệ mất tin
        self.mat = mat; self.rd = random.Random(hat); self.goi = 0
        self.t = 0.0; self.tam = tam; self.hang = []; self.chet = set(); self.log = []
        self.xe = []; self.lech = lech or [0.0] * len(vt)
        for i, p in enumerate(vt):
            b = Bay(i, KHOA, gui=lambda g, i=i: self.hang.append((i, g)), dong_ho=lambda i=i: self.t + self.lech[i],
                    lam=lambda m, i=i: self.log.append(("lam", i, m.get("txt", m.get("loai")))), bao=lambda s, i=i: self.log.append(("bao", i, s)))
            b.vi_tri = p; self.xe.append(b)

    def noi(self, a, b):
        pa, pb = self.xe[a].vi_tri, self.xe[b].vi_tri
        return ((pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2) ** 0.5 <= self.tam

    def chay(self, giay, dt=0.05):
        for _ in range(int(giay / dt)):
            self.t += dt
            h, self.hang = self.hang, []
            self.goi += len(h)
            for i, g in h:                                     # broadcast tới xe trong tầm sóng
                for j in range(len(self.xe)):
                    if j != i and j not in self.chet and i not in self.chet and self.noi(i, j) and self.rd.random() >= self.mat: self.xe[j].nhan(g)
            for i, b in enumerate(self.xe):
                if i not in self.chet: b.tick()

    def ai_lam(self, txt): return [i for k, i, x in self.log if k == "lam" and x == txt]


ok = 0; tong = 0
def kiem(ten, dk):
    global ok, tong; tong += 1; ok += bool(dk); print(("  ĐẠT  " if dk else "  HỎNG ") + ten)

print("1) 4 xe cùng vùng sóng – 'tới bếp' đấu giá: đúng 1 xe gần nhất nhận")
M = Mang([(0, 0), (1, 0), (2, 0), (3, 0)], tam=10); M.chay(1)
M.xe[0].tao("lenh", txt="tới bếp", kieu="giao", den=[], goc=None, dich=(3.2, 0)); M.chay(3)
kiem(f"chỉ R4 nhận (ai làm: {[i + 1 for i in M.ai_lam('tới bếp')]})", M.ai_lam("tới bếp") == [3])

print("2) Xe xếp hàng cách 4 m, tầm sóng 5 m – lệnh vào R1 gửi riêng R4 phải đi qua R2, R3")
M = Mang([(0, 0), (4, 0), (8, 0), (12, 0)], tam=5); M.chay(1)
M.xe[0].lenh_nguoi("R4 tới cửa", den=[3]); M.chay(1)
kiem("R4 nhận dù R1 không có sóng trực tiếp tới R4", M.ai_lam("R4 tới cửa") == [3])
kiem("báo cáo của R4 lan ngược về R1", any(k == "bao" and i == 0 and "R4 nhận việc" in x for k, i, x in M.log))

print("3) Xe thắng đấu giá hỏng giữa chừng → bầy tự đấu giá lại, xe khác nhận")
M = Mang([(0, 0), (1, 0), (2, 0), (3, 0)], tam=10); M.chay(1)
M.xe[1].tao("lenh", txt="tới tủ lạnh", kieu="giao", den=[], goc=None, dich=(3.5, 0)); M.chay(2)
w = M.ai_lam("tới tủ lạnh"); M.chet.add(w[0]); M.chay(10)
w2 = M.ai_lam("tới tủ lạnh")
kiem(f"lần 1 R{w[0] + 1}, sau khi R{w[0] + 1} hỏng → R{w2[-1] + 1} nhận thay", len(w2) == 2 and w2[-1] != w[0])

print("4) Gói giả (sai khoá) bị bỏ")
M = Mang([(0, 0), (1, 0)], tam=10); m = dict(id="x.1", loai="lenh", tu=9, t0=0, ttl=3, txt="tới cửa", kieu="bay", den=[], goc=None)
m = ky(m, b"khoa-cua-ke-xau-khong-dung-0000000000000"); M.xe[0].nhan(json.dumps(m).encode()); M.chay(0.5)
kiem("không xe nào làm theo lệnh giả", M.ai_lam("tới cửa") == [])

print("5) Bầy bị chia đôi lúc giao việc → mỗi nửa nhận 1 xe; nhập lại → xe trùng nhường")
M = Mang([(0, 0), (1, 0), (20, 0), (21, 0)], tam=5); M.chay(1)
M.xe[0].tao("lenh", txt="tới cửa sổ", kieu="giao", den=[], goc=None, dich=(10, 0)); M.chay(0.2)
# nửa kia nhận được lệnh qua người thứ hai (điện thoại khác) – cùng mã gốc
m0 = next(x for x in M.xe[0]._ls if x["txt"] == "tới cửa sổ")
M.xe[2].tao("lenh", txt="tới cửa sổ", kieu="giao", den=[], goc=m0["id"], dich=(10, 0)); M.chay(3)
hai = M.ai_lam("tới cửa sổ"); kiem(f"khi chia đôi có 2 xe nhận (R{hai[0] + 1}, R{hai[-1] + 1})", len(hai) == 2)
for b in M.xe: b.vi_tri = (b.vi_tri[0] / 10, 0)              # gom lại gần nhau
M.chay(3)
giu = [b.ma + 1 for b in M.xe if b.viec and b.viec["goc"] == m0["id"]]
kiem(f"nhập lại còn đúng 1 xe giữ việc (R{giu})", len(giu) == 1)

print("6) Các xe bật máy lệch nhau (0 / 5 / 47 / 300 s) – mọi luật vẫn đúng")
import itertools
sai = []
for lech in itertools.permutations([0.0, 5.0, 47.0, 300.0]):
    M = Mang([(0, 0), (4, 0), (8, 0), (12, 0)], tam=5, lech=list(lech)); M.chay(2)
    if any(b.song() != {0, 1, 2, 3} for b in M.xe): sai.append((lech, "không thấy đủ bầy"))
    g = [b.gio_chung() for b in M.xe]
    if max(g) - min(g) > 0.3: sai.append((lech, "giờ chung lệch"))
    M.xe[0].tao("lenh", txt="tới bếp", kieu="giao", den=[], goc=None, dich=(12.5, 0)); M.chay(3)
    if M.ai_lam("tới bếp") != [3]: sai.append((lech, "đấu giá", M.ai_lam("tới bếp")))
    M.chet.add(3); M.chay(2)
    if M.ai_lam("tới bếp") != [3]: sai.append((lech, "giao lại quá sớm"))
    M.chay(8)
    if 3 in M.xe[0].song() or M.ai_lam("tới bếp") != [3, 2]: sai.append((lech, "mất xe", M.ai_lam("tới bếp")))
kiem(f"24 thứ tự lệch giờ: thấy đủ 4 xe, giờ chung khớp ≤ 0,3 s, đúng 1 xe nhận, xe mất được thay {sai[:2] or ''}", not sai)

print("7) Một xe khởi động lại (giờ về 0, bộ đếm tin về đầu) → bầy vẫn nghe được nó")
M = Mang([(0, 0), (1, 0), (2, 0)], tam=10); M.chay(20)
cu = M.xe[1]; M.lech[1] = -M.t
M.xe[1] = b = Bay(1, KHOA, gui=cu._gui, dong_ho=cu.t, lam=cu.lam, bao=cu.bao); b.vi_tri = (1, 0); M.chay(5)
kiem("xe khác thấy xe vừa bật lại, giờ chung của nó khớp lại", 1 in M.xe[0].song() and abs(b.gio_chung() - M.xe[0].gio_chung()) < 0.3)

print("8) Mất tin ngẫu nhiên 50 % – 100 lần mỗi kiểu lệnh")
def lan(lenh, dat, giay=8, mat=0.5):
    n = 0
    for h in range(100):
        M = Mang([(0, 0), (1, 0), (2, 0), (3, 0)], tam=10, lech=[0, 5, 47, 300], mat=mat, hat=h); M.chay(2); lenh(M); M.chay(giay); n += bool(dat(M))
    return n
giao = lambda M: M.xe[0].tao("lenh", txt="tới bếp", kieu="giao", den=[], goc=None, dich=(3.2, 0))
n = lan(giao, lambda M: [b.ma for b in M.xe if b.viec] == [3]); kiem(f"đấu giá: cuối cùng đúng xe gần nhất giữ việc {n}/100 (gửi 1 lần: khoảng 48)", n >= 97)
n = lan(lambda M: M.xe[0].lenh_nguoi("dừng", kieu="bay"), lambda M: len(set(M.ai_lam("dừng"))) == 4 == len(M.ai_lam("dừng"))); kiem(f"“cả bầy dừng” tới đủ 4 xe, mỗi xe làm đúng 1 lần {n}/100 (gửi 1 lần: khoảng 62)", n == 100)
n = lan(lambda M: M.xe[0].lenh_nguoi("R4 tới cửa", den=[3]), lambda M: M.ai_lam("R4 tới cửa") == [3]); kiem(f"gọi tên R4 {n}/100 (gửi 1 lần: khoảng 75)", n == 100)

print("9) Lệnh cũ tới trễ không được đảo ngược lệnh dừng mới hơn")
def di_roi_dung(M): M.xe[0].lenh_nguoi("tuần tra", kieu="bay"); M.chay(0.4); M.xe[0].lenh_nguoi("dừng", kieu="bay")
def cuoi_la_dung(M): return all([x for k, i, x in M.log if k == "lam" and i == j][-1:] == ["dừng"] for j in range(4))
n = lan(di_roi_dung, cuoi_la_dung); kiem(f"tuần tra rồi dừng sau 0,4 s: cả 4 xe đều dừng {n}/100", n == 100)
def giao_roi_dung(M): giao(M); M.chay(0.4); M.xe[1].lenh_nguoi("dừng", kieu="bay")
n = lan(giao_roi_dung, cuoi_la_dung, giay=12); kiem(f"đang đấu giá thì có lệnh dừng: không xe nào còn chạy đi {n}/100", n == 100)

print("10) Xe rẻ nhất hỏng ngay lúc chốt → xe xếp sau tự nhận; gọi tên 2 xe → cả hai cùng làm; mạng tốt thì sổ tự im")
M = Mang([(0, 0), (1, 0), (2, 0), (3, 0)], tam=10); M.chay(1); giao(M); M.chay(1.0); M.chet.add(3); M.chay(6)
kiem(f"R4 hỏng trước khi nhận → {[i + 1 for i in M.ai_lam('tới bếp')]}", M.ai_lam("tới bếp") == [2])
M = Mang([(0, 0), (1, 0), (2, 0), (3, 0)], tam=10); M.chay(1); M.xe[0].lenh_nguoi("R2, R3 tới cửa", den=[1, 2]); M.chay(5)
kiem("R2 và R3 cùng giữ phần việc của mình", sorted(M.ai_lam("R2, R3 tới cửa")) == [1, 2] and M.xe[1].viec and M.xe[2].viec and not M.ai_lam("dung"))
M = Mang([(0, 0), (1, 0), (2, 0), (3, 0)], tam=10); M.chay(5); a = M.goi; giao(M); M.chay(3); b = M.goi; M.chay(3); c = M.goi
kiem(f"không mất tin: 3 s có lệnh {b - a} gói, 3 s sau đó {c - b} gói (chỉ còn nhịp sống)", c - b <= 100)

print(f"\nKẾT QUẢ: {ok}/{tong} đạt")
sys.exit(0 if ok == tong else 1)
