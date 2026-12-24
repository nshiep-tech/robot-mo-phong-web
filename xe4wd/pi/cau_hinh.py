"""CẤU HÌNH xe SmartEdge-4WD – NƠI CẤU HÌNH DUY NHẤT cho cả Pi lẫn ESP32. NGUYỄN SỸ HIỆP, ICTU.
Mã xe, chỗ đỗ và số đo khác nhau giữa các xe nằm ở bang_xe.json (xe tự nhận theo seri Pi). Sửa ★ sau khi đo bằng thu/*.py. Lúc khởi động, xe.py tự gửi mục "ESP32" xuống ESP32, đối chiếu và lưu vào bộ nhớ trong của ESP32.
(Không cần sửa esp32/include/cau_hinh.h nữa, trừ khi nối chân khác.)"""
MA_XE = 1                          # chỉ dùng khi seri Pi chưa có trong bang_xe.json (thử 1 xe) – bình thường KHÔNG sửa ở đây
VI_TRI_DAU = (0.0, 0.0, 0.0)       # (x m, y m, hướng rad) – như trên, bang_xe.json ghi đè

# ---- cổng
CONG_ESP32 = "/dev/serial0"; BAUD_ESP32 = 921600
CONG_LIDAR = "/dev/ttyUSB0"; BAUD_LIDAR = 230400
CHE_DO = "tram"            # "tram" = có trạm (mặc định cũ) · "bay" = BẦY NGANG HÀNG không trạm (pi/bay.py, xem tai_lieu/mang_luoi.md)
CONG_BAY = 47100; BROADCAST_BAY = "10.47.0.255"   # mạng mesh bat0 10.47.0.x
MAT_BAY_DUNG = 60          # chế độ bầy: mất liên lạc mọi xe quá 60 s khi đang đi → tự về tổ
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

# ---- ESP32 (tự đồng bộ xuống lúc khởi động – không cần nạp lại firmware khi đổi)
PID_P = 0.06; PID_I = 0.8; PID_FF = 0.024   # ★ chỉnh bằng thu/chinh_pid.py
VMAX = 0.55                                 # m/s – bằng bộ lái đã huấn luyện
WATCHDOG_MS = 200
TOF_PHANH_MM = 100; TOF_SAN_MM = 60
DAO_DONG_CO = (0, 0, 1, 1)                  # ★ trước-trái, sau-trái, trước-phải, sau-phải (thu/thu_dong_co.py)
DAO_ENCODER = (0, 0, 1, 1)                  # ★
PIN_YEU_MV = 10200; PIN_CAT_MV = 9600

# ---- xe tự nhận tên theo seri Pi (bang_xe.json ghi đè MA_XE, VI_TRI_DAU và số đo riêng) – PHẢI ở cuối tệp
import nhan_xe as _nhan_xe
DA_NHAN_XE, BAO_NHAN_XE = _nhan_xe.nhan(globals())
def dat_xe(ma): _nhan_xe.ap_dung(globals(), ma, _nhan_xe.doc_bang(hop_le=globals()))     # ép làm xe số `ma` (xe.py --ma)
