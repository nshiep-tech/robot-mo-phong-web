// CẤU HÌNH ESP32 – NGUYỄN SỸ HIỆP, ICTU.
// TỪ BẢN NÀY: các thông số đánh dấu ◆ chỉ là MẶC ĐỊNH lần nạp đầu. Pi gửi giá trị thật từ pi/cau_hinh.py lúc khởi động và ESP32 LƯU vào bộ nhớ trong (NVS).
// → Anh chỉ cần sửa pi/cau_hinh.py. Ở tệp này chỉ còn phải sửa SƠ ĐỒ CHÂN (nếu nối khác) và mục ESP-NOW (giống trạm).
#pragma once
#define MA_XE 1                    //  R1..R4 – mỗi xe một số   // ◆

// ---- chân (xem tai_lieu/so_do_chan.md)
static const int CHAN_PWM[4] = {4, 7, 17, 9};      // 0 trước-trái, 1 sau-trái, 2 trước-phải, 3 sau-phải
static const int CHAN_IN1[4] = {5, 15, 18, 10};
static const int CHAN_IN2[4] = {6, 16, 8, 11};
static const int CHAN_ENC_A[4] = {13, 21, 48, 2};
static const int CHAN_ENC_B[4] = {14, 47, 1, 42};
#define CHAN_SDA 38
#define CHAN_SCL 39
static const int CHAN_XSHUT[3] = {40, 41, 46};      // ToF trước-trái, trước-phải, sau (ToF sàn không có XSHUT)
static const uint8_t DIA_CHI_TOF[4] = {0x30, 0x31, 0x32, 0x2A};   // ToF sàn khởi động ở 0x29 rồi được đổi sang 0x2A trước khi bật 3 ToF kia
#define CHAN_PI_TX 12
#define CHAN_PI_RX 3
#define BAUD_PI 921600
#define CHAN_LED 0
#define SO_LED 12
#define CHAN_NUT_A 43
#define CHAN_NUT_B 44

// ---- thông số cơ khí (★ đo lại)
#define BAN_KINH_BANH 0.0325f       // m   // ◆
#define VET_BANH 0.16f              // m – khoảng cách tâm bánh trái ↔ phải   // ◆
#define XUNG_MOI_VONG 1400.0f       //  N20 1:100, encoder 7 cực ×4 cạnh ×(tỉ số thật) – đo bằng thu_dong_co.py   // ◆
static const int DAO_DONG_CO[4] = {0, 0, 1, 1};     //  bên phải lắp ngược chiều → đảo   // ◆
static const int DAO_ENCODER[4] = {0, 0, 1, 1};   // ◆

// ---- điều khiển & an toàn
#define TAN_SO_PID 200              // Hz
#define PID_P 0.06f                 //  PWM (0..1) trên mỗi rad/s sai số   // ◆
#define PID_I 0.8f   // ◆
#define PID_FF 0.024f               // PWM trên mỗi rad/s mong muốn (≈ 1/ tốc độ không tải)   // ◆
#define VMAX 0.55f                  // m/s – bằng bộ lái đã huấn luyện   // ◆
#define WMAX 3.0f                   // rad/s
#define GIA_TOC_THUONG 60.f         // rad/s² bánh: dừng/tăng tốc thường (~0,7 s từ tốc độ tối đa về 0)   // ◆
#define GIA_TOC_KHAN 250.f          // rad/s² bánh: dừng khẩn / phanh ToF / mất Pi (~0,17 s), không tức thời   // ◆
#define WATCHDOG_MS 200   // ◆
#define TOF_PHANH_MM 100            // vật trước < 10 cm → chặn tiến   // ◆
#define TOF_SAN_MM 60               // ToF sàn đo > 6 cm (bình thường ~3 cm) → hố/bậc → chặn tiến   // ◆
#define PIN_YEU_MV 10200   // ◆
#define PIN_CAT_MV 9600             // dưới mức này: chỉ cho phép dừng   // ◆

// ---- ESP-NOW (bầy)
#define KENH_WIFI 6                 // ★ trùng kênh Wi-Fi do trạm phát
static const uint8_t MAC_TRAM[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};  // ★ MAC ESP32 của trạm (để FF… = phát quảng bá)
static const char KHOA_BAY[17] = "ictu-bay-0000000";                     // ★ 16 ký tự, giống trạm – gắn vào mọi gói
