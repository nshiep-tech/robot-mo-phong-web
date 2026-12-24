"""bay.py – GIAO THỨC BẦY NGANG HÀNG (không trạm) cho xe SmartEdge-4WD.
NGUYỄN SỸ HIỆP – ICTU, ĐH Thái Nguyên.  Cùng luật với mô phỏng web/honhat-ngang-hang.js.

Mạng: 4 Pi nối nhau bằng Wi-Fi mesh (802.11s/batman-adv, xem tai_lieu/mang_luoi.md), gửi UDP broadcast cổng 47100.
Không xe nào là chủ. Mỗi gói đều KÝ HMAC (ky_lenh.py) → người lạ không chèn/giả lệnh được.

Loại tin
  nhip  : 2 lần/s – vị trí, pin, việc đang giữ  → biết ai còn sống, ai đang làm gì
  lenh  : lệnh từ điện thoại/nút trên xe. kieu = "goi" (gửi riêng xe), "bay" (cả bầy), "giao" (đấu giá 1 xe)
  gia   : giá đấu thầu của 1 xe cho 1 lệnh "giao"
  bao   : báo cáo (đã nhận việc / xong) – lan về điện thoại
Lan tin (flooding): xe nhận tin MỚI (chưa thấy mã) thì xử lý và phát lại 1 lần; ttl giảm dần → không lặp vô hạn.
Đấu giá: sau CUA_SO giây mỗi xe tự kết luận ai rẻ nhất trong các giá nó nghe được; xe đó nhận việc.
Mất xe: MAT_VIEC giây không nghe xe đang giữ việc → xe sống có mã nhỏ nhất mở đấu giá lại.
Trùng việc (do từng mất sóng nhau): khi nghe lại nhau, xe nhận việc SAU nhường.

THỜI GIAN: mỗi xe đếm giờ từ lúc nó bật, nên KHÔNG gửi giờ riêng cho nhau. Gói chỉ mang "tuoi" (tin đã sinh ra bao nhiêu
giây); xe nhận đổi ngay sang giờ của mình (t0 = giờ mình − tuoi) → đấu giá và phát hiện mất xe đúng dù các xe bật lệch nhau.
GIỜ CHUNG gio_chung(): nhịp sống mang "gc"; ai nghe thấy giờ lớn hơn thì chỉnh theo → cả bầy theo xe bật sớm nhất, không cần
xe chủ hay Internet. Chỉ dùng để ghi nhật ký cùng mốc, KHÔNG dùng để quyết định việc.

Lớp này KHÔNG phụ thuộc phần cứng: truyền vào hàm gui(bytes) và gọi nhan(bytes) khi có gói → chạy thử được trên máy tính
(kiem_thu/thu_bay.py) với mạng giả có tầm sóng.
"""
import json, math, os, time, itertools
try:
    from ky_lenh import ky, dung_chu_ky
except ImportError:                     # chạy từ thư mục khác
    from pi.ky_lenh import ky, dung_chu_ky

NHIP, MAT, MAT_VIEC, CUA_SO, TTL = 0.5, 3.0, 6.0, 1.2, 8
try:                                    # thông số dùng chung với mô phỏng web + ARGoS (xe4wd/bay_thong_so.json)
    _ts = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bay_thong_so.json"), encoding="utf-8"))
    NHIP, MAT, MAT_VIEC, CUA_SO, TTL = _ts["nhip_s"], _ts["mat_s"], _ts["mat_viec_s"], _ts["cua_so_dau_gia_s"], _ts["ttl"]
except Exception:
    pass


class Bay:
    def __init__(self, ma, khoa, gui, dong_ho=time.time, lam=None, bao=None, khi_ban_do=None):
        """ma: mã xe (0..n-1) · gui(bytes): phát broadcast · lam(lenh_dict) → thực thi trên xe này · bao(str): ghi nhật ký"""
        self.ma, self.khoa, self._gui, self.t = ma, khoa, gui, dong_ho
        self.lam = lam or (lambda l: None); self.bao = bao or (lambda s: None); self.khi_ban_do = khi_ban_do or (lambda du, tu: None)
        self.dem = itertools.count(1)
        self.phien = os.urandom(3).hex()  # đổi mỗi lần bật: xe khởi động lại không dùng trùng mã tin cũ (sẽ bị bầy bỏ qua)
        self.lech = 0.0                   # giờ chung − giờ xe này
        self.da_thay = {}                 # mã tin → thời điểm thấy (chống trùng)
        self.nghe = {}                    # mã xe → (lúc nghe, nhịp cuối)
        self.gia = {}                     # mã lệnh → {mã xe: giá}
        self.cho_chot = []                # [(lệnh, lúc nhận)]
        self.viec = None                  # việc mình đang giữ: dict(goc, txt, t, id)
        self.tNhip = -9.0
        self.thang = {}                   # mã xe → lần cuối nghe nhịp TRỰC TIẾP (không qua xe khác)
        self.them = {}; self.gia_tram = lambda m: None                  # tram_chuyen.py điền vào khi bật giữ sóng
        self.vi_tri = (0.0, 0.0); self.pin = 100.0; self.ban = False   # xe cập nhật

    def gio_chung(self): return self.t() + self.lech

    # ---------- gửi / nhận ----------
    def _phat(self, m):
        t0 = m["t0"]; m = {k: v for k, v in m.items() if k not in ("t0", "ky")}; m["tuoi"] = round(max(0.0, self.t() - t0), 3)
        m = ky(m, self.khoa); self._gui(json.dumps(m, ensure_ascii=False, separators=(",", ":")).encode())

    def tao(self, loai, **d):
        m = dict(id=f"{self.ma}.{self.phien}.{next(self.dem)}", loai=loai, tu=self.ma, t0=self.t(), ttl=TTL, **d)
        self.da_thay[m["id"]] = self.t(); self.xu_ly(m); self._phat(m); return m

    def nhan(self, goi: bytes):
        try: m = json.loads(goi.decode())
        except Exception: return
        if not dung_chu_ky(m, self.khoa): return                   # gói giả / sửa đổi → bỏ
        if m["loai"] == "nhip" and m.get("ttl") == TTL: self.thang[m["tu"]] = self.t()
        if m["id"] in self.da_thay: return
        m["t0"] = self.t() - max(0.0, float(m.get("tuoi", 0)))     # lúc tin sinh ra, tính theo giờ xe này
        self.da_thay[m["id"]] = self.t(); self.xu_ly(m)
        if m.get("ttl", 0) > 1:                                    # phát lại cho xe ở xa hơn
            self._phat(dict(m, ttl=m["ttl"] - 1))

    # ---------- lệnh từ người (điện thoại nối vào xe này, hoặc nút/giọng nói trên xe) ----------
    def lenh_nguoi(self, txt, den=None, kieu=None):
        """den: danh sách mã xe nếu gọi tên; kieu: 'goi' | 'bay' | 'giao' (None → tự đoán)"""
        if kieu is None: kieu = "goi" if den else "giao"
        return self.tao("lenh", txt=txt, kieu=kieu, den=den or [], goc=None)

    # ---------- xử lý ----------
    def gia_cua_minh(self, dich):
        d = math.hypot(dich[0] - self.vi_tri[0], dich[1] - self.vi_tri[1]) if dich else 0.0
        return round(d + (100 - self.pin) * 0.03 + (3 if self.ban else 0), 2)

    def xu_ly(self, m):
        t, L = self.t(), m["loai"]
        if L == "nhip":
            self.lech = max(self.lech, m.get("gc", 0) - m["t0"])
            if m["t0"] >= self.nghe.get(m["tu"], (-9, None))[0]: self.nghe[m["tu"]] = (m["t0"], m)
            return
        if L == "gia": self.gia.setdefault(m["cho"], {})[m["tu"]] = m["gia"]; return
        if L == "bao": self.bao(f"[R{self.ma + 1}] nghe báo: {m['s']}"); return
        if L == "bando":                                       # bản đồ nén của xe khác (lan qua bầy) → trộn vào bản đồ mình
            if m["tu"] != self.ma: self.khi_ban_do(m["du"], m["tu"])
            return
        if L != "lenh": return
        k = m["kieu"]
        if k == "goi":
            if self.ma in m["den"]: self._nhan_viec(m)
        elif k == "bay":
            self._nhan_viec(m, giu=False)
        elif k == "giao":
            if t - m["t0"] > CUA_SO: return                        # tới quá muộn: chỉ chuyển tiếp
            g = self.gia_cua_minh(m.get("dich")) if m.get("tram") is None else self.gia_tram(m)
            self.cho_chot.append((m, t))
            if g is None: return
            self.gia.setdefault(m["id"], {})[self.ma] = g
            self.tao("gia", cho=m["id"], gia=g)

    def _nhan_viec(self, m, giu=True):
        if giu: self.viec = dict(goc=m.get("goc") or m["id"], txt=m["txt"], t=self.t(), id=m["id"])
        self.bao(f"[R{self.ma + 1}] NHẬN việc {m['id']}: {m['txt']}")
        self.lam(m)
        self.tao("bao", cho=m["id"], s=f"R{self.ma + 1} nhận việc {m['id']}: {m['txt']}")

    def gui_ban_do(self, chuoi):
        """phát bản đồ nén (ban_do.BanDo.nen()) cho cả bầy – như 'trộn bản đồ trong nhóm sóng' ở mô phỏng"""
        return self.tao("bando", du=chuoi)

    def xong_viec(self):
        if self.viec: self.tao("bao", cho=self.viec["id"], s=f"R{self.ma + 1} xong việc {self.viec['id']}"); self.viec = None

    def to_song(self):
        """tổ (điện thoại ở tổ phát nhịp với tu="to") còn nghe được qua bầy không"""
        t = self.t(); v = self.nghe.get("to"); return bool(v) and t - v[0] < MAT

    def nghe_thang(self): t = self.t(); return [x for x, tt in self.thang.items() if t - tt < MAT]

    def song(self):
        t = self.t(); return {k for k, (tt, _) in self.nghe.items() if t - tt < MAT and k != "to"} | {self.ma}

    # ---------- gọi đều đặn (≥ 10 Hz) ----------
    def tick(self):
        t = self.t()
        if t - self.tNhip >= NHIP:
            self.tNhip = t; self.tao("nhip", gc=round(self.gio_chung(), 3), x=self.vi_tri[0], y=self.vi_tri[1], pin=self.pin, viec=self.viec["goc"] if self.viec else None, nk=self.nghe_thang(), **self.them)
        # chốt đấu giá – tự kết luận từ giá nghe được (chỉ tính xe còn sống)
        con = []
        for m, t0 in self.cho_chot:
            if t - t0 < CUA_SO: con.append((m, t0)); continue
            S = self.song(); ds = sorted(((g, x) for x, g in self.gia.get(m["id"], {}).items() if x in S))
            if ds and ds[0][1] == self.ma:
                self.bao(f"[R{self.ma + 1}] thắng đấu giá {m['id']} ({', '.join(f'R{x + 1} {g}' for g, x in ds)})"); self._nhan_viec(m)
        self.cho_chot = con
        # trùng việc → xe nhận sau nhường
        if self.viec:
            for x, (tt, nh) in self.nghe.items():
                if x != self.ma and t - tt < 1 and nh.get("viec") == self.viec["goc"]:
                    # không biết lúc xe kia nhận → quy ước: mã nhỏ giữ việc (mọi xe tự tính ra cùng một kết quả)
                    if x < self.ma: self.bao(f"[R{self.ma + 1}] trùng việc với R{x + 1} → nhường"); self.viec = None; self.lam({"loai": "dung"}); break
        # xe giữ việc im lặng quá lâu → mã nhỏ nhất còn sống mở đấu giá lại
        for x, (tt, nh) in list(self.nghe.items()):
            g = nh.get("viec")
            if x != self.ma and g and t - tt > MAT_VIEC and min(self.song()) == self.ma:
                self.bao(f"[R{self.ma + 1}] {MAT_VIEC:.0f} s không nghe R{x + 1} (giữ việc {g}) → đấu giá lại")
                nh["viec"] = None; self.nghe[x] = (tt, nh)
                cu = next((m for m in self._lenh_da_thay() if (m.get("goc") or m["id"]) == g), None)
                if cu: self.tao("lenh", txt=cu["txt"], kieu="giao", den=[], goc=g, dich=cu.get("dich"), tram=cu.get("tram"))
        # dọn bộ nhớ chống trùng
        if len(self.da_thay) > 5000: self.da_thay = {k: v for k, v in self.da_thay.items() if t - v < 60}

    def _lenh_da_thay(self):
        return getattr(self, "_ls", [])

    # lưu lệnh để có thể đấu giá lại
    def xu_ly_lenh_luu(self, m):
        self._ls = (getattr(self, "_ls", []) + [m])[-50:]


# móc lưu lệnh: mọi lệnh đi qua xu_ly đều được giữ lại
_xu_ly_goc = Bay.xu_ly
def _xu_ly(self, m):
    if m.get("loai") == "lenh": self.xu_ly_lenh_luu(m)
    return _xu_ly_goc(self, m)
Bay.xu_ly = _xu_ly
