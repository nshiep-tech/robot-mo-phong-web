# Sơ đồ chân & nguồn – xe SmartEdge-4WD (mục 1–4)
**NGUYỄN SỸ HIỆP** – Trường ĐH Công nghệ Thông tin và Truyền thông (ICTU), ĐH Thái Nguyên

> Bản nháp theo đúng linh kiện trong bảng mua sắm. Anh **đối chiếu với linh kiện thật** trước khi hàn; sửa ở đây thì sửa luôn `esp32/include/cau_hinh.h`.

## 1. ESP32-S3-DevKitC-1 (N16R8 hoặc N8R8)
> **Bo 2 cổng Type-C:** cổng **USB** (chân 19/20, nối thẳng chip) dùng để nạp & xem nhật ký; cổng **COM/UART** (qua chip CH343, chân 43/44) **không dùng** vì 43/44 là nút A/B.
> **Đèn RGB trên bo** nối GPIO48 (bo v1.0) hoặc GPIO38 (v1.1) – xem chữ in cạnh đèn. Chân đó vẫn dùng được cho encoder/I2C (đèn chỉ nháy linh tinh, không hại), nhưng nếu muốn gọn có thể gỡ điện trở/đèn.
Tránh chân khởi động nguy hiểm (45), chân USB (19, 20), chân PSRAM (35–37).

| Chức năng | Chân ESP32 | Nối tới | Ghi chú |
|---|---|---|---|
| Động cơ trước trái – PWM / IN1 / IN2 | 4 / 5 / 6 | TB6612 #1 kênh A | PWM 20 kHz |
| Động cơ sau trái – PWM / IN1 / IN2 | 7 / 15 / 16 | TB6612 #1 kênh B | |
| Động cơ trước phải – PWM / IN1 / IN2 | 17 / 18 / 8 | TB6612 #2 kênh A | |
| Động cơ sau phải – PWM / IN1 / IN2 | 9 / 10 / 11 | TB6612 #2 kênh B | |
| STBY cả 2 TB6612 | nối 3,3 V | | dừng bằng PWM = 0 (hãm) |
| Encoder trước trái A / B | 13 / 14 | N20 Hall | đếm bằng bộ PCNT phần cứng |
| Encoder sau trái A / B | 21 / 47 | | |
| Encoder trước phải A / B | 48 / 1 | | |
| Encoder sau phải A / B | 2 / 42 | | |
| I2C SDA / SCL | 38 / 39 | 4×VL53L1X, BNO085, INA219, OLED SH1106 | trở kéo lên 4,7 kΩ (thường có sẵn trên mạch) |
| XSHUT ToF trước-trái / trước-phải / sau | 40 / 41 / 46 | VL53L1X | ToF nhìn xuống sàn để XSHUT treo cao (bật sẵn) |
| UART tới Pi: TX / RX | 12 / 3 | Pi GPIO15 (RX) / GPIO14 (TX) | 921 600 baud, **chung GND** |
| LED WS2812 (12 bóng) | 0 | DIN | có điện trở 330 Ω nối tiếp |
| Nút A / Nút B | 43 / 44 | nút nhấn xuống GND | kéo lên trong; **nạp/giám sát qua cổng USB "USB" (chân 19/20), không dùng cổng "UART"** |

Địa chỉ I2C: ToF sau khi đổi 0x30 (trước-trái), 0x31 (trước-phải), 0x32 (sau), 0x2A (xuống sàn – firmware tự đổi từ 0x29) · BNO085 0x4A · INA219 0x40 · OLED 0x3C.

## 2. Pi 4 ↔ ESP32 ↔ Lidar
| Đường | Pi 4 | Thiết bị | Ghi chú |
|---|---|---|---|
| UART ESP32 | GPIO14 TX (chân 8) → ESP32 RX 3; GPIO15 RX (chân 10) ← ESP32 TX 12 | `/dev/serial0` | tắt console nối tiếp: `raspi-config` → Interface → Serial: login **No**, phần cứng **Yes** |
| Lidar LD06 | USB (qua mạch CP2102 kèm lidar) | `/dev/ttyUSB0` | 230 400 baud; dây PWM lidar để hở (tự quay 10 Hz) |
| Camera | cổng CSI | | |
| GND | chân 6 | GND chung toàn xe | |

Cả hai đều mức 3,3 V, nối thẳng, không cần chuyển mức.

## 3. Nguồn
```
Pin 3S 18650 (9,6–12,6 V) ─ BMS 3S ─ cầu chì 7,5 A ─ công tắc ─┬─ INA219 (đo) ─┬─ VM của 2× TB6612 (động cơ N20 12 V)
                                                               │                └─ XL4015 → 5,1 V / 5 A ─┬─ Pi 4 (chân 2 & 4, hoặc USB-C)
                                                               │                                          ├─ ESP32 (chân 5V)
                                                               │                                          └─ LED WS2812, lidar (qua USB Pi)
                                                               └─ (đế sạc: 2 tiếp điểm pogo song song với cực pin qua BMS)
```
* Tụ 470 µF ở VM mỗi TB6612 và 1000 µF ở ngõ ra XL4015 – chống sụt áp khi 4 động cơ cùng khởi động (lỗi "sụt áp" trong mô phỏng).
* VCC logic TB6612 = 3,3 V từ ESP32.
* **Chống xung ngược khi dừng:** thêm điốt TVS **SMBJ13A** (1 chiều, chịu 13 V; TB6612 chỉ chịu tối đa 15 V nên không dùng loại 15 V) giữa +12 V và GND **sát chân VM của hai TB6612**, và tụ gốm 100 nF cạnh mỗi tụ 470 µF. Firmware cũng giảm tốc dần (`GIA_TOC_THUONG` ≈ 0,7 s, `GIA_TOC_KHAN` ≈ 0,17 s) thay vì cắt đột ngột.
* Không cấp 5 V cho Pi qua cổng USB-C **và** chân 5 V cùng lúc.

## 4. Lidar LD06
* Đặt ở tâm trước, **cách tâm xe 3,5 cm về phía trước** (giống mô phỏng `LIDAR_DX`), cao hơn mọi chi tiết khác.
* Mũi tên/dây cáp của LD06 quay về **phía trước** xe. Góc lệch thật đo bằng `pi/thu/thu_lidar.py` rồi ghi vào `GOC_LIDAR_0` trong `pi/cau_hinh.py`.
* Tầm hữu ích 0,02–12 m; phần mềm cắt ở 4 m như lúc huấn luyện.
