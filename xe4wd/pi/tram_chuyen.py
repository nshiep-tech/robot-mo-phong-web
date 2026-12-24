"""tram_chuyen.py – GIỮ ĐƯỜNG SÓNG: khi 1 xe khám phá đi mất sóng với tổ, 1 xe khác tự ra đứng giữa làm trạm chuyển tin.
NGUYỄN SỸ HIỆP – ICTU, ĐH Thái Nguyên.  Bật/tắt: GIU_SONG trong cau_hinh.py. Cùng ý với web/honhat-tram-chuyen.js.

Dùng lại nguyên cách đấu giá và nhường việc trùng của bay.py, chỉ thêm loại việc "tram":
  xin  : xe X đang khám phá mà im > MAT giây → xe mã nhỏ nhất còn sống và còn nối tổ mở đấu giá "ra đứng chỗ nghe thấy X lần cuối"
  chọn : giá = đường đi + pin × 0,02 (pin ÍT được ưu tiên vì đứng yên tốn ít); pin quá yếu, đang bận việc khác → không ra giá;
         luôn chừa ít nhất 2 xe không làm trạm
  thả  : X hết khám phá / tự nối được tổ mà không cần trạm / im quá lâu; trạm yếu pin; hết hạn → trả việc, đi dò tiếp
Mỗi nhịp sống mang thêm "nk" = những ai xe này nghe TRỰC TIẾP → mỗi xe tự vẽ được đường sóng của cả bầy.
KHÁC WEB: web biết trước lúc sóng sắp yếu (mô hình khoảng cách); xe thật chưa đo cường độ sóng nên chỉ cử trạm SAU khi mất."""
import math

PIN_MIN, HAN, IM, NGHI, CHUA = 30, 90, 25, 15, 2


class TramChuyen:
    def __init__(self, bay, dang_do, nhan, tha):
        """dang_do() → xe này có đang khám phá không · nhan(x, y): ra đứng tại đó · tha(): trả lại việc cũ"""
        self.B, self.dang_do, self._nhan, self._tha = bay, dang_do, nhan, tha
        self.lam = None                    # đang làm trạm cho ai: dict(cho, t, nghe, du)
        self.xin = {}                      # mã xe → lần cuối mở đấu giá cho nó
        bay.gia_tram, lam0 = self.gia, bay.lam
        def lam(m):
            if m.get("tram") is None: return lam0(m)
            t = bay.t(); self.lam = dict(cho=m["tram"], t=t, nghe=t, du=None); self._nhan(*m["dich"])
        bay.lam = lam

    def _khac(self): return {x: (tt, nh) for x, (tt, nh) in self.B.nghe.items() if x != self.B.ma and x != "to"}

    def noi_to(self, x, bo=None):
        """xe x có đường sóng về tổ không, nếu bỏ xe `bo` ra khỏi đường"""
        from bay import MAT
        t = self.B.t(); ke = {k: set(nh.get("nk", [])) for k, (tt, nh) in self.B.nghe.items() if t - tt < MAT}
        ke[self.B.ma] = set(self.B.nghe_thang()); xong, cho = set(), [x]
        while cho:
            u = cho.pop()
            if u == "to": return True
            if u in xong or u == bo: continue
            xong.add(u); cho += [v for v in ke if v not in xong and (v in ke.get(u, ()) or u in ke[v])] + (["to"] if "to" in ke.get(u, ()) else [])
        return False

    def gia(self, m):
        """giá nhận làm trạm; None = không tham gia"""
        B = self.B; ranh = 1 + sum(not nh.get("tr") for _, nh in self._khac().values())
        if self.lam or m["tram"] == B.ma or B.pin < PIN_MIN or (B.viec and not self.dang_do()) or ranh <= CHUA: return None
        return round(math.dist(m["dich"], B.vi_tri) + B.pin * 0.02, 2)

    def tick(self):
        from bay import MAT
        B, t = self.B, self.B.t(); B.them = dict(kp=int(self.dang_do()), tr=self.lam["cho"] + 1 if self.lam else 0); K = self._khac()
        if self.lam:
            T = self.lam; tt, nh = K.get(T["cho"], (-99, {}))
            if t - tt < MAT:
                T["nghe"] = t
                if self.noi_to(T["cho"], bo=B.ma): T["du"] = T["du"] or t
                else: T["du"] = None
            ly = ("đã nhường việc" if not B.viec else "pin yếu" if B.pin < PIN_MIN else "hết hạn" if t - T["t"] > HAN else "không nghe được nó quá lâu" if t - T["nghe"] > IM
                  else "nó hết khám phá" if t - tt < MAT and not nh.get("kp") else "nó tự nối được về tổ" if T["du"] and t - T["du"] > 4 else None)
            if ly: self.lam = None; B.xong_viec(); B.bao(f"📡 thôi làm trạm cho R{T['cho'] + 1} ({ly})"); self._tha()
            return
        S = B.song()
        if not B.to_song() or min(S) != B.ma: return
        for x, (tt, nh) in K.items():
            if x in S or t - tt > IM or not nh.get("kp") or t - self.xin.get(x, -99) < NGHI or any(n.get("tr") == x + 1 for y, (_, n) in K.items() if y in S): continue
            self.xin[x] = t; B.bao(f"📡 mất sóng R{x + 1} đang khám phá → đấu giá 1 trạm chuyển tin")
            B.tao("lenh", txt=f"làm trạm chuyển tin cho R{x + 1}", kieu="giao", den=[], goc=f"tram.{x}.{B.phien}.{int(t)}", dich=[nh["x"], nh["y"]], tram=x)
