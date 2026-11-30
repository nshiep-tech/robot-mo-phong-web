# Mã nguồn robot xe xích – nạp vào Raspberry Pi 4
**NGUYỄN SỸ HIỆP** – Trường ĐH Công nghệ Thông tin và Truyền thông, ĐH Thái Nguyên

Cùng bộ não PPO, lớp an toàn và lớp gỡ kẹt với lab mô phỏng (`../web`). Phần cứng theo tài liệu *Xe tăng xích mini Pi 4*:
TB6612FNG, 2× JGA25-370 có encoder, MPU6050, HC-SR04, pin 3S (tùy chọn INA219 để đo pin).

## Có gì
| Tệp | Lớp | Việc |
|---|---|---|
| `cau_hinh.py` | – | Chân GPIO, thông số xe (★ phải đo lại), tốc độ, an toàn, pin |
| `phan_cung.py` | 9 | Động cơ, encoder, siêu âm, MPU6050, INA219; **bản giả lập** để thử trên máy tính |
| `dinh_vi.py` | 4 | Vị trí từ encoder + con quay (gốc = chỗ đặt xe lúc bật) |
| `bo_nao.py` | 7 | Đọc `web/brains/*.json`, 12 đầu vào giống hệt lúc huấn luyện |
| `go_ket.py` | 7 | Gỡ kẹt góc: lùi → quét → hướng thoáng → nhớ điểm kẹt |
| `robot.py` | 1–2 | Vòng 10 Hz, hiểu lệnh tiếng Việt, chuỗi lệnh, tự về đế sạc khi pin < 10 % |
| `bang_dieu_khien.html` | 1 | Bảng điều khiển trên điện thoại (cổng 8080) |
| `thu/` | – | Thử động cơ, cảm biến, đo thông số |

## Nạp vào Pi (làm theo thứ tự)
```bash
# 1. Lấy mã (Pi có mạng)
cd ~ && git clone https://github.com/nshiep-tech/robot-mo-phong-web.git
cd robot-mo-phong-web/pi && ./cai_dat.sh

# 2. KÊ XE cho xích quay tự do, thử động cơ – bên nào ngược thì sửa DAO_DONG_CO_* trong cau_hinh.py
cd thu && python3 thu_dong_co.py
# 3. Thử cảm biến (để xe đứng yên 2 s đầu)
python3 thu_cam_bien.py
# 4. Đặt xe xuống sàn, đo thông số rồi ghi vào cau_hinh.py
python3 hieu_chinh.py --met      # → XUNG_MOI_MET_TRAI/PHAI, VMAX
python3 hieu_chinh.py --quay     # → B_HIEU_DUNG
# 5. Chạy robot
cd .. && python3 robot.py
```
Thử trước trên máy tính (không cần Pi): `python3 robot.py --gia-lap` (cần `pip install numpy`).

## Ra lệnh
Gõ trong cửa sổ dòng lệnh, hoặc mở `http://pi.local:8080` trên điện thoại (cùng mạng).
`tiến 1` · `lùi 0.3` · `quay trái 90` · `quay phải 45` · `quét` · `tới 1.5 0.5` (tọa độ m) · `chờ 3 giây` · `về trạm` · `dừng`
Nối nhiều bước bằng **rồi** hoặc dấu phẩy: `tiến 1 rồi quay trái 90, tiến 1, về trạm`.

## Tự chạy khi bật Pi
```bash
sudo cp robot.service /etc/systemd/system/ && sudo systemctl enable --now robot
journalctl -u robot -f      # xem nhật ký
```

## Lưu ý an toàn
- Lần đầu chạy để `GIOI_HAN_TOC_DO = 0.6`, sàn trống, tay sẵn sàng tắt công tắc nguồn.
- Lớp an toàn: vật gần < 15 cm thì cấm tiến; mất tín hiệu siêu âm > 1 s thì dừng; Ctrl+C luôn tắt động cơ.
- Không có INA219 thì không đo được pin → chức năng tự về sạc không chạy (bảng điều khiển ghi “không đo”).

## Chưa có trên xe thật (đã có trong mô phỏng)
YOLO/camera (đầu vào YOLO để 0 – bộ não chỉ dựa vào siêu âm), bản đồ phòng + mốc ArUco, lidar, UWB, mạng mesh nhiều robot (cần thêm phần cứng LoRa/ESP32).
