# Kiến biết mình ở đâu – kế hoạch SLAM (slam_toolbox) cho xe SmartEdge-4WD
**NGUYỄN SỸ HIỆP** – ICTU · Trạng thái: **KẾ HOẠCH, chưa thử trên xe** (cần 1 xe đã lắp lidar LD06)

## Vì sao cần
Định vị hiện tại (`pi/dinh_vi.py`): encoder + IMU + khớp lidar với bản đồ. Chạy được nhưng **sai số cộng dồn** và phải đặt vị trí đầu bằng tay.
slam_toolbox (gói ROS 2 chuẩn của Nav2) thêm:
- **Đóng vòng**: quay lại chỗ cũ → nhận ra → kéo cả bản đồ về khớp (hết trôi).
- **Tự định vị lại** trên bản đồ đã lưu khi bật máy.
- Bản đồ đúng thì **ghép bản đồ giữa các kiến** mới chuẩn (bước sau: GTSAM).

## Kiến trúc dự kiến (không bỏ mã cũ)
```
LD06 ──/scan──┐
ESP32 encoder+IMU → pi/xe.py ──/odom + TF odom→base_link──┐
                                                         slam_toolbox ──TF map→odom──▶ cầu nối ──▶ pi/xe.py sửa vị trí
```
- `pi/xe.py` vẫn lái, tìm đường, chạy bầy (`bay.py`). Thêm **cầu nối ROS 2** (`pi/cau_noi_ros.py`, sẽ viết) phát `/scan`, `/odom`, nhận lại vị trí đã sửa.
- Tắt cầu nối → xe chạy y như bây giờ (tuỳ chọn bật/tắt).

## Các bước khi có xe
1. Cài **Ubuntu Server 24.04 (arm64)** cho Pi 4 (ROS 2 cài dễ trên Ubuntu; Pi OS phải dùng Docker).
2. Cài ROS 2 Jazzy + `ros-jazzy-slam-toolbox` + driver LD06 (`ldlidar_stl_ros2`).
3. Khai báo TF: `base_link → laser` (vị trí LD06 trên xe, đo thật).
4. Chạy vẽ bản đồ: `ros2 launch slam_toolbox online_async_launch.py` (độ phân giải 0,05 m, tầm lidar 8 m).
5. Đi một vòng quanh nhà, quay lại điểm xuất phát → kiểm tra bản đồ có tự khớp không; lưu bản đồ.
6. Chế độ định vị trên bản đồ đã lưu; đo sai số: đặt xe ở 5 điểm đã đánh dấu, so vị trí xe báo với thực tế.
7. Đạt (sai < 5 cm) thì bật cầu nối cho cả 4 xe.

## Liên quan
- Thông số bầy chung: `xe4wd/bay_thong_so.json` · Cây hành vi: `xe4wd/cay_hanh_vi.json` · Thẻ thông tin: `web/thongtin.html`.
