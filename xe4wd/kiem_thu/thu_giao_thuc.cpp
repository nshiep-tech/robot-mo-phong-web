// Bài thử chéo: C (firmware) đóng khung → Python tách; Python đóng → C tách. NGUYỄN SỸ HIỆP, ICTU
#include <cstdio>
#include "../esp32/include/giao_thuc.h"
int main(int argc, char** argv) {
  uint8_t b[300]; GtTrangThai s{}; s.t_ms = 123456; for (int i = 0; i < 4; i++) { s.xung[i] = -1000 * (i + 1); s.toc_banh[i] = 1500 * i; s.tof[i] = 100 + i; }
  s.gz = -321; s.yaw = 9000; s.pin_mv = 11800; s.dong_ma = -250; s.loi = L_TOF_PHANH | L_PIN_YEU; s.banh_ket = 5;
  int n = gt_dong(b, 3, GT_TRANG_THAI, 77, &s, sizeof s); for (int i = 0; i < n; i++) printf("%02x", b[i]); printf("\n");
  // đọc khung Python từ stdin (hex) và in v, w
  char hex[600]; if (scanf("%599s", hex) == 1) { GtTach t; for (int i = 0; hex[i] && hex[i + 1]; i += 2) { unsigned x; sscanf(hex + i, "%2x", &x); if (t.day((uint8_t)x)) { GtLenhBanh l; memcpy(&l, t.du, sizeof l); printf("C nhận: loai=%d xe=%d v=%.3f w=%.3f co=%d\n", t.loai, t.ma_xe, l.v, l.w, l.co); } } }
}
