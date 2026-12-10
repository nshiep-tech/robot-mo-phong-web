// GIAO THỨC Pi ↔ ESP32 (UART 921600 8N1) – NGUYỄN SỸ HIỆP, ICTU
// Khung: AA 55 | DÀI(1) | MÃ_XE(1) | LOẠI(1) | SỐ_THỨ_TỰ(1) | DỮ_LIỆU(DÀI byte) | CRC16(2, byte thấp trước)
// CRC16-CCITT (đa thức 0x1021, khởi tạo 0xFFFF) tính trên DÀI..DỮ_LIỆU. Số nguyên/số thực: little-endian.
// Python tương ứng: pi/giao_thuc.py (hai bên phải giống hệt – có bài thử tests/thu_giao_thuc.py).
#pragma once
#include <stdint.h>
#include <string.h>

#define GT_DAU1 0xAA
#define GT_DAU2 0x55
#define GT_MAX 220

enum GtLoai : uint8_t {
  GT_LENH_BANH = 0x01,   // Pi→ESP 20 Hz: v (m/s), w (rad/s), co (bit0: cho phép chạy). Cũng là nhịp sống: quá 200 ms không có → phanh
  GT_TRANG_THAI = 0x02,  // ESP→Pi 50 Hz
  GT_HIEN_THI = 0x03,    // Pi→ESP 5 Hz: mã trạng thái, hướng LED, pin %, sóng, 2 dòng chữ
  GT_CAU_HINH = 0x04,    // Pi→ESP: khoá + giá trị (chỉnh PID, tốc độ… không cần nạp lại)
  GT_NUT = 0x05,         // ESP→Pi: nút A/B
  GT_ESPNOW = 0x07,      // hai chiều: gói chuyển qua mạng ESP-NOW của bầy
  GT_TRA_LOI = 0x08,     // ESP→Pi: trả lời CAU_HINH (khoá, giá trị đang dùng)
};

// bit lỗi trong TRANG_THAI.loi
enum GtLoi : uint8_t {
  L_WATCHDOG = 0x01,  // quá 200 ms không có lệnh từ Pi → đã phanh
  L_TOF_PHANH = 0x02, // vật cản trước < ngưỡng → chặn tiến
  L_HUT_CHAN = 0x04,  // ToF sàn thấy hố/bậc → chặn tiến
  L_KET_BANH = 0x08,  // có lệnh mà encoder đứng yên 0,5 s (xem banh_ket)
  L_PIN_YEU = 0x10,
  L_IMU = 0x20,
  L_TOF = 0x40,       // một ToF không trả lời
  L_DUNG_KHAN = 0x80, // nút B giữ 2 s hoặc trạm phát lệnh dừng khẩn qua ESP-NOW
};

#pragma pack(push, 1)
struct GtLenhBanh { float v; float w; uint8_t co; };
struct GtTrangThai {
  uint32_t t_ms;
  int32_t xung[4];        // tích luỹ: 0 trước-trái, 1 sau-trái, 2 trước-phải, 3 sau-phải
  int16_t toc_banh[4];    // mrad/s đo được
  int16_t gz;             // mrad/s (con quay trục đứng, đã trừ lệch)
  int16_t yaw;            // 0,01° – hướng từ BNO085 (game rotation vector)
  int16_t ax, ay;         // mg
  uint16_t tof[4];        // mm: 0 trước-trái, 1 trước-phải, 2 sau, 3 sàn (0 = không đọc được)
  uint16_t pin_mv;
  int16_t dong_ma;
  uint8_t loi;            // GtLoi
  uint8_t banh_ket;       // bit i = bánh i kẹt
};
struct GtHienThi { uint8_t ma; uint8_t huong; uint8_t pin; uint8_t song; char dong1[20]; char dong2[26]; };
struct GtCauHinh { uint8_t khoa; float gia_tri; };
#pragma pack(pop)

// khoá cấu hình
// khoá cấu hình – Pi gửi TẤT CẢ lúc khởi động (pi/cau_hinh.py là nơi cấu hình DUY NHẤT); ESP32 lưu vào bộ nhớ trong (NVS) khi nhận K_LUU
enum GtKhoa : uint8_t {
  K_PID_P = 1, K_PID_I = 2, K_PID_FF = 3, K_VMAX = 4, K_TOF_PHANH_MM = 5, K_TOF_SAN_MM = 6, K_WATCHDOG_MS = 7,
  K_DAO_DONG_CO = 8,   // bit i = đảo chiều động cơ i
  K_XUNG_MOI_VONG = 9, K_BAN_KINH = 10, K_VET_BANH = 11,
  K_DAO_ENCODER = 12,  // bit i = đảo chiều encoder i
  K_MA_XE = 13, K_PIN_YEU_MV = 14, K_PIN_CAT_MV = 15,
  K_LUU = 30,          // ghi mọi giá trị đang dùng vào NVS (giữ qua mất điện)
  K_DOC = 31,          // gia_tri = khoá cần đọc; ESP32 trả TRA_LOI(khoá, giá trị đang dùng)
};

// mã trạng thái hiển thị (trùng web/honhat-manhinh.js)
enum GtMa : uint8_t { M_XONG = 0, M_DI, M_MUA, M_CHO, M_TRAM, M_NHAN, M_VESAC, M_SAC, M_HETPIN, M_LOI, M_BAODONG, M_KET };

static inline uint16_t gt_crc16(const uint8_t* p, int n) {
  uint16_t c = 0xFFFF;
  for (int i = 0; i < n; i++) { c ^= (uint16_t)p[i] << 8; for (int b = 0; b < 8; b++) c = (c & 0x8000) ? (uint16_t)((c << 1) ^ 0x1021) : (uint16_t)(c << 1); }
  return c;
}
// đóng khung vào out (cần ≥ n+8 byte). Trả về độ dài khung.
static inline int gt_dong(uint8_t* out, uint8_t ma_xe, uint8_t loai, uint8_t stt, const void* du, uint8_t n) {
  out[0] = GT_DAU1; out[1] = GT_DAU2; out[2] = n; out[3] = ma_xe; out[4] = loai; out[5] = stt;
  if (n) memcpy(out + 6, du, n);
  uint16_t c = gt_crc16(out + 2, n + 4); out[6 + n] = c & 0xFF; out[7 + n] = c >> 8; return n + 8;
}
// bộ tách khung theo từng byte
struct GtTach {
  uint8_t b[GT_MAX + 8]; int k = 0; int loi_crc = 0;
  // trả true khi đủ một khung hợp lệ; khi đó loai/ma_xe/stt/du/n có giá trị
  uint8_t loai, ma_xe, stt, n; const uint8_t* du;
  bool day(uint8_t x) {
    if (k == 0 && x != GT_DAU1) return false;
    if (k == 1 && x != GT_DAU2) { k = (x == GT_DAU1); return false; }
    if (k == 2 && x > GT_MAX) { k = 0; return false; }
    b[k++] = x;
    if (k >= 8 && k == b[2] + 8) {
      k = 0; uint16_t c = gt_crc16(b + 2, b[2] + 4);
      if ((c & 0xFF) != b[6 + b[2]] || (c >> 8) != b[7 + b[2]]) { loi_crc++; return false; }
      n = b[2]; ma_xe = b[3]; loai = b[4]; stt = b[5]; du = b + 6; return true;
    }
    return false;
  }
};
