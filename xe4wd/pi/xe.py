#!/usr/bin/env python3
"""CHƯƠNG TRÌNH CHÍNH TRÊN Pi 4 – xe SmartEdge-4WD (mục 13–20). NGUYỄN SỸ HIỆP – ICTU, ĐH Thái Nguyên.
Vòng 20 Hz:  ESP32 (encoder, IMU, ToF, pin) + LD06 → tự định vị → bản đồ → nhiệm vụ → tìm đường → bộ lái đã huấn luyện / thoát kẹt → ESP32
Mạng: UDP tới trạm (nhịp 2 Hz, bản đồ 5 s/lần, nhận lệnh có xác nhận). Chạy thử không phần cứng:  python3 xe.py --gia-lap
"""
import argparse, json, math, os, socket, sys, time, threading
import numpy as np
import cau_hinh as C
import giao_thuc as G
from ban_do import BanDo
from dinh_vi import DinhVi, goc
from bo_lai import BoLai
from thoat_ket import ThoatKet
from lenh import HieuLenh
import ky_lenh
from nhin import QuanLyNhin

MA_HT = G.MA


class Xe:
    def __init__(self, esp, lidar, ma=C.MA_XE, vi_tri=C.VI_TRI_DAU, ip_tram=C.IP_TRAM, cong_tram=C.CONG_TRAM, tep_ban_do=C.TEP_BAN_DO, ghi=print):
        self.esp, self.lidar, self.ma, self.ghi_ra = esp, lidar, ma, ghi
        self.nha = vi_tri; self.dv = DinhVi(*vi_tri, C)
        self.tep = tep_ban_do; self.bd = BanDo.nap(tep_ban_do) if tep_ban_do and os.path.exists(tep_ban_do) else BanDo(*C.KICH_THUOC, o=C.O_BAN_DO)
        self.lai = BoLai(C.THAM_SO_LAI); self.tk = ThoatKet(); self.hl = HieuLenh(os.path.join(os.path.dirname(tep_ban_do or "."), "dia_diem.json") if tep_ban_do else None)
        self.nv = dict(loai="cho"); self.dich = None; self.tLap = 0; self.trang_thai = "chờ lệnh"; self.ma_ht = "xong"
        self.khac = {}; self.giu = {}; self.pin = 100; self.tNhanLenh = -9; self.lenhCuoi = ""; self.nhat_ky = []; self.t0 = time.time()
        self.khoa = ky_lenh.doc_khoa(); self.kiem = ky_lenh.KiemLenh(self.khoa)          # chữ ký gói tin trạm ↔ xe
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); self.sock.setblocking(False); self.tram = (ip_tram, cong_tram); self.tTram = 0
        self.bay = None                                                                   # chế độ BẦY NGANG HÀNG (không trạm) – pi/bay.py
        if getattr(C, "CHE_DO", "tram") == "bay":
            from bay import Bay
            self.sbay = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); self.sbay.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1); self.sbay.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            self.sbay.bind(("", getattr(C, "CONG_BAY", 47100))); self.sbay.setblocking(False)
            dich_bc = (getattr(C, "BROADCAST_BAY", "10.47.0.255"), getattr(C, "CONG_BAY", 47100))
            self.bay = Bay(ma - 1 if ma >= 1 else ma, self.khoa, gui=lambda g: self._gui_bay(g, dich_bc), dong_ho=self.t, lam=self._bay_lam, bao=self.ghi,
                           khi_ban_do=lambda du, tu: None if self.cho_ve else self.bd.tron(du))
            self.tBdBay = -9; self.phienBdBay = -1; self.giuSong = None
            if C.GIU_SONG:
                from tram_chuyen import TramChuyen
                self.giuSong = TramChuyen(self.bay, lambda: self.nv["loai"] == "kham_pha", self._lam_tram, self._thoi_tram)
        self.nhin = QuanLyNhin(self.ghi)                                                   # YOLO bật/tắt có điều kiện (mặc định TẮT) – pi/nhin.py
        self.khung = None                                                                  # [rộng, cao] nhà giả lập → trang web giữ khung nhìn cả nhà
        self.cho_ve = False                                                                # True sau "phiên mới": chưa vẽ bản đồ tới lệnh đi đầu tiên
        self.conMin = 0.0; self.tCon = 0.0; self.nKT = 0
        self.tBD = 0; self.tGuiBD = 0; self.tNhip = 0; self.tHT = 0; self.tKhop = 0; self.v = self.w = 0.0; self.dung_khan = False; self.L = np.full(12, C.RMAX)

    # ------------------------------------------------ tiện ích
    def t(self): return time.time() - self.t0
    def ghi(self, s): self.nhat_ky.append((round(self.t(), 1), s)); self.nhat_ky = self.nhat_ky[-50:]; self.ghi_ra(f"[R{self.ma} {(self.bay.gio_chung() if self.bay else self.t()):6.1f}] {s}")   # chế độ bầy: giờ chung → ghép được nhật ký các xe

    def giao(self, dich, ly, doi=True, im=False):
        """Tìm đường từ vị trí ước lượng tới dich; xe khác & chỗ vừa kẹt là vật cản tạm."""
        p = self.bd.tim_duong((self.dv.x, self.dv.y), dich, xe_khac=[(q["x"], q["y"]) for q in self.khac.values()], tranh=[(a, b) for a, b, _ in self.tk.tranh], ban_kinh=C.BAN_KINH_XE)
        if not p:
            if not im: self.ghi(f"⚠ không tìm được đường tới ({dich[0]:.1f}, {dich[1]:.1f})")
            self.lai.duong = None; return False
        if doi or self.dich is None or math.hypot(dich[0] - self.dich[0], dich[1] - self.dich[1]) > 0.05: self.tk.doi_dich(self.t())
        tt, dm = self.lai.tTien, self.lai.dMin; self.lai.giao(p, dich, self.t())
        if not doi: self.lai.tTien, self.lai.dMin = tt, dm          # tìm đường lại định kỳ KHÔNG xoá đồng hồ tiến triển (lỗi đã sửa ở mô phỏng)
        con = self.con_lai(); moi = doi or self.dich is None or math.hypot(dich[0] - self.dich[0], dich[1] - self.dich[1]) > 0.05
        if moi or con > getattr(self, "conMin", 0) + 0.3: self.conMin = con; self.tCon = self.t(); self.nKT = 0   # đích mới / phải đi vòng xa hơn → đo lại
        self.dich = dich; self.tLap = self.t(); self.trang_thai = ly; return True

    # ------------------------------------------------ nhiệm vụ
    def nhan_lenh(self, L):
        """L: dict từ trạm hoặc từ HieuLenh. Trả câu trả lời ngắn."""
        loai = L.get("loai")
        if loai != "ban_do_chung": self.tNhanLenh = self.t(); self.lenhCuoi = L.get("txt", loai)
        if loai == "chu": L = self.hl.hieu(L["txt"]); loai = L["loai"]
        if loai == "dung": self.nv = dict(loai="cho"); self.lai.duong = None; self.trang_thai = "dừng"; return "đã dừng"
        if loai == "dung_khan": self.dung_khan = True; self.lai.duong = None; self.trang_thai = "DỪNG KHẨN"; self.nv = dict(loai="cho"); return "DỪNG KHẨN"
        if loai == "tiep_tuc": self.dung_khan = False; self.nv = dict(loai="cho"); self.lai.duong = None; self.trang_thai = "chờ lệnh"; return "đã mở khoá dừng khẩn, chờ lệnh"
        if self.dung_khan and loai in ("tram", "diem", "kham_pha", "tuan_tra", "thoat_ket"): return "⛔ KHÔNG đi: đang DỪNG KHẨN – bấm “Mở khoá” trước"
        if loai == "phien_moi": return self.phien_moi()
        if loai == "nhin": return self.nhin.dat_che_do(L.get("che_do", "tat"))
        if self.cho_ve and loai in ("tram", "diem", "kham_pha", "tuan_tra", "thoat_ket"):          # lệnh đi đầu tiên của phiên → vẽ ngay 1 lượt để có chỗ tìm đường
            self.cho_ve = False
            if not self.lidar.mat_tin_hieu(): self.ve_ban_do()
        if loai == "tram": self.nv = dict(loai="tram"); return "về trạm" if self.giao(self.nha[:2], "về trạm") else "không có đường về trạm"
        if loai == "diem": self.nv = dict(loai="diem", x=L["x"], y=L["y"], ten=L.get("ten")); return f"tới {L.get('ten') or ''}" if self.giao((L["x"], L["y"]), "đang đi") else "không có đường"
        if loai == "kham_pha":
            if L.get("moi"): self.bd = BanDo(*C.KICH_THUOC, o=C.O_BAN_DO); self.ghi("🗺 Vẽ lại bản đồ từ đầu")
            self.nv = dict(loai="kham_pha", t0=self.t(), ls=[], tGiao=-9, het=0); return "bắt đầu khám phá"
        if loai == "tuan_tra":
            ds = L.get("diem") or [v for v in self.hl.diem.values()]
            if not ds: return "chưa có điểm tuần tra (lưu điểm trước)"
            self.nv = dict(loai="tuan_tra", ds=ds, k=0); return "tuần tra"
        if loai == "luu_diem": self.hl.luu_diem(L["ten"], round(self.dv.x, 2), round(self.dv.y, 2)); return f"đã lưu điểm {L['ten']}"
        if loai == "thoat_ket": self.tk.bat_dau(self.dv.x, self.dv.y, self.dv.yaw, self.L, self.t(), "người vận hành yêu cầu"); return "ưu tiên thoát kẹt"
        if loai == "ban_do_chung" and self.cho_ve: return "phiên mới – bỏ qua bản đồ cũ"
        if loai == "ban_do_chung" and L.get("du"):
            try: self.bd.tron(L["du"]); return "đã trộn bản đồ chung"
            except Exception as e: return f"bản đồ chung lỗi: {e}"
        return "chưa hiểu lệnh"

    def tick_nhiem_vu(self):
        t = self.t(); nv = self.nv
        # pin: đủ về trạm? (% cần ≈ quãng đường × %/m + dự phòng)
        can = math.hypot(self.dv.x - self.nha[0], self.dv.y - self.nha[1]) * 1.4 * C.PIN_PHAN_TRAM_M * 100 + C.PIN_DU_PHONG
        if nv["loai"] not in ("tram", "sac") and self.pin < can + 5: self.ghi(f"🔋 pin {self.pin:.0f} % – cần ~{can:.0f} % để về → tự về sạc"); self.nv = dict(loai="tram", sac=True); self.giao(self.nha[:2], "về sạc")
        if nv["loai"] == "kham_pha" and not self.lai.duong and t - nv["tGiao"] > 1.5:
            nv["tGiao"] = t; muc_khac = [q.get("muc") for q in self.khac.values() if q.get("muc")]
            thu = 0; nv.setdefault("bo", [])
            for d, x, y in self.bd.bien((self.dv.x, self.dv.y)):
                if any(math.hypot(x - m[0], y - m[1]) < 1.0 for m in muc_khac): continue      # xe khác đã nhận vùng này
                if any(math.hypot(x - a, y - b) < 0.4 for a, b in nv["ls"][-20:] + nv["bo"]): continue    # biên vừa tới / không tới được
                if self.giao((x, y), "tới biên", im=True): nv["ls"].append((x, y)); nv["het"] = 0; break
                nv["bo"].append((x, y)); thu += 1
                if thu >= 6: break                                                         # mỗi lượt thử tối đa 6 biên (A* tốn thời gian trên Pi)
            else:
                nv["het"] += 1
                if nv["het"] >= 3: self.ghi(f"🏁 Khám phá xong sau {t - nv['t0']:.0f} s – {self.bd.phan_tram():.0f} % vùng đã biết. Lưu bản đồ, về trạm."); self.luu_ban_do(); self.nv = dict(loai="tram"); self.giao(self.nha[:2], "về trạm")
            if t - nv["t0"] > 900: self.ghi("⏱ Hết 15 phút khám phá"); self.luu_ban_do(); self.nv = dict(loai="tram"); self.giao(self.nha[:2], "về trạm")
        if nv["loai"] == "tuan_tra" and not self.lai.duong:
            p = nv["ds"][nv["k"] % len(nv["ds"])]; nv["k"] += 1; self.giao(tuple(p), "tuần tra")

    def phien_moi(self):
        """PHIÊN CHẠY MỚI: dừng xe, XOÁ HẲN bản đồ (cả trong RAM lẫn tệp đã lưu) và mọi trạng thái. Bản đồ để TRỐNG tới khi có lệnh đi đầu tiên
        (lidar vẫn đo để tránh vật, chỉ không vẽ). Thân giả lập được đưa về trạm; xe thật giữ nguyên chỗ đứng. Các điểm đã lưu (bếp…) vẫn còn."""
        self.nv = dict(loai="cho"); self.lai.duong = None; self.dich = None; self.dung_khan = False; self.tk = ThoatKet()
        self.trang_thai = "chờ lệnh"; self.ma_ht = "xong"; self.khac = {}; self.nhat_ky = []
        for tep in (self.tep, self.tep + ".cu") if self.tep else ():
            try: os.remove(tep)
            except FileNotFoundError: pass
            except OSError as e: self.ghi(f"không xoá được {tep}: {e}")
        if hasattr(self.esp, "ve_dau"): self.esp.ve_dau(); self.dv = DinhVi(*self.nha, C)
        self.bd = BanDo(*C.KICH_THUOC, o=C.O_BAN_DO); self.cho_ve = True; self.tNhip = self.tGuiBD = 0; self.tBD = -1
        self.ghi("🆕 Phiên mới – bản đồ trống, chờ lệnh đi"); return "phiên mới: đã xoá hết bản đồ, chờ lệnh đi"

    def ve_ban_do(self):
        """Khớp lidar rồi vẽ một lượt quét vào bản đồ."""
        a, d = self.lidar.quet.diem()
        if self.bd.chiem().sum() > 50: self.dv.khop(self.bd, a, d)
        self.bd.cap_nhat(self.dv.x + C.LIDAR_DX * math.cos(self.dv.yaw), self.dv.y + C.LIDAR_DX * math.sin(self.dv.yaw), self.dv.yaw, a, d, C.RMAX)

    def luu_ban_do(self):
        try:
            if self.tep: os.makedirs(os.path.dirname(self.tep), exist_ok=True); self.bd.luu(self.tep)
        except Exception as e: self.ghi(f"không lưu được bản đồ: {e}")

    # ------------------------------------------------ mạng (UDP tới trạm)
    def mang(self):
        t = self.t()
        try:
            while True:
                b, _ = self.sock.recvfrom(65535); m = json.loads(b.decode())
                kq, ly = self.kiem.xet(m)
                if kq == "bo": self.ghi(f"🛡 Từ chối gói {m.get('t')} “{m.get('txt', m.get('loai', ''))}”: {ly}"); continue
                if kq == "ack": self._gui(dict(t="ack", id=self.ma, so=m.get("so"), tra_loi="đã nhận trước đó")); continue
                self.tTram = t
                if m.get("t") == "bay": self.khac = {q["id"]: q for q in m["xe"] if q["id"] != self.ma}
                elif m.get("t") == "lenh" and m.get("cho") in (None, 0, self.ma):
                    tl = self.nhan_lenh(m)
                    if m.get("so") is not None: self._gui(dict(t="ack", id=self.ma, so=m.get("so"), tra_loi=tl)); self.ghi(f"📬 lệnh “{m.get('txt', m.get('loai'))}” → {tl}")
        except (BlockingIOError, OSError): pass
        except Exception as e: self.ghi(f"gói lỗi: {e}")
        if t - self.tNhip >= 0.5:
            self.tNhip = t; d = self.lai.duong[self.lai.k:self.lai.k + 12] if self.lai.duong else None
            try: self.nhin.cap_nhat(self.pin, self.nv["loai"], bool(self.lai.duong)); nhin = self.nhin.tt()
            except Exception as e: nhin = dict(che="tat", chay=False, ly=f"lỗi: {e}", loi="", fps=0, vat=[])
            self._gui(dict(t="nhip", id=self.ma, x=round(self.dv.x, 3), y=round(self.dv.y, 3), yaw=round(self.dv.yaw, 3), pin=round(self.pin), tt=self.trang_thai, ma=self.ma_ht,
                           dich=self.dich, duong=d, lid=[round(float(v), 2) for v in self.L], muc=self.dich if self.nv["loai"] == "kham_pha" else None,
                           ket=bool(self.tk.ket), cung=self.tk.cung, loi=(self.esp.tt or {}).get("loi", 0), khop=round(self.dv.diem_khop, 4), pct=round(self.bd.phan_tram(), 1), nhin=nhin, dk=self.dung_khan, khung=self.khung))
        if t - self.tGuiBD >= 5 and self.bd.phien != self.tBD: self.tGuiBD = t; self.tBD = self.bd.phien; self._gui(dict(t="ban_do", id=self.ma, o=self.bd.o, x0=self.bd.x0, y0=self.bd.y0, nx=self.bd.nx, ny=self.bd.ny, du=self.bd.nen()))

    # ------------------------------------------------ bầy ngang hàng
    def _gui_bay(self, g, dich):
        try: self.sbay.sendto(g, dich)
        except OSError: pass

    def _lam_tram(self, x, y):
        self.nvTruoc = self.nv if self.nv["loai"] == "kham_pha" else None; self.nv = dict(loai="chuyen_tin")
        if not self.giao((x, y), "ra làm trạm chuyển tin"): self.giuSong.lam = None; self.bay.xong_viec(); self._thoi_tram()

    def _thoi_tram(self):
        if self.nv["loai"] == "chuyen_tin": self.lai.duong = None; self.nv = self.nvTruoc or dict(loai="cho"); self.trang_thai = "khám phá tiếp" if self.nvTruoc else "chờ lệnh"

    def _bay_lam(self, m):
        if m.get("loai") == "dung": return self.nhan_lenh(dict(loai="dung"))
        return self.nhan_lenh(dict(loai="chu", txt=m.get("txt", "")))

    def mang_bay(self):
        try:
            while True: b, _ = self.sbay.recvfrom(65535); self.bay.nhan(b)
        except (BlockingIOError, OSError): pass
        B = self.bay; B.vi_tri = (self.dv.x, self.dv.y); B.pin = self.pin; B.ban = bool(self.lai.duong)
        if self.giuSong:
            if self.giuSong.lam and self.nv["loai"] != "chuyen_tin": self.giuSong.lam = None; B.xong_viec()     # người ra lệnh khác hoặc pin yếu phải về
            self.giuSong.tick()
        B.tick()
        if B.t() - self.tBdBay >= getattr(C, "CHU_KY_BAN_DO_BAY", 5) and self.bd.phien != self.phienBdBay:     # chia bản đồ cho bầy (5 s/lần nếu có thay đổi)
            self.tBdBay = B.t(); self.phienBdBay = self.bd.phien; du = self.bd.nen()
            if len(du) < 60000: B.gui_ban_do(du)                                       # 1 gói UDP tối đa ~64 KB (thường 1–15 KB)
            else: self.ghi("⚠ Bản đồ nén quá lớn cho 1 gói UDP – bỏ lượt chia này")
        t = B.t(); self.khac = {x: dict(id=x, x=nh.get("x", 0), y=nh.get("y", 0)) for x, (tt, nh) in B.nghe.items() if x != B.ma and t - tt < 3 and nh}
        # LUẬT KIẾN (như web + ARGoS): lạc tổ ≥ lac_to_s mà giữ nhiều phần bản đồ mới → tạm về tổ báo tin, nối lại thì khám phá tiếp
        TS = getattr(self, "_ts", None)
        if TS is None:
            try: TS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "bay_thong_so.json"), encoding="utf-8"))
            except Exception: TS = dict(lac_to_s=8, tin_moi_o=250)
            self._ts = TS; self.tLacTo = None; self.ptNoiTo = self.bd.phan_tram(); self.veToBao = False; self.tVeXong = -99
        if B.to_song():
            self.tLacTo = None; self.ptNoiTo = self.bd.phan_tram()
            if self.veToBao and self.nv["loai"] == "tram": self.veToBao = False; self.tVeXong = t; self.nhan_lenh(dict(loai="kham_pha")); self.ghi("🐜 Về tới vùng sóng của tổ – đã báo tin, khám phá tiếp")
        elif self.nv["loai"] == "kham_pha" and "to" in B.nghe:         # chỉ áp dụng khi đã từng có điện thoại ở tổ
            if self.tLacTo is None: self.tLacTo = t
            dt_lac = t - self.tLacTo; dien = C.KICH_THUOC[0] * C.KICH_THUOC[1]
            moi_m2 = max(0.0, self.bd.phan_tram() - self.ptNoiTo) / 100 * dien
            nguong = max(TS["tin_moi_o"] * 0.01, TS.get("tin_moi_ti_le", 0.03) * self.bd.phan_tram() / 100 * dien)   # ≥2,5 m², sân rộng thì đòi nhiều hơn
            if dt_lac >= TS["lac_to_s"] and t - self.tVeXong >= TS.get("nghi_sau_ve_s", 30) and (moi_m2 >= nguong or (moi_m2 >= nguong / 10 and dt_lac >= 4 * TS["lac_to_s"])):
                self.veToBao = True; self.nhan_lenh(dict(loai="tram")); self.ghi(f"🐜 Lạc tổ {dt_lac:.0f} s, giữ {moi_m2:.1f} m² bản đồ mới → về tổ báo tin")
        if self.lai.duong and not B.song() - {B.ma} and t - self.tNhanLenh > getattr(C, "MAT_BAY_DUNG", 60):
            self.nhan_lenh(dict(loai="tram")); self.ghi("📵 Mất liên lạc cả bầy quá lâu → về tổ")

    def _gui(self, m):
        try: self.sock.sendto(json.dumps(ky_lenh.ky(m, self.khoa), ensure_ascii=False).encode(), self.tram)
        except OSError: pass

    # ------------------------------------------------ một nhịp 20 Hz
    def buoc(self):
        t = self.t(); tt = self.esp.tt
        if tt is None or self.esp.mat_ket_noi(): self.trang_thai = "mất ESP32"; return
        self.dv.du_doan(tt["xung"], tt["yaw"] if not (tt["loi"] & G.L_IMU) else None, 1.0 / C.TAN_SO)
        self.pin = max(0.0, min(100.0, (tt["pin_mv"] - C.PIN_CAN_MV) / (C.PIN_DAY_MV - C.PIN_CAN_MV) * 100))
        mat_lidar = self.lidar.mat_tin_hieu(); self.L = np.full(12, C.RMAX) if mat_lidar else self.lidar.quet.quat12()
        if mat_lidar:                                                      # chỉ còn ToF trước (giống chế độ hỏng lidar của mô phỏng)
            f = [d for d in tt["tof"][:2] if d]; self.L[0] = min(f) + 0.05 if f else C.RMAX; self.lai.vcap = 0.1
        else: self.lai.vcap = 9
        if not mat_lidar and not self.cho_ve and t - self.tKhop >= 0.2:                        # 5 Hz: khớp lidar rồi vẽ bản đồ
            self.tKhop = t; self.ve_ban_do()
        # ToF trước thấy vật gần mà lidar ở hướng đó không thấy (vật thấp: gờ, chân bàn, đồ chơi) → ghi vào lớp vật thấp của bản đồ
        for k, lat in ((0, 0.04), (1, -0.04)):
            d = tt["tof"][k]
            if d and not self.cho_ve and 0.03 < d < 0.4 and self.L[0] > d + 0.15:
                cx = self.dv.x + (0.09 + d) * math.cos(self.dv.yaw) - lat * math.sin(self.dv.yaw); cy = self.dv.y + (0.09 + d) * math.sin(self.dv.yaw) + lat * math.cos(self.dv.yaw); self.bd.them_thap(cx, cy)
        (self.mang_bay() if self.bay else self.mang()); self.tick_nhiem_vu()
        v = w = 0.0
        # ---- thoát kẹt (ưu tiên trên mọi nhiệm vụ)
        dk = self.lai.duong[self.lai.k] if self.lai.duong else self.dich
        ly = self.tk.phai_thoat(self.dv.x, self.dv.y, t, bool(self.lai.duong) and not self.dung_khan, bool(self.dich) and math.hypot(self.dich[0] - self.dv.x, self.dich[1] - self.dv.y) < 0.5)
        if ly and self.tk.bat_dau(self.dv.x, self.dv.y, self.dv.yaw, self.L, t, ly) == "cung": self.ghi("⛔ KẸT CỨNG – dừng, cần người hỗ trợ (tự thử lại sau 20 s)")
        elif ly: self.ghi(f"⛔ kẹt ({ly}) → ưu tiên thoát")
        th = self.tk.buoc(self.dv.x, self.dv.y, self.dv.yaw, self.L, t, dk)
        if th == "xong":
            self.ghi("✅ thoát xong → tìm đường mới, tránh chỗ kẹt 25 s")
            if self.dich: self.giao(self.dich, self.trang_thai, doi=False)
        elif th is not None: v, w = th; self.trang_thai = "KẸT CỨNG" if self.tk.cung else "thoát kẹt"
        else:
            # ---- nhường xe ưu tiên hơn (số nhỏ) ngay phía trước 0,6 m – giống mô phỏng
            chan = None
            for q in self.khac.values():
                dx, dy = q["x"] - self.dv.x, q["y"] - self.dv.y
                if (q["id"] < self.ma or q.get("ket")) and math.hypot(dx, dy) < 0.6 and abs(goc(math.atan2(dy, dx) - self.dv.yaw)) < 1.2 and q.get("duong"): chan = q
            if self.lai.duong and not chan:
                con = self.con_lai()
                if con < self.conMin - 0.1: self.conMin = con; self.tCon = t; self.nKT = 0
                if t - self.tCon > 6: self.khong_tien(t)
                elif t - self.tLap > 3: self.giao(self.dich, self.trang_thai, doi=False)
            v, w, kq = (0.0, 0.0, "cho") if chan else self.lai.buoc(self.dv.x, self.dv.y, self.dv.yaw, self.L, t)
            if chan: self.trang_thai = f"nhường R{chan['id']}"
            if kq == "toi":
                self.ghi(f"✓ tới nơi ({self.dich[0]:.1f}, {self.dich[1]:.1f})"); self.trang_thai = "xong"
                if self.nv["loai"] in ("diem", "tram"): self.nv = dict(loai="sac" if self.nv.get("sac") else "cho")
        if self.dung_khan or (tt["loi"] & G.L_DUNG_KHAN): v = w = 0.0
        self.v, self.w = v, w; self.esp.lenh(v, w, not self.dung_khan)
        if t - self.tHT >= 0.2: self.tHT = t; self.hien_thi(tt)

    def con_lai(self):
        """Quãng đường còn lại theo đường đang đi (m). Thước đo tiến triển không bị đặt lại mỗi lần tìm đường lại
        (bộ lái tính 'tiến' khi qua điểm đầu của đường mới – điểm này nằm ngay dưới xe nên lần nào tìm lại cũng 'tiến')."""
        d = self.lai.duong
        if not d: return 0.0
        p = [(self.dv.x, self.dv.y)] + d[self.lai.k:]
        return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:]))

    def khong_tien(self, t):
        """6 s không tiến gần đích. Lần 1: tìm đường lại. Lần 2 liên tiếp cùng đích (12 s): bỏ đích thay vì lặp mãi.
        Lỗi đã sửa 02/01/2027: biên khám phá nằm sát/trong đồ đạc chưa thấy hết → xe tì vào góc vật, trong vòng 0,5 m quanh đích
        bộ phát hiện kẹt tắt (tránh báo nhầm khi giảm tốc) → lặp 'tìm đường lại' mỗi nhịp, kẹt tới hết giờ."""
        self.nKT += 1
        gan = math.hypot(self.dich[0] - self.dv.x, self.dich[1] - self.dv.y) < 0.5
        if self.nKT < 2: self.ghi("↻ 6 s không tiến → tìm đường lại"); self.giao(self.dich, self.trang_thai, doi=False)
        elif self.nv["loai"] == "kham_pha":
            self.nv.setdefault("bo", []).append(tuple(self.dich)); self.lai.duong = None; self.nKT = 0
            self.ghi(f"⚠ bỏ biên ({self.dich[0]:.1f}, {self.dich[1]:.1f}): 12 s không tới được → chọn biên khác")
        elif gan:
            self.lai.duong = None; self.nKT = 0; self.trang_thai = "xong"; self.ghi(f"✓ tới sát nhất được, cách đích {math.hypot(self.dich[0] - self.dv.x, self.dich[1] - self.dv.y)*100:.0f} cm (vướng vật)")
            if self.nv["loai"] in ("diem", "tram"): self.nv = dict(loai="sac" if self.nv.get("sac") else "cho")
        else:
            self.nKT = 0; self.tk.bat_dau(self.dv.x, self.dv.y, self.dv.yaw, self.L, t, "12 s không tiến"); self.ghi("⛔ kẹt (12 s không tiến) → ưu tiên thoát")
        self.tCon = t                                                     # đếm lại 6 s (trước đây không đặt lại → tìm đường lại MỖI nhịp)

    def hien_thi(self, tt):
        t = self.t(); s = self.trang_thai; huong = 0
        if self.tk.cung: ma, d1, d2 = "ket", "⛔ KẸT CỨNG", "cần người hỗ trợ"
        elif self.tk.pha: ma, d1, d2 = "ket", "⛔ THOÁT KẸT", f"lần {self.tk.ket['lan'] if self.tk.ket else 1}"
        elif tt["loi"] & ~(G.L_TOF_PHANH | G.L_PIN_YEU): ma, d1, d2 = "loi", "⚠ LỖI", f"mã {tt['loi']:#04x}"
        elif t - self.tNhanLenh < 1.6: ma, d1, d2 = "nhan", "✓ ĐÃ NHẬN LỆNH", self.lenhCuoi[:24]
        elif self.nv["loai"] == "sac": ma, d1, d2 = "sac", f"⚡ SẠC {self.pin:.0f}%", "đầy thì quay lại việc"
        elif self.lai.duong:
            p = self.lai.duong[self.lai.k]; huong = int(round(-goc(math.atan2(p[1] - self.dv.y, p[0] - self.dv.x) - self.dv.yaw) / (2 * math.pi) * 12)) % 12
            ma = "mua" if self.nv["loai"] == "kham_pha" else "vesac" if self.nv.get("sac") else "cho" if s.startswith("nhường") else "di"
            d1 = {"mua": "🗺 KHÁM PHÁ", "vesac": f"PIN YẾU {self.pin:.0f}%", "cho": "⏸ NHƯỜNG ĐƯỜNG", "di": "▶ ĐANG ĐI"}[ma]
            d2 = f"còn {sum(math.hypot(b[0]-a[0], b[1]-a[1]) for a, b in zip([(self.dv.x, self.dv.y)] + self.lai.duong[self.lai.k:], self.lai.duong[self.lai.k:])):.1f} m".replace(".", ",")
        else: ma, d1, d2 = "xong", "● SẴN SÀNG" if s != "xong" else "✔ ĐÃ TỚI", "chờ lệnh"
        self.ma_ht = ma; song = 0 if self.t() - self.tTram > 3 else 1
        self.esp.hien(MA_HT[ma], huong, self.pin, song, d1, d2)


def main():
    ap = argparse.ArgumentParser(description="Xe SmartEdge-4WD – NGUYỄN SỸ HIỆP, ICTU"); ap.add_argument("--gia-lap", action="store_true", help="chạy không phần cứng (thế giới 2D giả lập)")
    ap.add_argument("--nha", choices=("nho", "lon"), default="lon", help="nhà giả lập: nho 8×6 m, lon 16×12 m"); ap.add_argument("--ma", type=int, default=C.MA_XE); ap.add_argument("--tram", default=C.IP_TRAM); a = ap.parse_args()
    if a.gia_lap:
        from gia_lap import TheGioi, NHA, NHA_LON; tg = TheGioi(NHA if a.nha == "nho" else NHA_LON); esp, lid = tg.them_xe(a.ma, C.VI_TRI_DAU); tg.chay_nen(); tep = "/tmp/xe4wd/ban_do.npz"
    else:
        from esp32 import Esp32; from ld06 import LD06
        esp = Esp32(C.CONG_ESP32, C.BAUD_ESP32, a.ma); lid = LD06(C.CONG_LIDAR, C.BAUD_LIDAR, C.GOC_LIDAR_0, C.RMAX); tep = C.TEP_BAN_DO
    xe = Xe(esp, lid, ma=a.ma, ip_tram=a.tram, tep_ban_do=tep); xe.nhin.gia = a.gia_lap; xe.khung = ([8, 6] if a.nha == "nho" else [16, 12]) if a.gia_lap else None; xe.ghi(f"R{a.ma} khởi động – chờ ESP32 & lidar")
    from esp32 import dong_bo
    t = time.time()
    while esp.tt is None and time.time() - t < 5: time.sleep(0.05)
    if esp.tt is not None: dong_bo(esp, C, xe.ghi)                  # pi/cau_hinh.py → ESP32 (+ lưu NVS nếu khác)
    chu_ky = 1.0 / C.TAN_SO
    while True:
        t0 = time.time()
        try: xe.buoc()
        except Exception as e: xe.esp.lenh(0, 0, False); xe.ghi(f"LỖI vòng điều khiển: {e!r}"); time.sleep(0.5)
        time.sleep(max(0.0, chu_ky - (time.time() - t0)))


if __name__ == "__main__": main()
