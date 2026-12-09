"""BÀI THỬ TÍCH HỢP thời gian thật: máy chủ trạm + 2 xe giả lập (mỗi xe một tiến trình như ngoài đời) + một "điện thoại" WebSocket.
Chạy: python3 kiem_thu/thu_tram.py   (≈ 70 s). NGUYỄN SỸ HIỆP, ICTU."""
import asyncio, json, os, subprocess, sys, time
G = os.path.dirname(os.path.abspath(__file__)); PI = os.path.join(G, "..", "pi"); TRAM = os.path.join(G, "..", "tram")
XE = r'''
import sys, time, math; sys.path.insert(0, "{pi}")
from gia_lap import TheGioi, NHA
import xe as X
tg = TheGioi(); vt = {vt}; e, l = tg.them_xe({ma}, vt); tg.chay_nen()
x = X.Xe(e, l, ma={ma}, vi_tri=vt, ip_tram="127.0.0.1", tep_ban_do="/tmp/xe4wd/r{ma}.npz", ghi=lambda s: print(s, flush=True))
while True:
    t0 = time.time(); x.buoc(); time.sleep(max(0, 0.05 - (time.time() - t0)))
'''
async def main():
    for f in ("/tmp/xe4wd/r1.npz", "/tmp/xe4wd/r2.npz"):
        if os.path.exists(f): os.remove(f)
    tr = subprocess.Popen([sys.executable, os.path.join(TRAM, "may_chu.py")], stdout=open("/tmp/xe4wd_tram.log", "w"), stderr=subprocess.STDOUT); await asyncio.sleep(2)
    xs = [subprocess.Popen([sys.executable, "-c", XE.format(pi=PI, ma=m, vt=v)], stdout=open(f"/tmp/xe4wd_r{m}.log", "w"), stderr=subprocess.STDOUT) for m, v in ((1, (-3.0, -2.4, 0.0)), (2, (-3.0, -1.9, 0.0)))]
    import aiohttp
    kq = {}
    try:
        await asyncio.sleep(4)
        async with aiohttp.ClientSession() as s, s.ws_connect("http://127.0.0.1:8080/ws") as w:
            async def nhan(giay):
                t = time.time(); tl = []
                while time.time() - t < giay:
                    try: m = await asyncio.wait_for(w.receive_json(), 1)
                    except asyncio.TimeoutError: continue
                    if m["t"] == "tt": kq["tt"] = m
                    elif m["t"] == "bd": kq["bd"] = m
                    elif m["t"] == "tl": tl.append(m["s"])
                return tl
            await w.send_json(dict(chu="khám phá", cho=0)); print("ĐT gửi “khám phá” →", (await nhan(2))[:1])
            await nhan(45)
            await w.send_json(dict(loai="diem", cho=2, x=-2.5, y=-2.4)); print("ĐT gửi R2 tới điểm →", (await nhan(2))[:1])
            await w.send_json(dict(chu="lưu điểm cửa bếp", cho=1)); print("ĐT lưu điểm →", (await nhan(2))[:1])
            await w.send_json(dict(chu="về trạm", cho=0)); print("ĐT gửi “về trạm” →", (await nhan(12))[:1])
        tt = kq.get("tt", {}); print("Trạm thấy:", [(x["id"], x["tt"], x["pin"], round(x["x"], 1), round(x["y"], 1), x.get("pct"), x["song"]) for x in tt.get("xe", [])])
        print("Bản đồ chung tới ĐT:", "CÓ" if "bd" in kq else "KHÔNG", (kq["bd"]["nx"], kq["bd"]["ny"]) if "bd" in kq else "")
        print("--- nhật ký trạm ---"); print("".join(open("/tmp/xe4wd_tram.log").readlines()[-10:]))
        print("--- R2 ---"); print("".join(open("/tmp/xe4wd_r2.log").readlines()[-8:]))
    finally:
        for p in xs + [tr]: p.terminate()
asyncio.run(main())
