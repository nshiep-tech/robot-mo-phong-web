#!/bin/bash
# CÀI ĐẶT trên Pi 4 của XE (mục 20) – NGUYỄN SỸ HIỆP, ICTU. Chạy:  cd ~/robot-mo-phong-web/xe4wd/pi && ./cai_dat.sh
set -e
echo "== 1. Gói cần thiết"; sudo apt-get update -qq; sudo apt-get install -y python3-numpy python3-serial
echo "== 2. Bật UART phần cứng, tắt console nối tiếp (cần khởi động lại)"; sudo raspi-config nonint do_serial_hw 0; sudo raspi-config nonint do_serial_cons 1
grep -q "^dtoverlay=disable-bt" /boot/firmware/config.txt 2>/dev/null || echo "dtoverlay=disable-bt" | sudo tee -a /boot/firmware/config.txt   # UART chuẩn PL011 cho 921600 baud ổn định
sudo usermod -aG dialout "$USER"
echo "== 3. Thư mục dữ liệu"; mkdir -p /home/pi/xe4wd
echo "== 4. Dịch vụ tự chạy khi bật nguồn"; sudo cp xe4wd.service /etc/systemd/system/; sudo systemctl daemon-reload; sudo systemctl enable xe4wd
echo "Xong. Điền seri dưới đây vào dòng của xe này trong bang_xe.json, khởi động lại Pi, rồi làm theo README (thử theo bậc TRƯỚC khi để dịch vụ tự chạy)."
python3 nhan_xe.py
echo "Xem nhật ký:  journalctl -u xe4wd -f      Tạm tắt:  sudo systemctl stop xe4wd"
