#!/bin/bash
# CÀI TRẠM (Pi thứ 5 hoặc máy tính) – phát Wi-Fi TRAM-BAYROBOT 192.168.4.1 và chạy máy chủ. NGUYỄN SỸ HIỆP, ICTU.
set -e
sudo apt-get install -y python3-numpy python3-aiohttp
# Phát Wi-Fi bằng NetworkManager (Pi OS Bookworm). Kênh 6 – trùng KENH_WIFI trong esp32/include/cau_hinh.h. ĐỔI MẬT KHẨU dưới đây.
sudo nmcli con add type wifi ifname wlan0 con-name TRAM mode ap ssid TRAM-BAYROBOT ipv4.method shared ipv4.addresses 192.168.4.1/24 \
  802-11-wireless.band bg 802-11-wireless.channel 6 wifi-sec.key-mgmt wpa-psk wifi-sec.psk "doi-mat-khau-nay" || true
sudo nmcli con up TRAM
cat <<SV | sudo tee /etc/systemd/system/tram.service >/dev/null
[Unit]
Description=Tram robot bay (NGUYEN SY HIEP - ICTU)
After=network-online.target
[Service]
User=pi
WorkingDirectory=$(pwd)
ExecStart=/usr/bin/python3 may_chu.py
Restart=always
[Install]
WantedBy=multi-user.target
SV
sudo systemctl daemon-reload; sudo systemctl enable --now tram
echo "Trạm chạy. Điện thoại: nối Wi-Fi TRAM-BAYROBOT → mở http://192.168.4.1:8080"
