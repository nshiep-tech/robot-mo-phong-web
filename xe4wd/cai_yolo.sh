#!/bin/bash
# CÀI YOLO CHO PI (Ubuntu 24.04) – NGUYỄN SỸ HIỆP, ICTU
# Tạo môi trường riêng ~/yolo-env (không đụng ROS 2 hay bộ não), rồi thử camera + YOLO.
# Chạy:  bash cai_yolo.sh        (mất 10–20 phút lần đầu, cần Internet)
set -e
echo "== 1. Cập nhật mã bộ não"; cd ~/robot-mo-phong-web && git pull --ff-only
echo "== 2. Gói hệ thống"; sudo apt-get update -qq; sudo apt-get install -y python3-venv python3-pip libglib2.0-0t64 libgl1 v4l-utils
echo "== 3. Môi trường riêng ~/yolo-env"; [ -d ~/yolo-env ] || python3 -m venv ~/yolo-env
~/yolo-env/bin/pip install --upgrade pip
~/yolo-env/bin/pip install ultralytics opencv-python-headless
echo "== 4. Camera"; ls /dev/video* 2>/dev/null || { echo "[CHÚ Ý] Chưa thấy /dev/video0 – cắm webcam USB rồi chạy lại"; exit 1; }
v4l2-ctl --list-devices || true
echo "== 5. Thử YOLO 1 ảnh (tải mô hình yolo11n.pt lần đầu)"
cd ~/robot-mo-phong-web/xe4wd/pi
~/yolo-env/bin/python - <<'PY'
import time, cv2
from ultralytics import YOLO
m = YOLO("yolo11n.pt"); cap = cv2.VideoCapture(0); ok, fr = cap.read()
if not ok: raise SystemExit("[LỖI] Không đọc được ảnh từ camera 0")
for i in range(3):
    t = time.time(); r = m(fr, imgsz=320, verbose=False)[0]; dt = time.time() - t
    print(f"lần {i+1}: {dt*1000:.0f} ms/khung ({1/dt:.1f} khung/s) · thấy:", [m.names[int(b.cls)] for b in r.boxes])
PY
echo "== XONG. Bật YOLO trên điện thoại: nút '👁 Bật tay' hoặc '👁 Tự động'. Xem lỗi: cat /tmp/nhin.log"
