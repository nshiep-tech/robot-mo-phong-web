#!/usr/bin/env python3
"""Tiến trình YOLO riêng – NGUYỄN SỸ HIỆP, ICTU. Đọc camera, nhận dạng vài khung/giây, gửi kết quả UDP về xe.py (127.0.0.1).
Cần (trong môi trường riêng):  pip install ultralytics opencv-python-headless.   Chạy thử không camera:  --gia"""
import argparse, json, random, socket, sys, time

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--cam", default="0"); ap.add_argument("--model", default="yolo11n.pt"); ap.add_argument("--imgsz", type=int, default=320)
    ap.add_argument("--fps", type=float, default=2); ap.add_argument("--cong", type=int, default=47200); ap.add_argument("--conf", type=float, default=0.4); ap.add_argument("--gia", action="store_true")
    a = ap.parse_args(); sk = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); dich = ("127.0.0.1", a.cong)
    def gui(m): sk.sendto(json.dumps(m, ensure_ascii=False).encode(), dich)
    if a.gia:
        cap = model = None
    else:
        try:
            import cv2; from ultralytics import YOLO
            model = YOLO(a.model); cap = cv2.VideoCapture(int(a.cam) if a.cam.isdigit() else a.cam)
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640); cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480); cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            if not cap.isOpened(): raise RuntimeError(f"không mở được camera {a.cam}")
        except Exception as e: gui(dict(t="nhin_loi", loi=f"{type(e).__name__}: {e}")); return 2
    chu_ky = 1.0 / max(0.2, a.fps); t_truoc = time.time()
    while True:
        t0 = time.time()
        if a.gia: vat = [dict(ten="vat_gia", tin=round(random.uniform(0.5, 0.9), 2))]
        else:
            for _ in range(2): cap.grab()                      # bỏ khung cũ trong bộ đệm → luôn xử lý ảnh mới nhất
            ok, fr = cap.retrieve()
            if not ok: gui(dict(t="nhin_loi", loi="mất hình từ camera")); return 3
            r = model(fr, imgsz=a.imgsz, conf=a.conf, verbose=False)[0]
            vat = sorted([dict(ten=model.names[int(b.cls)], tin=float(b.conf)) for b in r.boxes], key=lambda v: -v["tin"])[:8]
        now = time.time(); gui(dict(t="nhin", fps=1.0 / max(1e-3, now - t_truoc), vat=vat)); t_truoc = now
        time.sleep(max(0.0, chu_ky - (time.time() - t0)))

if __name__ == "__main__": sys.exit(main())
