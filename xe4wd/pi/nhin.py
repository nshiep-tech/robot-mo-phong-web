"""MODULE NHÌN (YOLO bật/tắt có điều kiện) – NGUYỄN SỸ HIỆP, ICTU.
Chạy YOLO trong MỘT TIẾN TRÌNH RIÊNG (nhin_tien_trinh.py) để: lỗi/treo YOLO không làm hỏng bộ lái; tắt là trả hết RAM + CPU; ưu tiên thấp (nice) và giới hạn số nhân.
Mặc định TẮT. Ba chế độ:  "tat" · "tay" (người bật; vẫn bị ngắt an toàn khi nóng/pin yếu) · "tu_dong" (chỉ chạy khi xe đứng chờ, đủ pin, không nóng).
Không đụng vào bộ lái: xe.py chỉ gọi cap_nhat() 2 lần/giây và nhan_lenh(); thiếu cấu hình thì dùng giá trị mặc định ở dưới."""
import atexit, json, os, signal, socket, subprocess, sys, time
import cau_hinh as C

QUI = os.path.dirname(os.path.abspath(__file__))
def cfg(ten, mac_dinh): return getattr(C, ten, mac_dinh)


class QuanLyNhin:
    def __init__(self, ghi=print, doc_nhiet=None, gia=False):
        self.ghi = ghi; self.gia = gia; self.che = cfg("NHIN_CHE_DO_DAU", "tat"); self.p = None; self.cu = []; self.dung_gia = False; self.ly = "tắt"; self.tDoi = -99; self.tYen = None
        self.kq = dict(vat=[], fps=0.0, tuoi=None); self.tKq = 0; self.loi = ""
        self.doc_nhiet = doc_nhiet or self._nhiet_cpu; self.nong = False
        self.cong = cfg("NHIN_CONG", 47200)
        self.sk = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); self.sk.setblocking(False)
        try: self.sk.bind(("127.0.0.1", self.cong))
        except OSError as e: self.sk = None; self.loi = f"không mở được cổng {self.cong}: {e}"; self.ghi(f"👁 {self.loi}")
        atexit.register(self.dung)

    # ---------------- tiện ích
    @staticmethod
    def _nhiet_cpu():
        try: return int(open("/sys/class/thermal/thermal_zone0/temp").read()) / 1000.0
        except Exception: return None

    def chay(self): return self.p is not None and self.p.poll() is None

    def dat_che_do(self, che):
        if che not in ("tat", "tay", "tu_dong"): return "chế độ nhìn không hợp lệ"
        self.che = che; self.tDoi = -99          # bỏ giãn cách để áp dụng ngay
        if che == "tat": self._tat("người tắt")
        self.ghi(f"👁 Chế độ nhìn: {che}"); return f"nhìn: {che}"

    # ---------------- bật/tắt tiến trình
    def _bat(self):
        if self.chay(): return
        py = cfg("NHIN_PYTHON", None) or os.path.expanduser("~/yolo-env/bin/python")        # môi trường riêng do cai_yolo.sh tạo (không sửa cau_hinh.py để git pull không xung đột)
        co_that = os.path.exists(py)
        if not co_that: py = sys.executable
        cmd = [py, os.path.join(QUI, "nhin_tien_trinh.py"), "--cam", str(cfg("NHIN_CAM", 0)), "--model", cfg("NHIN_MODEL", "yolo11n.pt"), "--imgsz", str(cfg("NHIN_IMGSZ", 320)),
               "--fps", str(cfg("NHIN_FPS", 2)), "--cong", str(self.cong), "--conf", str(cfg("NHIN_CONF", 0.4))]
        self.dung_gia = self.gia and not co_that                              # xe giả lập trên máy CHƯA cài YOLO → bộ nhận dạng giả; đã cài → camera thật
        if self.dung_gia: cmd.append("--gia")
        env = dict(os.environ, OMP_NUM_THREADS=str(cfg("NHIN_NHAN", 2)), OPENBLAS_NUM_THREADS="1", MKL_NUM_THREADS="1")
        try:
            self.p = subprocess.Popen(cmd, env=env, cwd=QUI, stdout=subprocess.DEVNULL, stderr=open("/tmp/nhin.log", "ab"), preexec_fn=lambda: os.nice(cfg("NHIN_NICE", 10)))
            self.tDoi = time.time(); self.loi = ""; self.ghi("👁 Bật YOLO (tiến trình riêng, ưu tiên thấp)")
        except Exception as e: self.p = None; self.loi = f"không bật được: {e}"; self.ghi(f"👁 {self.loi}")

    def _tat(self, ly):
        if self.p is not None:
            if self.p.poll() is None:
                try: self.p.terminate()
                except Exception: pass
                self.cu.append((self.p, time.time()))                          # KHÔNG chờ ở đây (vòng lái 20 Hz); _don() dọn sau
                self.ghi(f"👁 Tắt YOLO – {ly}")
            self.p = None; self.tDoi = time.time()
        self.kq = dict(vat=[], fps=0.0, tuoi=None)
    def _don(self):
        for p, t in list(self.cu):
            if p.poll() is not None: self.cu.remove((p, t))
            elif time.time() - t > 3: p.kill()
    def dung(self):
        self._tat("thoát chương trình")
        for p, _ in self.cu:
            try: p.wait(timeout=2)
            except Exception: p.kill()

    # ---------------- gọi 2 lần/giây từ xe.py
    def cap_nhat(self, pin, nv_loai, dang_di):
        t = time.time(); self._doc(); self._don()
        if self.p is not None and self.p.poll() is not None:                 # chết bất ngờ
            self.loi = f"YOLO dừng (mã {self.p.returncode}) – xem /tmp/nhin.log"; self.ghi(f"👁 {self.loi}"); self.p = None; self.che = "tat"; self.kq = dict(vat=[], fps=0.0, tuoi=None)
        nhiet = self.doc_nhiet()
        if nhiet is not None:                                                # ngắt an toàn có trễ: nóng ≥ 75 °C tắt, nguội < 68 °C mới cho chạy lại
            if nhiet >= cfg("NHIN_NHIET_CAT", 75): self.nong = True
            elif nhiet < cfg("NHIN_NHIET_LAI", 68): self.nong = False
        muon = False
        if self.che == "tat": self.ly = "tắt"
        elif self.nong: self.ly = f"quá nóng ({nhiet:.0f} °C)"
        elif pin < cfg("NHIN_PIN_MIN", 30): self.ly = f"pin yếu ({pin:.0f} %)"
        elif self.che == "tay": muon = True; self.ly = "bật tay"
        else:                                                                # tu_dong: chỉ khi xe đứng chờ ≥ 2 s
            if dang_di or nv_loai != "cho": self.tYen = None; self.ly = "xe đang chạy → nghỉ"
            else:
                if self.tYen is None: self.tYen = t
                if t - self.tYen >= cfg("NHIN_DOI_YEN", 2.0): muon = True; self.ly = "xe đứng chờ"
                else: self.ly = "chờ xe đứng yên"
        if muon and not self.chay() and not self.cu and t - self.tDoi >= cfg("NHIN_GIAN_CACH", 5): self._bat()
        elif not muon and self.chay() and (self.che == "tat" or self.nong or pin < cfg("NHIN_PIN_MIN", 30) or t - self.tDoi >= cfg("NHIN_GIAN_CACH", 5)):
            self._tat(self.ly)

    def _doc(self):
        if self.sk is None: return
        try:
            while True:
                m = json.loads(self.sk.recvfrom(65535)[0].decode())
                if m.get("t") == "nhin": self.kq = dict(vat=m.get("vat", [])[:8], fps=m.get("fps", 0.0), tuoi=None); self.tKq = time.time()
                elif m.get("t") == "nhin_loi": self.loi = m.get("loi", ""); self.ghi(f"👁 {self.loi}")
        except (BlockingIOError, OSError): pass
        except Exception: pass

    def tt(self):
        """Gói nhỏ gửi kèm nhịp xe → hiện trên điện thoại."""
        t = time.time()
        return dict(che=self.che, chay=self.chay(), gia=self.dung_gia, ly=self.ly, loi=self.loi, fps=round(self.kq["fps"], 1),
                    vat=[(v.get("ten"), round(v.get("tin", 0), 2)) for v in self.kq["vat"]] if self.chay() and t - self.tKq < 3 else [])
