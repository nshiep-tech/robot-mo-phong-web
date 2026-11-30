"""CẤU HÌNH XE THẬT – NGUYỄN SỸ HIỆP, Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
Chân GPIO theo tài liệu "Xe tăng xích mini Pi 4 – Hướng dẫn phần cứng" (đánh số BCM).
Các số ĐO TRÊN XE THẬT (đánh dấu ★) phải chạy thu/hieu_chinh.py rồi sửa lại ở đây."""

# ---------------- Chân GPIO (BCM)
AIN1, AIN2, PWMA = 5, 6, 12        # động cơ TRÁI  (TB6612 A01, A02)
BIN1, BIN2, PWMB = 16, 26, 13      # động cơ PHẢI  (TB6612 B01, B02)
STBY = 25                          # TB6612 STBY (có trở 10 kΩ xuống GND)
ENC_L = (17, 27)                   # encoder trái A, B
ENC_R = (22, 23)                   # encoder phải A, B
SONAR_TRIG, SONAR_ECHO = 24, 18    # HC-SR04 (ECHO qua cầu chia 1 kΩ / 2 kΩ)
I2C_BUS = 1                        # MPU6050 ở SDA=GPIO2, SCL=GPIO3, địa chỉ 0x68
MPU_ADDR = 0x68
INA219_ADDR = 0x40                 # (tùy chọn) cảm biến dòng/áp INA219 để đo pin – không có thì để nguyên, chương trình tự bỏ qua

# ---------------- Đảo chiều (nếu bánh/encoder quay ngược thì đổi True/False)
DAO_DONG_CO_TRAI = False
DAO_DONG_CO_PHAI = False
DAO_ENCODER_TRAI = False
DAO_ENCODER_PHAI = False

# ---------------- Thông số cơ khí ★
XUNG_MOI_MET_TRAI = 2400.0         # ★ số xung encoder khi xe đi được 1 m (thu/hieu_chinh.py --met)
XUNG_MOI_MET_PHAI = 2400.0         # ★
B_HIEU_DUNG = 0.105                # ★ khoảng cách 2 xích hiệu dụng (m) – xe xích trượt khi quay nên lớn hơn đo thước
VMAX = 0.22                        # ★ tốc độ thẳng lớn nhất thật (m/s) ở PWM 100 %
PWM_TOI_DA = 0.8                   # giới hạn PWM để bảo vệ TB6612 (1,2 A/kênh)

# ---------------- Bộ não (giống lab mô phỏng)
BO_NAO = "../web/brains/ban2_phat_lui.json"   # bản 2 – đi tiến (KHÔNG dùng bản 1: lùi 96 % số bước)
V_NAO = 0.30                       # bộ não học với v_max 0,30 m/s, w_max 1,5 rad/s → được thu nhỏ theo VMAX xe thật
W_NAO = 1.50
GIOI_HAN_TOC_DO = 0.6              # chạy thử: chỉ dùng 60 % tốc độ; quen rồi tăng dần lên 1.0
TAN_SO = 10                        # Hz – vòng điều khiển, đúng như lúc huấn luyện

# ---------------- An toàn
SIEU_AM_TAM = 2.0                  # m
DUNG_AN_TOAN = 0.15                # m – vật gần hơn thì cấm đi tiến (giống lớp an toàn trong mô phỏng)
TOI_DICH = 0.20                    # m – sai số chấp nhận khi tới đích
MAT_KET_NOI_DUNG = 1.0             # s – không đọc được siêu âm quá lâu thì dừng xe

# ---------------- Pin (pin 3S: 12,6 V đầy – 9,6 V cạn)
PIN_DAY, PIN_CAN = 12.6, 9.6
PIN_VE_SAC = 10                    # % – dưới mức này tự về đế sạc (vị trí TRAM)
TRAM = (0.0, 0.0)                  # vị trí đế sạc = chỗ đặt xe lúc bật (gốc tọa độ)

# ---------------- Bảng điều khiển trên điện thoại
CONG_WEB = 8080
