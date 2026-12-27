#!/usr/bin/env python3
"""MÁY CHỦ TRẠM (mục 21–22) – NGUYỄN SỸ HIỆP, ICTU.
• Với XE: UDP cổng 47000 – nhận nhịp (2 Hz), bản đồ (5 s), xác nhận lệnh; gửi "bay" (vị trí cả bầy, 2 Hz), lệnh có SỐ THỨ TỰ và GỬI LẠI tới khi xe xác nhận,
  trộn bản đồ các xe rồi phát lại "bản đồ chung" để xe khác điền vùng chưa biết; phát hiện xe im lặng 3 s.
• Với ĐIỆN THOẠI: trang web cổng 8080 + WebSocket /ws – đẩy trạng thái 4 lần/giây, bản đồ chung 1 lần/2 s; nhận lệnh chữ/nút.
Chạy trên Pi của trạm (hoặc máy tính nối Wi-Fi TRAM-BAYROBOT):  python3 may_chu.py   – cần: pip install aiohttp numpy"""
import asyncio, base64, json, os, sys, time, zlib
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pi"))
from lenh import HieuLenh
import ky_lenh

THU_MUC = os.path.dirname(os.path.abspath(__file__))


class Tram:
    def __init__(self, cong_udp=47000):
        self.cong = cong_udp; self.xe = {}; self.dc = {}; self.ban_do = {}; self.chung = None; self.hang = []; self.so = 0
        self.khoa = ky_lenh.doc_khoa(); self.tu_choi = 0
        if self.khoa == ky_lenh.KHOA_MAC_DINH: print("⚠ Đang dùng KHOÁ MẶC ĐỊNH (có trong mã nguồn) – chạy thật hãy tạo khoá: python3 ../pi/ky_lenh.py --tao-khoa", flush=True)
        self.hl = HieuLenh(os.path.join(THU_MUC, "dia_diem.json")); self.nhat_ky = []; self.ws = set(); self.tChung = 0

    def phien_moi(self):
        """Phiên chạy mới: xoá bản đồ + hàng lệnh + nhật ký ở trạm, rồi báo mọi xe làm lại từ đầu."""
        self.ban_do = {}; self.chung = None; self.hang = []; self.nhat_ky = []; self.ph = getattr(self, "ph", 0) + 1
        for x in self.xe.values(): x.pop("baoMat", None)
        self.ghi("🆕 Phiên chạy mới – trạm đã xoá bản đồ chung")
        ds = self.lenh(0, dict(loai="phien_moi", txt="phiên mới")); self.cho_xoa = {h["cho"]: h["so"] for h in self.hang}   # tới khi xe xác nhận: bỏ bản đồ cũ còn trên đường truyền
        return ds

    def ghi(self, s): self.nhat_ky.append([round(time.time(), 1), s]); self.nhat_ky = self.nhat_ky[-80:]; print(time.strftime("%H:%M:%S"), s, flush=True)

    # ---------------- UDP với xe
    def connection_made(self, tp): self.tp = tp
    def datagram_received(self, b, dc):
        try: m = json.loads(b.decode())
        except Exception: return
        if not ky_lenh.dung_chu_ky(m, self.khoa):
            self.tu_choi += 1
            if self.tu_choi % 20 == 1: self.ghi(f"🛡 Bỏ gói không có/sai chữ ký từ {dc[0]} (đã bỏ {self.tu_choi} gói)")
            return
        i = m.get("id")
        if m.get("t") == "nhip":
            moi = i not in self.xe; self.xe[i] = dict(m, tNhan=time.time()); self.dc[i] = dc
            if moi: self.ghi(f"📶 R{i} vào mạng từ {dc[0]}")
        elif m.get("t") == "ban_do":
            if i in getattr(self, "cho_xoa", {}): return
            try: self.ban_do[i] = dict(m, v=np.frombuffer(zlib.decompress(base64.b64decode(m["du"])), np.uint8).reshape(m["ny"], m["nx"])); self.tron()
            except Exception as e: self.ghi(f"bản đồ R{i} lỗi: {e}")
        elif m.get("t") == "ack":
            if getattr(self, "cho_xoa", {}).get(i) == m.get("so"): self.cho_xoa.pop(i, None)
            self.hang = [h for h in self.hang if not (h["cho"] == i and h["so"] == m.get("so"))]
            self.ghi(f"✓ R{i} nhận lệnh #{m.get('so')}: {m.get('tra_loi')}")
    def error_received(self, e): pass

    def tron(self):
        """Bản đồ chung: ô nào có xe thấy CHIẾM → chiếm; còn không mà có xe thấy TRỐNG → trống (giống kpTron mô phỏng)."""
        ds = list(self.ban_do.values()); v0 = ds[0]["v"]; c = np.zeros_like(v0)
        for d in ds:
            if d["v"].shape == v0.shape: c = np.where(d["v"] == 2, 2, np.where((c == 0) & (d["v"] == 1), 1, c))
        self.chung = dict(nx=ds[0]["nx"], ny=ds[0]["ny"], o=ds[0]["o"], x0=ds[0]["x0"], y0=ds[0]["y0"], v=c)

    def gui(self, i, m):
        if i in self.dc: self.tp.sendto(json.dumps(ky_lenh.ky(m, self.khoa), ensure_ascii=False).encode(), self.dc[i])

    def lenh(self, cho, m):
        """Xếp lệnh cho 1 xe (cho=id) hoặc cả bầy (cho=0): gửi lại mỗi 0,3 s tới khi xe xác nhận (tối đa 20 lần ≈ 6 s)."""
        ds = [cho] if cho else list(self.xe)
        for i in ds:
            self.so = max(self.so + 1, int(time.time() * 1000))   # tăng theo mili giây: trạm khởi động lại vẫn lớn hơn số cũ (chống phát lại)
            self.hang.append(dict(cho=i, so=self.so, m=dict(m, t="lenh", cho=i, so=self.so), lan=0, tGui=0))
        return ds

    async def vong(self):
        while True:
            t = time.time()
            for h in list(self.hang):
                if t - h["tGui"] >= 0.3:
                    if h["lan"] >= 20: self.hang.remove(h); getattr(self, "cho_xoa", {}).pop(h["cho"], None); self.ghi(f"✖ R{h['cho']} không xác nhận lệnh #{h['so']} sau 20 lần – xe mất sóng?"); continue
                    self.gui(h["cho"], h["m"]); h["lan"] += 1; h["tGui"] = t
            bay = dict(t="bay", xe=[dict(id=i, x=x["x"], y=x["y"], duong=x.get("duong"), muc=x.get("muc"), ket=x.get("ket")) for i, x in self.xe.items() if t - x["tNhan"] < 3])
            for i in self.xe:
                if t - self.xe[i]["tNhan"] < 3: self.gui(i, bay)
                elif not self.xe[i].get("baoMat"): self.xe[i]["baoMat"] = True; self.ghi(f"📴 R{i} im lặng 3 s – coi là mất liên lạc")
            if self.chung is not None and t - self.tChung > 5:
                self.tChung = t; du = base64.b64encode(zlib.compress(self.chung["v"].tobytes(), 6)).decode()
                for i in self.xe: self.gui(i, dict(t="lenh", cho=i, so=None, loai="ban_do_chung", du=du))
            await asyncio.sleep(0.5)

    # ---------------- điện thoại
    def trang_thai(self):
        t = time.time()
        return dict(t="tt", xe=[dict({k: v for k, v in x.items() if k not in ("t",)}, song=t - x["tNhan"] < 3) for x in self.xe.values()],
                    nk=self.nhat_ky[-12:], diem=self.hl.diem, cho=len(self.hang), ph=getattr(self, "ph", 0))

    async def tat_pi(self):
        """Tắt Pi an toàn từ điện thoại. Cần quyền do tu_chay.sh cài (/etc/sudoers.d/robot-pi, chỉ cho vài lệnh cố định)."""
        LENH = ("/usr/bin/systemctl", "poweroff")
        async def chay(*a):
            p = await asyncio.create_subprocess_exec("sudo", "-n", *a, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL); return await p.wait()
        try:
            if await chay("-l", *LENH): return "⚠ Chưa có quyền tắt Pi – chạy lại tu_chay.sh trên Pi một lần."
        except OSError as e: return f"⚠ Không tắt được: {e}"
        self.lenh(0, dict(loai="dung", txt="dừng")); self.ghi("⏻ Tắt Pi theo lệnh điện thoại")
        async def sau():
            await asyncio.sleep(2)
            if await chay(*LENH): self.ghi("⚠ Lệnh tắt Pi bị từ chối")
        self.viec_tat = asyncio.create_task(sau()); return "⏻ Pi đang tắt. Đợi đèn xanh trên Pi ngừng nháy hẳn (khoảng 15 giây) rồi mới rút điện. Bật lại: rút ra cắm lại nguồn."

    async def xu_ly_dt(self, m):
        if m.get("loai") == "tat_pi": return await self.tat_pi()
        cho = int(m.get("cho") or 0)
        if "chu" in m:
            L = self.hl.hieu(m["chu"]); cho = L.get("ai") or cho
            if L["loai"] == "khong_hieu": return "Chưa hiểu lệnh. Thử: “R2 tới bếp”, “khám phá”, “về trạm”, “lưu điểm bếp”."
            if L["loai"] == "luu_diem":
                x = self.xe.get(cho or (list(self.xe) or [None])[0]);
                if not x: return "Chưa có xe nào để lấy vị trí."
                self.hl.luu_diem(L["ten"], x["x"], x["y"]); return f"Đã lưu “{L['ten']}” tại vị trí R{x['id']}."
            if L["loai"] == "tuan_tra": L["diem"] = list(self.hl.diem.values()) + [[0.0, 0.0]]      # trạm gửi kèm điểm đã lưu + trạm → xe luôn có chỗ để đi
            ds = self.lenh(cho, dict(L, txt=m["chu"])); return f"Đã gửi “{m['chu']}” cho {', '.join('R%d' % i for i in ds) or 'không xe nào'}."
        if m.get("loai") == "phien_moi":
            ds = self.phien_moi(); return f"Phiên mới: đã xoá bản đồ, báo {', '.join('R%d' % i for i in ds) or 'chưa có xe nào'}."
        if "loai" in m:
            ds = self.lenh(cho, m); return f"Đã gửi {m['loai']} cho {', '.join('R%d' % i for i in ds)}."
        return "?"


async def chinh():
    tram = Tram(); loop = asyncio.get_running_loop()
    await loop.create_datagram_endpoint(lambda: tram, local_addr=("0.0.0.0", tram.cong)); tram.ghi(f"🏠 Trạm nghe xe ở UDP {tram.cong}")
    asyncio.create_task(tram.vong())
    try:
        from aiohttp import web
    except ImportError:
        tram.ghi("⚠ Chưa có aiohttp (pip install aiohttp) – chỉ chạy phần nói chuyện với xe."); await asyncio.Event().wait(); return

    async def trang(rq): return web.FileResponse(os.path.join(THU_MUC, "web", "index.html"), headers={"Cache-Control": "no-store"})
    async def ws(rq):
        w = web.WebSocketResponse(heartbeat=20, compress=False); await w.prepare(rq); tram.ws.add(w); t0 = time.time()   # không nén: tránh lỗi nén WebSocket trên một số bản Safari
        tram.ghi(f"📱 Điện thoại {rq.remote} đã nối")
        async def day():
            k = 0
            while not w.closed:
                try:
                    await w.send_json(tram.trang_thai())
                    if k % 8 == 0 and tram.chung is not None:
                        c = tram.chung; await w.send_json(dict(t="bd", nx=c["nx"], ny=c["ny"], o=c["o"], x0=c["x0"], y0=c["y0"], du=base64.b64encode(zlib.compress(c["v"].tobytes(), 6)).decode()))
                except Exception as e: tram.ghi(f"📱 Ngừng gửi tới {rq.remote}: {type(e).__name__} {e}"); break
                k += 1; await asyncio.sleep(0.25)
        nv = asyncio.create_task(day())
        async for msg in w:
            try: tl = await tram.xu_ly_dt(json.loads(msg.data)); await w.send_json(dict(t="tl", s=tl))
            except Exception as e: await w.send_json(dict(t="tl", s=f"Lỗi: {e}"))
        nv.cancel(); tram.ws.discard(w); tram.ghi(f"📱 Điện thoại {rq.remote} rời sau {time.time() - t0:.0f} s (mã {w.close_code}, {w.exception()})"); return w
    def goi_bd():
        c = tram.chung
        return None if c is None else dict(t="bd", nx=c["nx"], ny=c["ny"], o=c["o"], x0=c["x0"], y0=c["y0"], du=base64.b64encode(zlib.compress(c["v"].tobytes(), 6)).decode())
    # ĐƯỜNG DỰ PHÒNG bằng HTTP thường: dùng khi WebSocket bị rớt
    async def http_tt(rq): return web.json_response(dict(tt=tram.trang_thai(), bd=goi_bd() if rq.query.get("bd") else None), headers={"Cache-Control": "no-store"})
    async def http_lenh(rq):
        if rq.content_type != "application/json": return web.json_response(dict(s="sai kiểu"), status=415)
        try: return web.json_response(dict(s=await tram.xu_ly_dt(await rq.json())))
        except Exception as e: return web.json_response(dict(s=f"Lỗi: {e}"))
    app = web.Application(); app.router.add_get("/", trang); app.router.add_get("/ws", ws); app.router.add_get("/tt", http_tt); app.router.add_post("/lenh", http_lenh)
    r = web.AppRunner(app); await r.setup(); await web.TCPSite(r, "0.0.0.0", 8080).start(); tram.ghi("📱 Điện thoại: mở http://192.168.4.1:8080 (Wi-Fi TRAM-BAYROBOT)")
    await asyncio.Event().wait()

if __name__ == "__main__": asyncio.run(chinh())
