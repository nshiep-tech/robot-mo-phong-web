#!/bin/bash
# Cài thư viện cho Raspberry Pi OS (Bookworm). NGUYỄN SỸ HIỆP – ICTU
set -e
sudo apt update
sudo apt install -y python3-gpiozero python3-lgpio python3-numpy python3-smbus2 i2c-tools
sudo raspi-config nonint do_i2c 0          # bật I2C cho MPU6050
echo "Kiểm tra MPU6050 (phải thấy 68):"; sudo i2cdetect -y 1 || true
echo "Xong. Chạy thử theo README: thu/thu_dong_co.py → thu/thu_cam_bien.py → thu/hieu_chinh.py → robot.py"
