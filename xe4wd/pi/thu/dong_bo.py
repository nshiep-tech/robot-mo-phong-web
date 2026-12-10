#!/usr/bin/env python3
"""Đồng bộ pi/cau_hinh.py → ESP32 ngay (không cần khởi động lại xe). NGUYỄN SỸ HIỆP, ICTU."""
from _chung import *
from esp32 import dong_bo
sys.exit(0 if dong_bo(noi_esp(), C) else 1)
