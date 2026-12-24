"""bay.py – GIAO THỨC BẦY NGANG HÀNG (không trạm) cho xe SmartEdge-4WD.
NGUYỄN SỸ HIỆP – ICTU, ĐH Thái Nguyên.  Cùng luật với mô phỏng web/honhat-ngang-hang.js.

Mạng: 4 Pi nối nhau bằng Wi-Fi mesh (802.11s/batman-adv, xem tai_lieu/mang_luoi.md), gửi UDP broadcast cổng 47100.
Không xe nào là chủ. Mỗi gói đều KÝ HMAC (ky_lenh.py) → người lạ không chèn/giả lệnh được.

Loại tin
  nhip  : 2 lần/s – vị trí, pin, việc đang giữ  → biết ai còn sống, ai đang làm gì
  lenh  : lệnh từ điện thoại/nút trên xe. kieu = "goi" (gửi riêng xe), "bay" (cả bầy), "giao" (đấu giá 1 xe)
  gia   : giá đấu thầu của 1 xe cho 1 lệnh "giao"
  bao   : báo cáo (đã nhận việc / xong) – lan về điện thoại
  so    : SỔ VIỆC của 1 lệnh (lệnh + ai đã nhận tin + các giá + ai đang giữ) – phát lại đều, xem mục MẤT TIN
Lan tin (flooding): xe nhận tin MỚI (chưa thấy mã) thì xử lý và phát lại 1 lần; ttl giảm dần → không lặp vô hạn.
Đấu giá: sau CUA_SO giây mỗi xe tự kết luận ai rẻ nhất trong các giá nó nghe được; xe đó nhận việc.
Mất xe: MAT_VIEC giây không nghe xe đang giữ việc → xe sống có mã nhỏ nhất mở đấu giá lại.
Trùng việc (do từng mất sóng nhau): khi nghe lại nhau, xe GIÁ CAO hơn nhường (bằng giá hoặc thiếu giá → mã lớn nhường).

MẤT TIN (học từ Swarm Autobots: phát TRẠNG THÁI đều đặn thay vì báo SỰ KIỆN một lần, mất tin này thì tin sau bù):
  • Mỗi xe giữ sổ của từng lệnh, phát lại mỗi LAP giây; nghe sổ xe khác thì GỘP vào sổ mình (gộp bao nhiêu lần cũng ra một kết quả).
  • Im ngay khi mọi xe đang sống đều đã nhận và việc đấu giá đã có xe giữ; thấy xe khác còn thiếu thì phát bù. Quá HAN_LAP giây thì thôi.
  • Xe rẻ nhất không nhận (vì mất tin/hỏng) → xe xếp thứ k tự nhận sau k × CHO_NHAN giây, không cần ai ra lệnh.
  • Lệnh tới trễ không được phép đảo ngược lệnh mới hơn: "dừng cả bầy" đã làm thì mọi lệnh cũ hơn bị bỏ.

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
LAP, HAN_LAP, CHO_NHAN = 0.25, 8.0, 2.0
try:                                    # thông số dùng chung với mô phỏng web + ARGoS (xe4wd/bay_thong_so.json)
    _ts = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bay_thong_so.json"), encoding="utf-8"))
    NHIP, MAT, MAT_VIEC, CUA_SO, TTL = _ts["nhip_s"], _ts["mat_s"], _ts["mat_viec_s"], _ts["cua_so_dau_gia_s"], _ts["ttl"]
    LAP, HAN_LAP, CHO_NHAN = _ts["lap_lai_s"], _ts["han_lap_s"], _ts["cho_nhan_s"]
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
        self.so = {}                      # mã lệnh → sổ: dict(m, luc, nhan, giu, gui)
        self.du_bi = []                   # [(lệnh, lúc mình được phép nhận thay)]
        self.tBay = self.tGoi = -1e9      # lúc sinh ra của lệnh cả bầy / lệnh gọi tên mới nhất đã làm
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

    # ---------- sổ việc: phát lại trạng thái ----------
    def _ghi_so(self, m):
        return self.so.setdefault(m["id"], dict(m=m, luc=self.t(), nhan={self.ma}, giu=None, gui=self.t()))

    def _du_so(self, S):
        """mọi xe đang sống (và xe được gọi tên) đã nhận tin; việc đấu giá đã có xe giữ"""
        return (self.song() | set(S["m"].get("den") or [])) <= S["nhan"] and (S["m"]["kieu"] != "giao" or S["giu"] is not None)

    def _phat_so(self, S):
        t = self.t(); S["gui"] = t; m = S["m"]
        l = {k: v for k, v in m.items() if k not in ("t0", "ky", "ttl", "tuoi")}; l["tuoi"] = round(max(0.0, t - m["t0"]), 3)
        self._phat(dict(id=f"{self.ma}.{self.phien}.{next(self.dem)}", loai="so", tu=self.ma, t0=t, ttl=1, lenh=l,
                        gia=[[x, g] for x, g in self.gia.get(m["id"], {}).items()], nhan=sorted(S["nhan"]), giu=S["giu"]))

    def _nghe_so(self, m):
        l = m["lenh"]; t = self.t()
        if l["id"] not in self.da_thay:                            # lần đầu biết lệnh này là nhờ sổ của xe khác
            self.da_thay[l["id"]] = t; self.xu_ly(dict(l, t0=m["t0"] - float(l["tuoi"]), ttl=1))
        S = self.so.get(l["id"])
        if not S: return
        g = self.gia.setdefault(l["id"], {}); thieu = S["nhan"] - set(m["nhan"]) or (S["giu"] and not m["giu"])
        S["nhan"] |= set(m["nhan"]); g.update({x: v for x, v in m["gia"] if x != self.ma})
        if m["giu"]: self._giu_so(S, m["giu"])
        if thieu and t - S["gui"] >= LAP: self._phat_so(S)         # xe kia còn thiếu điều mình biết → phát bù

    def _giu_so(self, S, giu):
        giu = list(giu); S["giu"] = giu if S["giu"] is None else min(S["giu"], giu)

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
        if L == "so":
            if m["tu"] != self.ma: self._nghe_so(m)
            return
        if L == "gia": self.gia.setdefault(m["cho"], {})[m["tu"]] = m["gia"]; return
        if L == "bao": self.bao(f"[R{self.ma + 1}] nghe báo: {m['s']}"); return
        if L == "bando":                                       # bản đồ nén của xe khác (lan qua bầy) → trộn vào bản đồ mình
            if m["tu"] != self.ma: self.khi_ban_do(m["du"], m["tu"])
            return
        if L != "lenh": return
        k = m["kieu"]; self._ghi_so(m)
        if m["t0"] < self.tBay - 0.01: return                      # lệnh cũ tới trễ, đã có lệnh cả bầy mới hơn → không làm
        if k == "goi":
            if self.ma in m["den"] and m["t0"] >= self.tGoi - 0.01: self.tGoi = m["t0"]; self._nhan_viec(m)
        elif k == "bay":
            self.tBay = m["t0"]; self.viec = None; self.cho_chot = []; self.du_bi = []; self._nhan_viec(m, giu=False)
        elif k == "giao":
            if t - m["t0"] > CUA_SO: return                        # tới quá muộn: chỉ chuyển tiếp
            g = self.gia_cua_minh(m.get("dich")) if m.get("tram") is None else self.gia_tram(m)
            self.cho_chot.append((m, t))
            if g is None: return
            self.gia.setdefault(m["id"], {})[self.ma] = g
            self.tao("gia", cho=m["id"], gia=g)

    def _nhan_viec(self, m, giu=True):
        if giu:
            goc = m.get("goc") or m["id"]; g = self.gia.get(m["id"], {}).get(self.ma) if m["kieu"] == "giao" else None
            self.viec = dict(goc=f"{goc}/{self.ma}" if len(m.get("den") or []) > 1 else goc, txt=m["txt"], t=self.t(), id=m["id"], gia=g)   # gọi tên nhiều xe: mỗi xe một phần việc, không phải trùng việc
            if g is not None: self._giu_so(self._ghi_so(m), (g, self.ma))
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
            self.tNhip = t; self.tao("nhip", gc=round(self.gio_chung(), 3), x=self.vi_tri[0], y=self.vi_tri[1], pin=self.pin, viec=self.viec["goc"] if self.viec else None, gv=self.viec["gia"] if self.viec else None, nk=self.nghe_thang(), **self.them)
        # chốt đấu giá – tự kết luận từ giá nghe được (chỉ tính xe còn sống)
        con = []
        for m, t0 in self.cho_chot:
            if t - t0 < CUA_SO: con.append((m, t0)); continue
            S = self.song(); ds = sorted(((g, x) for x, g in self.gia.get(m["id"], {}).items() if x in S))
            if ds and ds[0][1] == self.ma:
                self.bao(f"[R{self.ma + 1}] thắng đấu giá {m['id']} ({', '.join(f'R{x + 1} {g}' for g, x in ds)})"); self._nhan_viec(m)
            else:
                k = next((i for i, (_, x) in enumerate(ds) if x == self.ma), None)
                if k: self.du_bi.append((m, t + k * CHO_NHAN))
        self.cho_chot = con
        # dự bị: tới lượt mà vẫn chưa nghe ai giữ việc → tự nhận
        con = []
        for m, luc in self.du_bi:
            S, goc = self.so.get(m["id"]), m.get("goc") or m["id"]
            if (S and S["giu"]) or any(x != self.ma and nh.get("viec") == goc for x, (_, nh) in self.nghe.items()): continue
            if t < luc: con.append((m, luc)); continue
            self.bao(f"[R{self.ma + 1}] chưa thấy ai nhận {m['id']} → nhận thay"); self._nhan_viec(m)
        self.du_bi = con
        # phát lại sổ việc còn thiếu
        for S in list(self.so.values()):
            if t - S["luc"] < HAN_LAP and t - S["gui"] >= LAP and not self._du_so(S): self._phat_so(S)
        # trùng việc → xe giá cao hơn nhường
        if self.viec:
            for x, (tt, nh) in self.nghe.items():
                if x != self.ma and t - tt < MAT and nh.get("viec") == self.viec["goc"]:
                    # cả hai xe tự tính ra cùng một kết quả: giá thấp hơn giữ; bằng giá hoặc có xe không biết giá → mã nhỏ giữ
                    ga, gb = nh.get("gv"), self.viec["gia"]
                    if ((ga, x) < (gb, self.ma)) if None not in (ga, gb) else x < self.ma: self.bao(f"[R{self.ma + 1}] trùng việc với R{x + 1} → nhường"); self.viec = None; self.lam({"loai": "dung"}); break
        # xe giữ việc im lặng quá lâu → mã nhỏ nhất còn sống mở đấu giá lại
        for x, (tt, nh) in list(self.nghe.items()):
            g = nh.get("viec")
            if x != self.ma and g and t - tt > MAT_VIEC and min(self.song()) == self.ma:
                self.bao(f"[R{self.ma + 1}] {MAT_VIEC:.0f} s không nghe R{x + 1} (giữ việc {g}) → đấu giá lại")
                nh["viec"] = None; self.nghe[x] = (tt, nh)
                cu = next((m for m in self._lenh_da_thay() if (m.get("goc") or m["id"]) == str(g).split("/")[0]), None)
                if cu: self.tao("lenh", txt=cu["txt"], kieu="giao", den=[], goc=g, dich=cu.get("dich"), tram=cu.get("tram"))
        # dọn bộ nhớ chống trùng
        if len(self.so) > 60: self.so = {k: S for k, S in self.so.items() if t - S["luc"] < 60}; self.gia = {k: v for k, v in self.gia.items() if k in self.so}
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
