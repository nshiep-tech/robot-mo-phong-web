// FIRMWARE ESP32-S3 – TẦNG PHẢN XẠ xe SmartEdge-4WD (mục 5–11)
// NGUYỄN SỸ HIỆP – Trường ĐH Công nghệ Thông tin và Truyền thông (ICTU), ĐH Thái Nguyên
//
// Việc của ESP32 (không chờ Pi):
//   • PID tốc độ 4 bánh 200 Hz (encoder đếm bằng PCNT phần cứng)
//   • WATCHDOG: 200 ms không có lệnh từ Pi → phanh, LED đỏ "MẤT PI"
//   • PHANH ToF: vật trước < 10 cm → chặn tiến; ToF sàn thấy hố → chặn tiến (lùi/xoay vẫn được)
//   • Phát hiện kẹt bánh, pin yếu (INA219), dừng khẩn từ nút B hoặc từ trạm (ESP-NOW)
//   • LED 12 bóng + OLED 128×64 + 2 nút: hiển thị theo mã trạng thái Pi gửi (giống màn hình mô phỏng)
//   • Gửi trạng thái cho Pi 50 Hz; chuyển gói ESP-NOW ↔ Pi
#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <driver/pcnt.h>
#include <VL53L1X.h>
#include <Adafruit_BNO08x.h>
#include <Adafruit_INA219.h>
#include <Adafruit_NeoPixel.h>
#include <U8g2lib.h>
#include <Preferences.h>
#include "cau_hinh.h"
#include "giao_thuc.h"

// ------------------------------------------------------------ trạng thái chung
// Giá trị trong cau_hinh.h chỉ là MẶC ĐỊNH lần đầu; sau đó dùng giá trị Pi gửi xuống / đã lưu NVS
static float pidP = PID_P, pidI = PID_I, pidFF = PID_FF, vMax = VMAX;
static uint16_t tofPhanh = TOF_PHANH_MM, tofSan = TOF_SAN_MM, wdMs = WATCHDOG_MS;
static float xungMoiVong = XUNG_MOI_VONG, banKinh = BAN_KINH_BANH, vetBanh = VET_BANH;
static uint8_t daoDC = 0, daoEnc = 0, maXe = MA_XE; static uint16_t pinYeu = PIN_YEU_MV, pinCat = PIN_CAT_MV;
Preferences nvs;
static float lenhV = 0, lenhW = 0; static bool choChay = false; static uint32_t tLenh = 0;
static int32_t xung[4] = {0}; static int16_t pcntCu[4] = {0};
static float tocDo[4] = {0}, tichPhan[4] = {0}, muc[4] = {0};
static float ketDem[4] = {0}; static uint8_t banhKet = 0;
static uint16_t tof[4] = {0}; static bool tofCo[4] = {false};
static float gz = 0, yawDo = 0, ax = 0, ay = 0; static bool imuCo = false;
static uint16_t pinMv = 12000; static int16_t dongMa = 0; static bool inaCo = false;
static uint8_t loi = 0; static bool dungKhan = false;
static GtHienThi hien = {M_CHO, 0, 100, 1, "Khoi dong", "cho Pi..."};
static uint8_t stt = 0;

VL53L1X tofS[4];
Adafruit_BNO08x bno(-1);
Adafruit_INA219 ina(0x40);
Adafruit_NeoPixel led(SO_LED, CHAN_LED, NEO_GRB + NEO_KHZ800);
U8G2_SH1106_128X64_NONAME_F_HW_I2C oled(U8G2_R0, U8X8_PIN_NONE);
GtTach tach;

// ------------------------------------------------------------ gửi cho Pi
static void guiPi(uint8_t loai, const void* du, uint8_t n) {
  uint8_t b[GT_MAX + 8]; int k = gt_dong(b, maXe, loai, stt++, du, n); Serial1.write(b, k);
}

// ------------------------------------------------------------ động cơ
static void datDongCo(int i, float u) {             // u ∈ [-1, 1]
  if (daoDC >> i & 1) u = -u; u = constrain(u, -1.f, 1.f);
  int duty = (int)(fabsf(u) * 1023);
  if (duty < 8) { digitalWrite(CHAN_IN1[i], HIGH); digitalWrite(CHAN_IN2[i], HIGH); ledcWrite(i, 0); return; }   // hãm ngắn mạch
  digitalWrite(CHAN_IN1[i], u > 0); digitalWrite(CHAN_IN2[i], u < 0); ledcWrite(i, duty);
}
static void khoiDongCo() {
  for (int i = 0; i < 4; i++) { pinMode(CHAN_IN1[i], OUTPUT); pinMode(CHAN_IN2[i], OUTPUT); ledcSetup(i, 20000, 10); ledcAttachPin(CHAN_PWM[i], i); datDongCo(i, 0); }
  const pcnt_unit_t U[4] = {PCNT_UNIT_0, PCNT_UNIT_1, PCNT_UNIT_2, PCNT_UNIT_3};
  for (int i = 0; i < 4; i++) {                    // giải mã cầu phương ×4 bằng 2 kênh PCNT
    for (int ch = 0; ch < 2; ch++) {
      pcnt_config_t c = {};
      c.pulse_gpio_num = ch ? CHAN_ENC_B[i] : CHAN_ENC_A[i]; c.ctrl_gpio_num = ch ? CHAN_ENC_A[i] : CHAN_ENC_B[i];
      c.channel = ch ? PCNT_CHANNEL_1 : PCNT_CHANNEL_0; c.unit = U[i];
      c.pos_mode = ch ? PCNT_COUNT_DEC : PCNT_COUNT_INC; c.neg_mode = ch ? PCNT_COUNT_INC : PCNT_COUNT_DEC;
      c.lctrl_mode = PCNT_MODE_REVERSE; c.hctrl_mode = PCNT_MODE_KEEP; c.counter_h_lim = 32767; c.counter_l_lim = -32768;
      pcnt_unit_config(&c);
    }
    pcnt_set_filter_value(U[i], 100); pcnt_filter_enable(U[i]); pcnt_counter_pause(U[i]); pcnt_counter_clear(U[i]); pcnt_counter_resume(U[i]);
  }
}
static void docEncoder(float dt) {
  const pcnt_unit_t U[4] = {PCNT_UNIT_0, PCNT_UNIT_1, PCNT_UNIT_2, PCNT_UNIT_3};
  for (int i = 0; i < 4; i++) {
    int16_t v; pcnt_get_counter_value(U[i], &v); int16_t d = (int16_t)(v - pcntCu[i]); pcntCu[i] = v;   // tràn int16 tự xử lý
    if (daoEnc >> i & 1) d = -d; xung[i] += d;
    float w = d / xungMoiVong * 2 * PI / dt; tocDo[i] = 0.7f * tocDo[i] + 0.3f * w;   // lọc nhẹ
  }
}

// ------------------------------------------------------------ PID 200 Hz + an toàn
static float muonMem[4] = {0};                     // tốc độ mong muốn đã qua giới hạn gia tốc (rad/s)
static void vongPID(float dt) {
  docEncoder(dt);
  uint32_t now = millis();
  bool mat = now - tLenh > wdMs; if (mat) loi |= L_WATCHDOG; else loi &= ~L_WATCHDOG;
  float v = (mat || !choChay || dungKhan) ? 0 : constrain(lenhV, -vMax, vMax);
  float w = (mat || !choChay || dungKhan) ? 0 : constrain(lenhW, -WMAX, WMAX);
  // phanh ToF: chỉ chặn chiều TIẾN (lùi, xoay tại chỗ vẫn cho phép để thoát kẹt)
  uint16_t truoc = 9999; for (int k = 0; k < 2; k++) if (tofCo[k] && tof[k] > 0) truoc = min(truoc, tof[k]);
  if (truoc < tofPhanh) { loi |= L_TOF_PHANH; if (v > 0) v = 0; } else loi &= ~L_TOF_PHANH;
  if (tofCo[3] && tof[3] > tofSan) { loi |= L_HUT_CHAN; if (v > 0) v = 0; } else loi &= ~L_HUT_CHAN;
  if (tofCo[2] && tof[2] > 0 && tof[2] < tofPhanh && v < 0) v = 0;
  if (inaCo && pinMv < pinCat) { v = 0; w = 0; }
  const float muonTrai = (v - w * vetBanh / 2) / banKinh, muonPhai = (v + w * vetBanh / 2) / banKinh;
  banhKet = 0;
  // giới hạn gia tốc: dừng/đổi chiều mượt, tránh cú giật dòng và điện áp ngược làm sụt nguồn Pi/ESP32.
  // Dừng khẩn, mất Pi, ToF phanh, hụt chân, pin yếu: cho phép giảm tốc nhanh hơn (vẫn không tức thời).
  const bool khan = mat || dungKhan || (loi & (L_TOF_PHANH | L_HUT_CHAN)) || (inaCo && pinMv < pinCat);
  const float dMax = (khan ? GIA_TOC_KHAN : GIA_TOC_THUONG) * dt;
  for (int i = 0; i < 4; i++) {
    float dich = i < 2 ? muonTrai : muonPhai;
    muonMem[i] += constrain(dich - muonMem[i], -dMax, dMax);
    float muon = muonMem[i], sai = muon - tocDo[i];
    if (muon == 0 && fabsf(tocDo[i]) < 0.5f) { tichPhan[i] = 0; muc[i] = 0; datDongCo(i, 0); ketDem[i] = 0; continue; }
    tichPhan[i] = constrain(tichPhan[i] + sai * dt, -0.6f / max(pidI, 1e-3f), 0.6f / max(pidI, 1e-3f));
    muc[i] = constrain(pidFF * muon + pidP * sai + pidI * tichPhan[i], -1.f, 1.f); datDongCo(i, muc[i]);
    // kẹt bánh: lệnh đủ lớn mà bánh gần như đứng yên 0,5 s
    if (fabsf(muon) > 3 && fabsf(tocDo[i]) < 0.4f) ketDem[i] += dt; else ketDem[i] = 0;
    if (ketDem[i] > 0.5f) banhKet |= 1 << i;
  }
  if (banhKet) loi |= L_KET_BANH; else loi &= ~L_KET_BANH;
}

// ------------------------------------------------------------ cảm biến
static void khoiCamBien() {
  Wire.begin(CHAN_SDA, CHAN_SCL, 400000);
  for (int k = 0; k < 3; k++) { pinMode(CHAN_XSHUT[k], OUTPUT); digitalWrite(CHAN_XSHUT[k], LOW); }
  delay(10);
  // ToF sàn (không XSHUT) đang ở 0x29 → đổi các ToF khác lần lượt rồi giữ ToF sàn ở 0x29
  tofS[3].setTimeout(30); tofCo[3] = tofS[3].init(); if (tofCo[3]) { tofS[3].setDistanceMode(VL53L1X::Short); tofS[3].setMeasurementTimingBudget(20000); tofS[3].setAddress(0x2A); tofS[3].startContinuous(20); }
  for (int k = 0; k < 3; k++) {
    digitalWrite(CHAN_XSHUT[k], HIGH); delay(5); tofS[k].setTimeout(30);
    tofCo[k] = tofS[k].init(); if (!tofCo[k]) continue;
    tofS[k].setAddress(DIA_CHI_TOF[k]); tofS[k].setDistanceMode(VL53L1X::Short); tofS[k].setMeasurementTimingBudget(20000); tofS[k].startContinuous(20);
  }
  imuCo = bno.begin_I2C(0x4A, &Wire); if (imuCo) { bno.enableReport(SH2_GAME_ROTATION_VECTOR, 10000); bno.enableReport(SH2_GYROSCOPE_CALIBRATED, 10000); bno.enableReport(SH2_LINEAR_ACCELERATION, 20000); }
  inaCo = ina.begin(&Wire);
  if (!imuCo) loi |= L_IMU; for (int k = 0; k < 4; k++) if (!tofCo[k]) loi |= L_TOF;
}
static void docCamBien() {
  for (int k = 0; k < 4; k++) if (tofCo[k] && tofS[k].dataReady()) { uint16_t d = tofS[k].read(false); tof[k] = (tofS[k].ranging_data.range_status == VL53L1X::RangeValid) ? d : 0; }
  if (imuCo) { sh2_SensorValue_t e; int n = 0;
    while (n++ < 4 && bno.getSensorEvent(&e)) {
      if (e.sensorId == SH2_GYROSCOPE_CALIBRATED) gz = e.un.gyroscope.z;
      else if (e.sensorId == SH2_GAME_ROTATION_VECTOR) { float r = e.un.gameRotationVector.real, i = e.un.gameRotationVector.i, j = e.un.gameRotationVector.j, kk = e.un.gameRotationVector.k;
        yawDo = atan2f(2 * (r * kk + i * j), 1 - 2 * (j * j + kk * kk)) * 180 / PI; }
      else if (e.sensorId == SH2_LINEAR_ACCELERATION) { ax = e.un.linearAcceleration.x; ay = e.un.linearAcceleration.y; }
    }
    if (bno.wasReset()) { bno.enableReport(SH2_GAME_ROTATION_VECTOR, 10000); bno.enableReport(SH2_GYROSCOPE_CALIBRATED, 10000); bno.enableReport(SH2_LINEAR_ACCELERATION, 20000); }
  }
}
static void docPin() {
  if (!inaCo) return; pinMv = (uint16_t)(ina.getBusVoltage_V() * 1000); dongMa = (int16_t)ina.getCurrent_mA();
  if (pinMv < pinYeu) loi |= L_PIN_YEU; else if (pinMv > pinYeu + 200) loi &= ~L_PIN_YEU;
}
static void guiTrangThai() {
  GtTrangThai s; s.t_ms = millis();
  for (int i = 0; i < 4; i++) { s.xung[i] = xung[i]; s.toc_banh[i] = (int16_t)(tocDo[i] * 1000); s.tof[i] = tofCo[i] ? tof[i] : 0; }
  s.gz = (int16_t)(gz * 1000); s.yaw = (int16_t)(yawDo * 100); s.ax = (int16_t)(ax / 9.81f * 1000); s.ay = (int16_t)(ay / 9.81f * 1000);
  s.pin_mv = pinMv; s.dong_ma = dongMa; s.loi = loi | (dungKhan ? L_DUNG_KHAN : 0); s.banh_ket = banhKet;
  guiPi(GT_TRANG_THAI, &s, sizeof s);
}

// ------------------------------------------------------------ hiển thị (LED + OLED) – cùng bảng mã với web/honhat-manhinh.js
static uint32_t mau(uint8_t r, uint8_t g, uint8_t b, float a) { return led.Color(r * a, g * a, b * a); }
static void veLed(uint32_t t) {
  uint8_t ma = hien.ma; bool matPi = loi & L_WATCHDOG;
  if (dungKhan) ma = M_LOI; if (matPi) ma = M_LOI;
  float s = t / 1000.0f;
  for (int i = 0; i < SO_LED; i++) {
    uint32_t c = 0;
    switch (ma) {
      case M_LOI: c = ((t / 125) % 2) ? mau(227, 18, 27, 1) : 0; break;
      case M_BAODONG: c = (((t / 160) + i) % 2) ? mau(227, 18, 27, 1) : mau(31, 95, 214, 1); break;
      case M_KET: c = (((i - (int)(t / 70)) % 12 + 12) % 12 < 4) ? mau(227, 18, 27, 1) : mau(240, 140, 0, 0.6f); break;
      case M_HETPIN: c = i == 0 ? mau(227, 18, 27, 0.45f) : 0; break;
      case M_VESAC: c = i < (hien.pin * 12 + 99) / 100 ? mau(240, 140, 0, 0.6f + 0.4f * fabsf(sinf(s * 3))) : 0; break;
      case M_SAC: { int n = max(1, (hien.pin * 12 + 99) / 100), m = (int)(s * 4) % (n + 1); c = i < max(m, 1) ? mau(26, 158, 69, 1) : 0; break; }
      case M_NHAN: c = ((t / 166) % 2) ? mau(255, 255, 255, 1) : mau(255, 255, 255, 0.1f); break;
      case M_TRAM: c = (((i - (int)(t / 100)) % 12 + 12) % 12 < 3) ? mau(138, 63, 209, 1) : mau(138, 63, 209, 0.12f); break;
      case M_CHO: c = mau(224, 168, 0, 0.8f); break;
      case M_DI: { int d = min((i - hien.huong + 12) % 12, (hien.huong - i + 12) % 12); c = mau(31, 95, 214, d == 0 ? 1 : d == 1 ? 0.45f : 0.1f); break; }
      case M_MUA: { int k = ((int)lroundf(6 + 5 * sinf(s * 2))) % 12; c = mau(31, 95, 214, i == k ? 1 : 0.12f); break; }
      default: c = mau(26, 158, 69, 0.25f + 0.6f * (0.5f + 0.5f * sinf(s * 2)));
    }
    if (!hien.song && i == 6 && (t / 500) % 2) c = mau(224, 168, 0, 1);   // LED đuôi nháy vàng = mất sóng với trạm
    led.setPixelColor(i, c);
  }
  led.show();
}
static void veOled() {
  oled.clearBuffer(); oled.setFont(u8g2_font_6x10_tf);
  char h[24]; snprintf(h, sizeof h, "R%d %3d%%", maXe, hien.pin); oled.drawStr(0, 9, h);
  for (int i = 0; i < 4; i++) { int hh = 2 + 2 * i; if (i < (hien.song ? 4 - min(3, hien.song - 1) : 0)) oled.drawBox(62 + 4 * i, 10 - hh, 3, hh); else oled.drawFrame(62 + 4 * i, 10 - hh, 3, hh); }
  oled.drawFrame(92, 2, 22, 8); oled.drawBox(94, 4, 19 * hien.pin / 100, 4); oled.drawHLine(0, 13, 128);
  oled.setFont(u8g2_font_unifont_t_vietnamese1);
  if (loi & L_WATCHDOG) { oled.drawUTF8(0, 30, "MẤT PI"); oled.setFont(u8g2_font_6x10_tf); oled.drawStr(0, 46, "da phanh, cho Pi..."); }
  else if (dungKhan) { oled.drawUTF8(0, 30, "DỪNG KHẨN"); oled.setFont(u8g2_font_6x10_tf); oled.drawStr(0, 46, "giu B 2s de bo"); }
  else { oled.drawUTF8(0, 30, hien.dong1); oled.drawUTF8(0, 47, hien.dong2); }
  oled.setFont(u8g2_font_6x10_tf); oled.drawStr(0, 63, (loi & (L_TOF_PHANH | L_HUT_CHAN)) ? "! vat can / ho" : "[A] xac nhan [B] huy");
  oled.sendBuffer();
}

// ------------------------------------------------------------ nút
static void docNut(uint32_t t) {
  static uint32_t tB = 0; static bool cuA = true, cuB = true;
  bool a = digitalRead(CHAN_NUT_A), b = digitalRead(CHAN_NUT_B);
  if (!a && cuA) { uint8_t x = 1; guiPi(GT_NUT, &x, 1); }
  if (!b && cuB) { tB = t; uint8_t x = 2; guiPi(GT_NUT, &x, 1); }
  if (!b && tB && t - tB > 2000) { dungKhan = !dungKhan; tB = 0; uint8_t x = 3; guiPi(GT_NUT, &x, 1); }   // giữ B 2 s: bật/tắt dừng khẩn
  if (b) tB = 0; cuA = a; cuB = b;
}

// ------------------------------------------------------------ ESP-NOW (bầy): [KHOA 16][loại][mã xe][dữ liệu]
static void khiNhanEspNow(const uint8_t* mac, const uint8_t* d, int n) {
  if (n < 18 || memcmp(d, KHOA_BAY, 16) != 0) return;               // sai khoá → bỏ
  uint8_t loai = d[16], dich = d[17];
  if (dich != 0 && dich != maXe) return;                            // 0 = cả bầy
  if (loai == 'S') dungKhan = true;                                  // trạm: DỪNG KHẨN cả bầy – không chờ Pi
  else if (loai == 'R') dungKhan = false;
  else if (loai == 'D' && n - 18 <= GT_MAX) guiPi(GT_ESPNOW, d + 18, n - 18);
}
static void khoiEspNow() {
  WiFi.mode(WIFI_STA); esp_wifi_set_channel(KENH_WIFI, WIFI_SECOND_CHAN_NONE);
  if (esp_now_init() != ESP_OK) return; esp_now_register_recv_cb(khiNhanEspNow);
  esp_now_peer_info_t p = {}; memcpy(p.peer_addr, MAC_TRAM, 6); p.channel = KENH_WIFI; p.encrypt = false; esp_now_add_peer(&p);
}
static void guiEspNow(const uint8_t* du, int n) {
  uint8_t b[250]; if (n > 250 - 18) return; memcpy(b, KHOA_BAY, 16); b[16] = 'D'; b[17] = maXe; memcpy(b + 18, du, n); esp_now_send(MAC_TRAM, b, n + 18);
}

// ------------------------------------------------------------ cấu hình: đặt / đọc / lưu NVS
static void datKhoa(uint8_t k, float v) {
  switch (k) {
    case K_PID_P: pidP = v; break; case K_PID_I: pidI = v; break; case K_PID_FF: pidFF = v; break; case K_VMAX: vMax = constrain(v, 0.05f, 1.0f); break;
    case K_TOF_PHANH_MM: tofPhanh = (uint16_t)v; break; case K_TOF_SAN_MM: tofSan = (uint16_t)v; break; case K_WATCHDOG_MS: wdMs = (uint16_t)constrain(v, 50.f, 1000.f); break;
    case K_DAO_DONG_CO: daoDC = (uint8_t)v & 0x0F; break; case K_DAO_ENCODER: daoEnc = (uint8_t)v & 0x0F; break;
    case K_XUNG_MOI_VONG: if (v > 10) xungMoiVong = v; break; case K_BAN_KINH: if (v > 0.005f) banKinh = v; break; case K_VET_BANH: if (v > 0.03f) vetBanh = v; break;
    case K_MA_XE: if (v >= 1 && v <= 250) maXe = (uint8_t)v; break; case K_PIN_YEU_MV: pinYeu = (uint16_t)v; break; case K_PIN_CAT_MV: pinCat = (uint16_t)v; break;
  }
}
static float docKhoa(uint8_t k) {
  switch (k) {
    case K_PID_P: return pidP; case K_PID_I: return pidI; case K_PID_FF: return pidFF; case K_VMAX: return vMax;
    case K_TOF_PHANH_MM: return tofPhanh; case K_TOF_SAN_MM: return tofSan; case K_WATCHDOG_MS: return wdMs;
    case K_DAO_DONG_CO: return daoDC; case K_DAO_ENCODER: return daoEnc; case K_XUNG_MOI_VONG: return xungMoiVong; case K_BAN_KINH: return banKinh; case K_VET_BANH: return vetBanh;
    case K_MA_XE: return maXe; case K_PIN_YEU_MV: return pinYeu; case K_PIN_CAT_MV: return pinCat;
  }
  return NAN;
}
static const uint8_t KHOA_LUU[] = {K_PID_P, K_PID_I, K_PID_FF, K_VMAX, K_TOF_PHANH_MM, K_TOF_SAN_MM, K_WATCHDOG_MS, K_DAO_DONG_CO, K_DAO_ENCODER, K_XUNG_MOI_VONG, K_BAN_KINH, K_VET_BANH, K_MA_XE, K_PIN_YEU_MV, K_PIN_CAT_MV};
static void luuNvs() { nvs.begin("xe4wd", false); for (uint8_t k : KHOA_LUU) { char t[6]; snprintf(t, sizeof t, "k%d", k); nvs.putFloat(t, docKhoa(k)); } nvs.putBool("co", true); nvs.end(); }
static void napNvs() {                                   // lần đầu (chưa có NVS): dùng mặc định trong cau_hinh.h
  for (int i = 0; i < 4; i++) { daoDC |= (DAO_DONG_CO[i] ? 1 : 0) << i; daoEnc |= (DAO_ENCODER[i] ? 1 : 0) << i; }
  nvs.begin("xe4wd", true);
  if (nvs.getBool("co", false)) for (uint8_t k : KHOA_LUU) { char t[6]; snprintf(t, sizeof t, "k%d", k); float v = nvs.getFloat(t, NAN); if (!isnan(v)) datKhoa(k, v); }
  nvs.end();
}

// ------------------------------------------------------------ nhận lệnh từ Pi
static void xuLyKhung() {
  switch (tach.loai) {
    case GT_LENH_BANH: if (tach.n == sizeof(GtLenhBanh)) { GtLenhBanh l; memcpy(&l, tach.du, sizeof l); lenhV = l.v; lenhW = l.w; choChay = l.co & 1; tLenh = millis(); } break;
    case GT_HIEN_THI: if (tach.n == sizeof(GtHienThi)) { memcpy(&hien, tach.du, sizeof hien); hien.dong1[19] = 0; hien.dong2[25] = 0; } break;
    case GT_CAU_HINH: if (tach.n == sizeof(GtCauHinh)) { GtCauHinh c; memcpy(&c, tach.du, sizeof c);
        if (c.khoa == K_LUU) { luuNvs(); c.gia_tri = 1; }
        else if (c.khoa == K_DOC) { c.khoa = (uint8_t)c.gia_tri; c.gia_tri = docKhoa(c.khoa); }
        else { datKhoa(c.khoa, c.gia_tri); c.gia_tri = docKhoa(c.khoa); }       // trả lại giá trị THỰC ĐANG DÙNG để Pi đối chiếu
        guiPi(GT_TRA_LOI, &c, sizeof c); } break;
    case GT_ESPNOW: guiEspNow(tach.du, tach.n); break;
  }
}

// ------------------------------------------------------------ chương trình chính
void setup() {
  napNvs();
  Serial.begin(115200); Serial1.setRxBufferSize(1024); Serial1.begin(BAUD_PI, SERIAL_8N1, CHAN_PI_RX, CHAN_PI_TX);
  pinMode(CHAN_NUT_A, INPUT_PULLUP); pinMode(CHAN_NUT_B, INPUT_PULLUP);
  led.begin(); led.setBrightness(60); led.show();
  khoiDongCo(); khoiCamBien(); oled.begin(); oled.enableUTF8Print(); khoiEspNow();
  Serial.printf("R%d san sang: ToF %d%d%d%d IMU %d INA %d\n", maXe, tofCo[0], tofCo[1], tofCo[2], tofCo[3], imuCo, inaCo);
}
void loop() {
  static uint32_t tPid = 0, tTT = 0, tCB = 0, tHT = 0, tPin = 0; uint32_t us = micros(), t = millis();
  while (Serial1.available()) if (tach.day(Serial1.read())) xuLyKhung();
  if (us - tPid >= 1000000 / TAN_SO_PID) { float dt = (us - tPid) / 1e6f; tPid = us; if (dt < 0.05f) vongPID(dt); }
  if (t - tCB >= 5) { tCB = t; docCamBien(); docNut(t); }
  if (t - tTT >= 20) { tTT = t; guiTrangThai(); }
  if (t - tHT >= 50) { tHT = t; veLed(t); static int k = 0; if (++k % 4 == 0) veOled(); }
  if (t - tPin >= 200) { tPin = t; docPin(); }
}
