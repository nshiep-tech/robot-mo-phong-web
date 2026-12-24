# xe4wd – Mã nạp cho xe SmartEdge-4WD (Pi 4 + ESP32-S3) và trạm
**NGUYỄN SỸ HIỆP** – Trường ĐH Công nghệ Thông tin và Truyền thông (ICTU), ĐH Thái Nguyên

Bộ não trên xe thật **chép đúng công thức** của bản mô phỏng hợp nhất (`web/honhat.js`, `web/honhat-mo-rong.js`) và dùng **4 tham số bộ lái đã huấn luyện** trên MuJoCo (`mujoco/ketqua/huan_luyen.json`). Thư mục `pi/` ở gốc kho (xe xích cũ) giữ nguyên.

```
Điện thoại ──Wi-Fi TRAM-BAYROBOT── Trạm (tram/may_chu.py)  ──UDP 47000──  Pi 4 trên xe (pi/xe.py) ──UART 921600── ESP32-S3 (esp32/)
   trang web cổng 8080                 trộn bản đồ, gửi lệnh có xác nhận       định vị · bản đồ · tìm đường · lái · thoát kẹt      PID 4 bánh · watchdog · ToF · LED/OLED
                                       ─────────── ESP-NOW: DỪNG KHẨN cả bầy (ESP32 tự xử lý, không chờ Pi) ───────────
```

## Danh mục (đánh số theo danh sách việc bắt buộc)
| Mục | Tệp | Việc |
|---|---|---|
| 1–4 | `tai_lieu/so_do_chan.md` | Sơ đồ chân ESP32, nối Pi ↔ ESP32 ↔ lidar, sơ đồ nguồn, cách lắp LD06 (**bản nháp – đối chiếu linh kiện thật**) |
| 5 | `esp32/include/giao_thuc.h` ↔ `pi/giao_thuc.py` | Khung tin có CRC16; bài thử chéo C ↔ Python `kiem_thu/thu_giao_thuc.py` |
| 6–11 | `esp32/src/main.cpp`, `esp32/include/cau_hinh.h` | PID 4 bánh 200 Hz (encoder PCNT), watchdog 200 ms, phanh ToF + hụt chân, kẹt bánh, pin, nút, LED 12 bóng, OLED tiếng Việt, ESP-NOW |
| 12 | `pi/ld06.py` | Driver LD06 (CRC8), gộp 12 cung × 6 tia như lúc huấn luyện |
| 13 | `pi/esp32.py` | Kênh UART, luồng đọc nền |
| 14 | `pi/dinh_vi.py` | Encoder + IMU + khớp lidar với bản đồ (trường khoảng cách) |
| 15 | `pi/ban_do.py` | Bản đồ log-odds 5 cm + **lớp vật thấp từ ToF**, lưới tìm đường 10 cm, A*, biên khám phá, lưu/trộn bản đồ |
| 16 | `pi/bo_lai.py` | Bộ lái đã huấn luyện (nguyên công thức) |
| 17 | `pi/thoat_ket.py` | Thoát kẹt: lùi / tiến ra hốc / xoay / chữ K / tránh chỗ kẹt / kẹt cứng |
| 18 | `pi/lenh.py`, `pi/xe.py` | Hiểu lệnh tiếng Việt, quản lý nhiệm vụ (tới điểm, về trạm, khám phá, tuần tra, lưu điểm) |
| 19 | `pi/xe.py` | Pin: tính đủ về trạm, tự về sạc |
| 20 | `pi/cai_dat.sh`, `pi/xe4wd.service` | Cài gói, bật UART, dịch vụ tự chạy |
| 21–22 | `tram/may_chu.py`, `tram/web/index.html`, `tram/cai_dat_tram.sh` | Trạm phát Wi-Fi, trang điện thoại (WebSocket), giao thức trạm ↔ xe |
| 23–27 | `pi/thu/*.py` | Thử động cơ, chỉnh PID, đo xung/mét, kiểm tra lidar, chạy thử theo bậc |
| – | `pi/gia_lap.py`, `kiem_thu/` | Phần cứng giả lập + bài thử chạy được trên máy tính |

## Một nơi cấu hình duy nhất: `pi/cau_hinh.py`
Mọi thông số (mã xe, xung/vòng, bán kính bánh, vệt bánh, PID, đảo chiều động cơ/encoder, ngưỡng ToF, watchdog, pin) chỉ sửa ở **`pi/cau_hinh.py`**.
Lúc `xe.py` khởi động: Pi **đọc** giá trị ESP32 đang dùng → gửi những giá trị khác → **đọc lại xác nhận** → ra lệnh ESP32 **lưu vào bộ nhớ trong (NVS)**, giữ qua mất điện.
Đổi xong muốn áp dụng ngay không khởi động lại: `python3 thu/dong_bo.py`. Tệp `esp32/include/cau_hinh.h` giờ chỉ còn sơ đồ chân + mục ESP-NOW (các số ◆ trong đó chỉ là mặc định lần nạp đầu).

## Xe tự nhận tên: `pi/bang_xe.json`
Lúc bật, xe đọc số seri của Pi rồi tra bảng để biết mình là R mấy, đỗ ở đâu so với tổ. Cả bầy dùng chung một mã nguồn, một bảng; chuyển USB sang xe khác vẫn nhận đúng.
1. Trên từng Pi chạy `python3 nhan_xe.py`, ghi lại seri. 2. Điền 4 seri và chỗ đỗ đo thật vào `bang_xe.json`. 3. Cả 4 xe `git pull` cùng bảng đó.
Số đo khác nhau giữa các xe (`GOC_LIDAR_0`, `XUNG_MOI_VONG`, `DAO_DONG_CO`…) ghi vào ô `rieng` của xe đó, giá trị chung vẫn ở `cau_hinh.py`. Ở chế độ bầy, xe chưa có trong bảng sẽ **không chạy** và ghi lý do vào nhật ký. Thử: `python3 kiem_thu/thu_nhan_xe.py`. Chưa kiểm chứng trên Pi thật.

## Nạp – làm ĐÚNG thứ tự
1. **Lắp & đối chiếu** theo `tai_lieu/so_do_chan.md`. Sửa chân nếu linh kiện khác.
2. **ESP32** (trên máy tính có cài PlatformIO hoặc VS Code + PlatformIO): **cả 4 xe nạp CÙNG một firmware** (mã xe do Pi gửi xuống) → cắm cổng **USB** của ESP32 → `cd esp32 && pio run -t upload && pio device monitor`. Phải thấy `R1 san sang: ToF 1111 IMU 1 INA 1`.
3. **Pi 4 của xe**: `git clone https://github.com/nshiep-tech/robot-mo-phong-web.git && cd robot-mo-phong-web/xe4wd/pi && ./cai_dat.sh` → điền số seri nó in ra vào `bang_xe.json` (xem mục “Xe tự nhận tên”) → khởi động lại → `sudo systemctl stop xe4wd` (tắt tự chạy trong lúc thử).
4. **Hiệu chỉnh (KÊ XE LÊN)**: `cd thu && python3 thu_dong_co.py` → `python3 chinh_pid.py` → đặt xuống sàn: `python3 do_xung_met.py` → `python3 thu_lidar.py`. Ghi số đo vào `pi/cau_hinh.py` rồi `python3 dong_bo.py` – không phải nạp lại ESP32.
5. **Thử theo bậc**: `python3 thu_bac.py` (an toàn → đi thẳng/xoay) → bậc 3: `python3 ../xe.py` + ra lệnh từ điện thoại.
6. **Trạm**: trên Pi thứ 5/máy tính: `cd xe4wd/tram && ./cai_dat_tram.sh` → điện thoại nối **TRAM-BAYROBOT** → mở `http://192.168.4.1:8080`.
7. **Bầy (mục 28–29)**: 1 xe khám phá 1 phòng, so sai số với mô phỏng → 2 xe (nhường đường, chia vùng khám phá) → 4 xe (gây lỗi: rút pin, tắt Wi-Fi một xe).

## Đã kiểm tra tới đâu (trung thực)
| Phần | Đã kiểm | Chưa kiểm |
|---|---|---|
| Giao thức Pi ↔ ESP32 | Bài thử chéo C ↔ Python: **ĐẠT** cả hai chiều | Trên UART thật |
| Firmware ESP32 | Kiểm tra cú pháp/logic bằng trình biên dịch với thư viện giả (không tải được bộ biên dịch ESP32 trong môi trường này) | **Biên dịch thật bằng PlatformIO trên máy anh** – có thể phải sửa nhỏ theo phiên bản thư viện |
| Mã Pi (`kiem_thu/thu_xe.py`, phần cứng giả lập 2D, căn hộ 8×6 m) | Tới điểm qua 2 cửa: ĐẠT ~15 s, 0 va chạm, sai số định vị ≤ 11 cm · Khám phá: phủ 100 % sàn, tự về trạm · Gờ thấp lidar không thấy: ToF ghi vào bản đồ, đi vòng – ĐẠT | Xe thật, sàn thật, lidar thật |
| Trạm + điện thoại (`kiem_thu/thu_tram.py`) | 2 xe (2 tiến trình) + trạm + điện thoại WebSocket: vào mạng, lệnh có xác nhận, lưu điểm, bản đồ chung tới điện thoại – ĐẠT | Wi-Fi thật, nhiều phòng |

**Còn đơn giản hoá:** chưa có camera/YOLO, mic trên xe, LoRa; trạm chưa có mật khẩu (mạng Wi-Fi có mật khẩu WPA2); giọng nói trên trang trạm cần HTTPS – trên iPhone dùng phím 🎤 của bàn phím. Hai xe giả lập trong bài thử trạm chạy ở hai thế giới riêng (không thấy nhau) – nhường đường giữa xe đã kiểm ở bản MuJoCo.

## Bầy ngang hàng – không trạm (hướng chính từ 13/12/2026)
Xem `tai_lieu/mang_luoi.md`. Giao thức `pi/bay.py` (nhịp sống, lan lệnh, đấu giá việc, nhường khi trùng, đấu giá lại khi mất xe, ký HMAC), thử `python3 kiem_thu/thu_bay.py` (9/9 đạt). Mô phỏng: tab **Bầy & cài đặt → 🕸 Bầy ngang hàng**. Kiến trúc có trạm vẫn giữ làm dự phòng.

## Chữ ký gói tin trạm ↔ xe (chống lệnh giả)
Lệnh đi bằng UDP trên Wi-Fi của trạm nên ai vào được Wi-Fi cũng gửi được lệnh. Vì vậy mọi gói trạm ↔ xe đều được ký **HMAC-SHA256** bằng khoá chung của bầy (`pi/ky_lenh.py`). Lệnh mang số thứ tự tăng theo mili giây. Xe **từ chối** gói không có chữ ký, sai chữ ký hoặc có số thứ tự cũ (bị phát lại).
1. Tạo khoá một lần: `python3 pi/ky_lenh.py --tao-khoa`. Lệnh này ghi khoá vào `~/.robotlink_khoa`.
2. Chép **cùng tệp đó** sang trạm và cả 4 xe (`scp ~/.robotlink_khoa pi@xe1.local:~/`). Không đưa tệp này lên GitHub.
3. Kiểm tra: `python3 kiem_thu/thu_ky_lenh.py`.

Chưa xong: gói dừng khẩn qua ESP-NOW (`esp32/src/main.cpp`) vẫn gắn khoá dạng chữ thường, chưa ký. Đây là bước tiếp theo, làm trong firmware.
