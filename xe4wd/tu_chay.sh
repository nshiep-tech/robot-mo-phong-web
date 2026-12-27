#!/bin/bash
# ROBOT TỰ CHẠY KHI PI CÓ ĐIỆN (không cần laptop) – NGUYỄN SỸ HIỆP, Trường ĐH CNTT&TT (ICTU)
#   bash tu_chay.sh        cập nhật mã + cài/khởi động lại dịch vụ
#   bash tu_chay.sh tat    bỏ tự chạy
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; U="$(id -un)"; DV="robot-tram robot-xe"
[ "$U" = root ] && { echo "[LỖI] Chạy bằng người dùng thường (pi), không dùng sudo"; exit 1; }
if [ "$1" = tat ]; then sudo systemctl disable --now $DV; sudo rm -f /etc/sudoers.d/robot-pi; echo "Đã bỏ tự chạy."; exit 0; fi
echo "== 1. Cập nhật mã"; git -C "$D" pull --ff-only --autostash || echo "[CHÚ Ý] Chưa cập nhật được, dùng mã đang có"
echo "== 2. Cài dịch vụ (hỏi mật khẩu Pi)"
tao() {   # tên, mô tả, thư mục, lệnh, phụ thuộc
sudo tee /etc/systemd/system/$1.service >/dev/null <<X
[Unit]
Description=$2
After=network.target $5
StartLimitIntervalSec=0
[Service]
User=$U
WorkingDirectory=$D/$3
Environment=PYTHONUNBUFFERED=1
ExecStart=/usr/bin/python3 $4
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
X
}
set -e
tao robot-tram "Robot: tram dien thoai (cong 8080)" tram "may_chu.py" ""
tao robot-xe "Robot: bo nao (than xe gia lap)" pi "xe.py --gia-lap --tram 127.0.0.1" robot-tram.service
T=$(mktemp); echo "$U ALL=(root) NOPASSWD: /usr/bin/systemctl poweroff, /usr/bin/systemctl reboot, /usr/bin/systemctl restart robot-tram, /usr/bin/systemctl restart robot-xe" > $T
sudo visudo -cqf $T && sudo install -m 440 -o root -g root $T /etc/sudoers.d/robot-pi; rm -f $T      # nút Tắt Pi trên điện thoại: chỉ mở đúng 4 lệnh này
sudo systemctl daemon-reload; sudo systemctl stop $DV
pkill -f "python3 may_chu.py" || true; pkill -f "xe.py --gia-lap" || true; sleep 1
sudo systemctl enable $DV; sudo systemctl restart $DV
sleep 8; set +e
echo "== 3. Kiểm tra"; OK=1
for s in $DV; do if systemctl is-active -q $s; then echo "[OK]  $s đang chạy"; else OK=0; echo "[LỖI] $s"; journalctl -u $s -n 15 --no-pager; fi; done
python3 - <<'P' || OK=0
import json, urllib.request as u
try:
    n = len(json.load(u.urlopen("http://127.0.0.1:8080/tt", timeout=5))["tt"]["xe"]); print("[OK]  Trạm trả lời, số xe:", n); raise SystemExit(0 if n else 1)
except OSError as e: print("[LỖI] Trạm không trả lời:", e); raise SystemExit(1)
P
[ $OK = 1 ] && echo "=== XONG. Tắt laptop được rồi. Điện thoại mở: http://$(hostname -I | awk '{print $1}'):8080" || echo "=== CÓ LỖI – chụp màn hình gửi em"
