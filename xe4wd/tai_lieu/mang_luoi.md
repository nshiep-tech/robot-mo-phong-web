# Mạng lưới ngang hàng cho 4 xe (không trạm)
**NGUYỄN SỸ HIỆP** – ICTU, ĐH Thái Nguyên

```
 📱 Điện thoại ──Wi-Fi (USB dongle, AP "ROBOTLINK-Rk")──▶ xe gần nhất
 🚗 R1 ⇄ 🚗 R2 ⇄ 🚗 R3 ⇄ 🚗 R4     Wi-Fi mesh 802.11s + batman-adv (card Wi-Fi trong của Pi), UDP broadcast cổng 47100
 ESP32 ⇄ ESP32 ⇄ …                 ESP-NOW: nhịp sống + DỪNG KHẨN (không qua Pi)
 🔌 Đế sạc: chỉ để sạc, không điều phối
```

| Lớp | Việc | Tệp |
|---|---|---|
| Mesh Wi-Fi giữa các Pi | Gói tự đi vòng qua xe trung gian (R1 → R2 → R4) | cấu hình batman-adv (bước dưới) |
| Giao thức bầy | Nhịp sống, lan lệnh, đấu giá việc, nhường khi trùng, đấu giá lại khi mất xe, ký HMAC | `pi/bay.py` |
| Trạm chuyển tin | Xe đang dò mất sóng → 1 xe khác tự ra đứng nối sóng; tắt bằng `GIU_SONG = False` | `pi/tram_chuyen.py` |
| Thử trạm chuyển tin | 11/11 đạt trên mạng giả, chưa thử xe thật | `kiem_thu/thu_tram_chuyen.py` |
| Thử trên máy tính | 4 xe, mạng giả có tầm sóng: 9/9 đạt | `kiem_thu/thu_bay.py` |
| Mô phỏng trực quan | Bật “🕸 Bầy ngang hàng” trong tab Bầy & cài đặt | `web/honhat-ngang-hang.js` |

## Dựng mesh trên mỗi Pi (bản nháp – thử trên xe thật)
```bash
sudo apt install -y batctl
sudo ip link set wlan0 down && sudo iw dev wlan0 set type mesh
sudo ip link set wlan0 up && sudo iw dev wlan0 mesh join robotlink-mesh freq 2437
sudo modprobe batman-adv && sudo batctl if add wlan0 && sudo ip link set bat0 up
sudo ip addr add 10.47.0.$((MA_XE+1))/24 dev bat0        # R1 = 10.47.0.1 …
```
Điện thoại vào xe qua **USB Wi-Fi thứ hai** (hostapd, mạng `ROBOTLINK-R1`…), vì một card vừa mesh vừa phát Wi-Fi thì kém ổn định.

## Thời gian giữa các xe
Mỗi xe đếm giờ từ lúc nó bật. Gói tin vì vậy không mang giờ của xe gửi mà mang **tuổi tin** (`tuoi`), xe nhận tự đổi sang giờ của mình. Đấu giá và phát hiện mất xe đúng dù các xe bật lệch nhau.
Ngoài ra có **giờ chung** (`gio_chung()`): cả bầy theo xe bật sớm nhất, dùng để ghi nhật ký cùng mốc. Độ khớp phụ thuộc độ trễ mạng thật – chưa kiểm chứng trên xe.
**Cả 4 xe phải cập nhật cùng lúc**: bản cũ và bản mới dùng khuôn gói khác nhau.

## Còn phải làm (trung thực)
- Đã nối vào `pi/xe.py`: đặt `CHE_DO = "bay"` trong `pi/cau_hinh.py` (mặc định vẫn `"tram"`). Mất liên lạc mọi xe > 60 s khi đang đi → tự về tổ. Thử `kiem_thu/thu_bay_xe.py` (2 xe giả lập, UDP broadcast thật): ĐẠT. Chưa có trang web điều khiển chạy trên từng xe.
- Trộn bản đồ giữa các xe (gửi phần bản đồ mới đổi) chưa viết.
- Ký gói ESP-NOW + số thứ tự (khoá ESP-NOW hiện còn ghi trong `cau_hinh.h`).
