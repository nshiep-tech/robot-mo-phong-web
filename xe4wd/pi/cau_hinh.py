"""CẤU HÌNH xe SmartEdge-4WD (Pi 4) – NGUYỄN SỸ HIỆP, ICTU. Sửa ★ cho từng xe / sau khi đo bằng thu/*.py."""
MA_XE = 1                          # ★ R1..R4 – trùng MA_XE trong esp32/include/cau_hinh.h
VI_TRI_DAU = (0.0, 0.0, 0.0)       # ★ (x m, y m, hướng rad) của xe khi đặt trên đế sạc – hệ toạ độ chung của trạm

# ---- cổng
CONG_ESP32 = "/dev/serial0"; BAUD_ESP32 = 921600
CONG_LIDAR = "/dev/ttyUSB0"; BAUD_LIDAR = 230400
IP_TRAM = "192.168.4.1"; CONG_TRAM = 47000      # trạm phát Wi-Fi TRAM-BAYROBOT, máy chủ trạm nghe UDP 47000

# ---- cơ khí (★ đo lại)
BAN_KINH_BANH = 0.0325; VET_BANH = 0.16; XUNG_MOI_VONG = 1400.0
GOC_LIDAR_0 = 0.0                  # ★ độ: góc LD06 đo được khi vật nằm thẳng trước mũi xe (thu/thu_lidar.py)
LIDAR_DX = 0.035                   # lidar trước tâm xe 3,5 cm (giống mô phỏng)

# ---- bộ lái ĐÃ HUẤN LUYỆN (mujoco/ketqua/huan_luyen.json – tham_so_hoc): kp, vmax, kn, an
THAM_SO_LAI = (4.883810766635228, 0.5499999999999999, 0.7218615890508245, 0.15966029937904763)
RMAX = 4.0                         # m – tầm lidar cắt giống lúc huấn luyện
TAN_SO = 20                        # Hz vòng điều khiển (giống mô phỏng DT_DK = 0,05 s)

# ---- bản đồ & tìm đường
O_BAN_DO = 0.05                    # m – ô bản đồ lidar (định vị)
O_DUONG = 0.10                     # m – ô tìm đường (giống luoi.js)
BAN_KINH_XE = 0.13                 # nửa đường chéo thân 17,6 × 18 cm
KICH_THUOC = (24.0, 24.0)          # m – vùng bản đồ tối đa, tâm là đế sạc
TEP_BAN_DO = "/home/pi/xe4wd/ban_do.npz"

# ---- pin (3S)
PIN_DAY_MV = 12600; PIN_CAN_MV = 9900
PIN_PHAN_TRAM_M = 0.05             # % pin mất mỗi mét (★ đo thật) – dùng để tính đủ pin về trạm
PIN_DU_PHONG = 8                   # % để thêm khi quyết định về sạc
