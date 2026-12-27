#!/bin/bash
# CHẠY ROBOT (bộ não thật, thân xe giả lập) – NGUYỄN SỸ HIỆP, Trường ĐH CNTT&TT (ICTU)
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
don() { pkill -f "python3 may_chu.py"; pkill -f "xe.py --gia-lap"; pkill -f nhin_tien_trinh.py; true; }
echo "=== Phiên bản mã: $(git -C "$D" log -1 --format='%h %s' 2>/dev/null)"
if systemctl is-active -q robot-tram 2>/dev/null; then      # đã cài tự chạy: chỉ xem nhật ký, không bật bản thứ hai
  echo "=== Robot đang TỰ CHẠY. Điện thoại mở: http://$(hostname -I | awk '{print $1}'):8080"; echo "Ctrl+C chỉ thoát xem, robot vẫn chạy."; exec journalctl -u robot-tram -u robot-xe -n 20 -f -o cat
fi
echo "=== Dọn tiến trình cũ còn sót"; don; sleep 2
python3 -c "import numpy, aiohttp" 2>/dev/null || { sudo apt-get update && sudo apt-get install -y python3-numpy python3-aiohttp || exit 1; }
trap 'don; kill $NK 2>/dev/null; echo; echo "Đã tắt robot."; exit 0' INT TERM HUP
cd "$D/tram"; python3 may_chu.py > ~/tram.log 2>&1 & TRAM=$!
sleep 2
cd "$D/pi"; python3 xe.py --gia-lap --tram 127.0.0.1 > ~/xe.log 2>&1 & XE=$!
sleep 4
kill -0 $TRAM 2>/dev/null && kill -0 $XE 2>/dev/null || { echo "[LỖI] Không khởi động được:"; tail -n 15 ~/tram.log ~/xe.log; don; exit 1; }
echo; echo "=== ROBOT ĐANG CHẠY"
echo "Điện thoại (cùng Wi-Fi) mở bằng Safari:  http://$(hostname -I | awk '{print $1}'):8080"
echo "Tắt robot: bấm Ctrl + C"; echo "--- Nhật ký robot ---"
tail -q -f ~/tram.log ~/xe.log & NK=$!
wait $NK
