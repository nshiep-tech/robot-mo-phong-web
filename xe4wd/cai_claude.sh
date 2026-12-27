#!/bin/bash
# CLAUDE CODE TỰ CHẠY TRÊN PI, điều khiển từ ứng dụng Claude trên điện thoại (Remote Control) – NGUYỄN SỸ HIỆP, ICTU
#   bash cai_claude.sh       cài / sửa          bash cai_claude.sh tat    bỏ tự chạy
# Cần gói Claude trả phí. Không dùng API key.
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; U="$(id -un)"; CL="$HOME/.local/bin/claude"; export PATH="$HOME/.local/bin:$PATH"
[ "$U" = root ] && { echo "[LỖI] Chạy bằng người dùng thường (pi), không dùng sudo"; exit 1; }
[ "$1" = tat ] && { sudo systemctl disable --now robot-claude; echo "Đã bỏ Claude Code tự chạy."; exit 0; }
[ -t 0 ] || { echo "[LỖI] Cần cửa sổ gõ được: dùng  ssh -t …"; exit 1; }
sudo systemctl stop robot-claude 2>/dev/null
echo "== 1. Cài Claude Code (vài phút, không hiện tiến độ)"
[ -x "$CL" ] || curl -fsSL https://claude.ai/install.sh | bash
[ -x "$CL" ] || { echo "[LỖI] Cài chưa được – chụp màn hình gửi em"; exit 1; }
"$CL" --version
echo "== 2. Đăng nhập tài khoản Claude"
if ! "$CL" auth status >/dev/null 2>&1; then
  echo "Mở đường link hiện ra bằng trình duyệt laptop, bấm đồng ý, chép MÃ dán lại vào đây."
  "$CL" auth login; "$CL" auth status >/dev/null 2>&1 || { echo "[LỖI] Chưa đăng nhập được – chạy lại lệnh này"; exit 1; }
fi
echo "[OK]  Đã đăng nhập"
echo "== 3. Xác nhận lần đầu"
echo "   Máy sẽ hỏi có tin thư mục và có bật Remote Control không: gõ  y  rồi Enter."
echo "   Khi thấy đường link claude.ai/code hiện ra thì bấm Ctrl+C MỘT lần để đi tiếp."
command -v tmux >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq tmux; }
read -rp "   Đọc xong thì bấm Enter… " _
cd "$D"; trap : INT
for lan in 1 2 3 4 5; do
  while read -r -t 0.3 -n 1000 _; do :; done                      # bỏ phím Enter bấm thừa: Enter không gõ gì bị tính là "No"
  # chạy trong tmux: PowerShell/ssh trên Windows có thể tự gửi mã phím điều khiển làm câu hỏi bị trả lời "No"; tmux chặn các mã đó
  F=$(mktemp); echo 1 > "$F"
  tmux -u -L caiclaude -f /dev/null new-session "'$CL' remote-control --name 'Robot Pi' --capacity 2; echo \$? > '$F'"; RC=$(cat "$F"); rm -f "$F"; stty sane
  [ $RC = 1 ] || break
  echo; echo ">>> Chưa được đồng ý. Hỏi lại (lần $lan/5): gõ chữ  y  rồi Enter. Nhớ tắt Unikey."; sleep 2
done
trap - INT
[ $RC = 1 ] && { echo "[LỖI] Chưa bật được Remote Control – chụp màn hình gửi em"; exit 1; }
echo; echo "== 4. Cài dịch vụ tự chạy"
sudo tee /etc/systemd/system/robot-claude.service >/dev/null <<X
[Unit]
Description=Claude Code Remote Control tren Pi
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=0
[Service]
User=$U
WorkingDirectory=$D
Environment=HOME=$HOME
Environment=PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=$CL remote-control --name "Robot Pi" --capacity 2 --permission-mode default
# mất mạng ~10 phút thì Claude Code tự thoát → tự bật lại
Restart=always
RestartSec=20
# nhường CPU/RAM cho bộ não robot
Nice=10
MemoryHigh=1500M
[Install]
WantedBy=multi-user.target
X
sudo systemctl daemon-reload && sudo systemctl enable -q robot-claude && sudo systemctl restart robot-claude
sleep 15; N=$(systemctl show -p NRestarts --value robot-claude)
if systemctl is-active -q robot-claude && [ "${N:-0}" = 0 ]; then echo "=== XONG. iPhone: ứng dụng Claude → thẻ Code → chọn “Robot Pi”"; else echo "[LỖI] Dịch vụ chưa đứng vững – chụp màn hình gửi em:"; journalctl -u robot-claude -n 20 --no-pager; fi
