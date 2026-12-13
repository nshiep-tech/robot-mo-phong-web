/* ============================================================================
 * BẦY KIẾN NGANG HÀNG trên ARGoS 3 – NGUYỄN SỸ HIỆP, ICTU (ĐH Thái Nguyên)
 * Cùng luật với mô phỏng web (web/honhat-ngang-hang.js) và xe thật (xe4wd/pi/bay.py):
 *   • Mỗi con có BẢN ĐỒ RIÊNG (lưới 0,1 m), vẽ bằng "lidar" 72 tia, tầm 4 m (như honhat.js kpQuet).
 *   • Sóng: hai con nối được nếu d ≤ R·k^(số tường cắt qua) (như honhat-ngang-hang.js lienKet).
 *   • KIẾN (che_do="kien"): không trạm; con cùng nhóm sóng (nối nhiều chặng) trộn bản đồ + biết biên
 *     con khác đang nhắm; TỔ ở cạnh điện thoại giữ bản đồ của các con nối được về tổ;
 *     con lạc tổ ≥ lac_to_s giây mà giữ ≥ tin_moi ô tổ chưa biết → mang tin về tổ.
 *   • TRẠM (che_do="tram"): đối chứng – trạm cố định ở đế sạc; trộn bản đồ nếu nối trực tiếp hoặc
 *     cả hai cùng nối được về trạm (như ttLienLac/cungMang bản có trạm); không có luật về tổ.
 *   • Hỏng: tại t_hong, ngẫu nhiên ti_le_hong số con chết hẳn (đứng yên, mất sóng).
 * Đo: phần trăm mặt bằng NGƯỜI ĐIỀU KHIỂN biết (bản đồ của tổ/trạm) theo thời gian.
 * ==========================================================================*/
#include <argos3/core/control_interface/ci_controller.h>
#include <argos3/core/simulator/loop_functions.h>
#include <argos3/core/simulator/simulator.h>
#include <argos3/core/utility/math/rng.h>
#include <argos3/plugins/robots/generic/control_interface/ci_differential_steering_actuator.h>
#include <argos3/plugins/robots/generic/control_interface/ci_positioning_sensor.h>
#include <argos3/plugins/robots/foot-bot/control_interface/ci_footbot_proximity_sensor.h>
#include <argos3/plugins/robots/foot-bot/simulator/footbot_entity.h>
#include <argos3/plugins/simulator/entities/box_entity.h>
#include <argos3/plugins/simulator/entities/cylinder_entity.h>
#include <fstream>
#include <sstream>
#include <vector>
#include <deque>
#include <cmath>
#include <algorithm>

using namespace argos;

/* ---------------------------------------------------------------- lưới */
struct Luoi {
   Real x0 = 0, y0 = 0, cs = 0.1; int nx = 0, ny = 0;
   int o(Real x, Real y) const { int i = (int)std::floor((x - x0) / cs), j = (int)std::floor((y - y0) / cs);
      return (i < 0 || j < 0 || i >= nx || j >= ny) ? -1 : j * nx + i; }
   Real cx(int k) const { return x0 + (k % nx + 0.5) * cs; }
   Real cy(int k) const { return y0 + (k / nx + 0.5) * cs; }
   int N() const { return nx * ny; }
};
struct Vat { bool tru; bool tuong; Real x, y, hx, hy, r; };

/* tia/đoạn cắt hộp (x±hx, y±hy) – trả tham số t của điểm chạm đầu (≥0) hoặc 1e9 */
static Real catHop(Real ax, Real ay, Real dx, Real dy, const Vat& v) {
   if (v.tru) { Real fx = ax - v.x, fy = ay - v.y, b = fx * dx + fy * dy, c = fx * fx + fy * fy - v.r * v.r, D = b * b - c;
      if (D < 0) return 1e9; Real t = -b - std::sqrt(D); if (t < 0) t = -b + std::sqrt(D); return t < 0 ? 1e9 : t; }
   Real t0 = -1e9, t1 = 1e9;
   const Real P[2] = {ax, ay}, Q[2] = {dx, dy}, LO[2] = {v.x - v.hx, v.y - v.hy}, HI[2] = {v.x + v.hx, v.y + v.hy};
   for (int a = 0; a < 2; ++a) {
      if (std::fabs(Q[a]) < 1e-12) { if (P[a] < LO[a] || P[a] > HI[a]) return 1e9; continue; }
      Real u = (LO[a] - P[a]) / Q[a], w = (HI[a] - P[a]) / Q[a]; if (u > w) std::swap(u, w);
      t0 = std::max(t0, u); t1 = std::min(t1, w); if (t0 > t1) return 1e9; }
   if (t1 < 0) return 1e9; return t0 >= 0 ? t0 : 0;
}

class CTheGioi;

/* ================================================================ BỘ ĐIỀU KHIỂN 1 CON KIẾN */
class CKien : public CCI_Controller {
public:
   enum TrangThai { THAM, VE_TO, NGHI, CHET };
   CCI_DifferentialSteeringActuator* banh = nullptr; CCI_PositioningSensor* vt = nullptr; CCI_FootBotProximitySensor* gan = nullptr;
   int ma = 0; TrangThai tt = THAM;
   std::vector<uint8_t> ban;           // 0 chưa biết · 1 trống · 2 vật cản
   std::vector<uint16_t> chan;         // số ô vật cản trong bán kính phồng (để lập đường né thân xe)
   Real x = 0, y = 0, yaw = 0;
   std::vector<int> duong; size_t iDuong = 0; int dich = -1; Real tDich = 0, tChon = -9, tTien = 0, xTien = 0, yTien = 0;
   std::vector<std::pair<int, Real>> cam;   // biên bị cấm tạm (ô, hết hạn)
   Real tLac = -1, tNoiLai = -1, tVeXong = -99; int soVeTo = 0;          // kiến: lúc bắt đầu lạc tổ, số lần mang tin về
   bool noiVe = true;                        // đang nối được về tổ/trạm
   std::vector<int> bienNguoiKhac;          // biên mà con cùng nhóm đang nhắm (nghe qua sóng)
   void Init(TConfigurationNode&) override {
      banh = GetActuator<CCI_DifferentialSteeringActuator>("differential_steering");
      vt = GetSensor<CCI_PositioningSensor>("positioning");
      gan = GetSensor<CCI_FootBotProximitySensor>("footbot_proximity");
   }
   void ControlStep() override;
   void Reset() override {}
   void datO(const Luoi& g, int k, uint8_t v, int rPhong);
   bool lapDuong(const Luoi& g, int toi);           // BFS trên ô trống đã biết, né thân xe
   int timBien(const Luoi& g, Real t);              // biên gần nhất chưa ai nhắm
   bool diChuyen(Real vmax);
};

/* ================================================================ THẾ GIỚI (vòng lặp) */
class CTheGioi : public CLoopFunctions {
public:
   static CTheGioi* I;
   Luoi g; std::vector<uint8_t> occ, occPhong, tuDo; int soTuDo = 0, rPhong = 2;
   std::vector<Vat> vat; std::vector<CKien*> kien; std::vector<CFootBotEntity*> fb;
   std::string cheDo = "kien", tepBanDo, tepKq, tepChuoi, nhan; int N = 4, seed = 1;
   Real R = 25, k = 0.6, tiLeHong = 0, tHong = 120, tMax = 900, lacTo = 8, vmax = 0.3, mucTieu = 95, chuKyTron = 1.0;
   int tinMoi = 250; Real tinMoiTiLe = 0.03, nghiSauVe = 30; Real toX = 0, toY = 0; bool hongTram = false, tramChet = false; Real t95Bay = -1, tbRieng = 0;
   std::vector<uint8_t> banTo;             // bản đồ người điều khiển biết (tổ hoặc trạm)
   std::vector<int> nhom; std::vector<char> noiTo;
   Real t = 0, tTron = -9, tGhi = -9; Real t50 = -1, t80 = -1, t95 = -1, phanTram = 0; bool daHong = false;
   std::ofstream fChuoi; CRandom::CRNG* rng = nullptr;

   void Init(TConfigurationNode& n) override;
   void PreStep() override;
   void PostStep() override;
   bool IsExperimentFinished() override { return phanTram >= mucTieu || t >= tMax || tatCaChet() || (tramChet && t95Bay >= 0 && t - t95Bay > 30); }
   void PostExperiment() override;
   bool tatCaChet() const { for (auto* c : kien) if (c->tt != CKien::CHET) return false; return true; }
   int soTuong(Real ax, Real ay, Real bx, Real by) const {
      int s = 0; Real dx = bx - ax, dy = by - ay; for (auto& v : vat) if (v.tuong) { Real tt = catHop(ax, ay, dx, dy, v); if (tt <= 1.0) s++; } return s; }
   bool noi(Real ax, Real ay, Real bx, Real by) const {
      Real d = std::hypot(ax - bx, ay - by); if (d > R) return false; return d <= R * std::pow(k, soTuong(ax, ay, bx, by)); }
   void quet(CKien* c);
   void tinhSong();
   void tron(std::vector<uint8_t>& dich, const std::vector<uint8_t>& nguon) {
      for (int q = 0; q < g.N(); ++q) if (nguon[q] && (!dich[q] || nguon[q] == 2)) dich[q] = nguon[q]; }
   void tronVaoKien(CKien* c, const std::vector<uint8_t>& nguon) {
      for (int q = 0; q < g.N(); ++q) if (nguon[q] && (!c->ban[q] || (nguon[q] == 2 && c->ban[q] != 2))) c->datO(g, q, nguon[q], rPhong); }
};
CTheGioi* CTheGioi::I = nullptr;

/* ---------------------------------------------------------------- CKien */
void CKien::datO(const Luoi& g, int q, uint8_t v, int rp) {
   uint8_t cu = ban[q]; if (cu == v) return; if (cu == 2 && v == 1) return;  // đã thấy vật thì giữ (an toàn)
   ban[q] = v;
   if (v == 2) { int i = q % g.nx, j = q / g.nx;
      for (int b = -rp; b <= rp; ++b) for (int a = -rp; a <= rp; ++a) { int u = i + a, w = j + b; if (u < 0 || w < 0 || u >= g.nx || w >= g.ny || a * a + b * b > rp * rp) continue; chan[w * g.nx + u]++; } }
}
bool CKien::lapDuong(const Luoi& g, int toi) {
   int s = g.o(x, y); if (s < 0 || toi < 0) return false;
   std::vector<int> truoc(g.N(), -2); std::deque<int> q; truoc[s] = -1; q.push_back(s);
   static const int DI[8] = {1, -1, 0, 0, 1, 1, -1, -1}, DJ[8] = {0, 0, 1, -1, 1, -1, 1, -1};
   while (!q.empty()) { int u = q.front(); q.pop_front(); if (u == toi) break; int i = u % g.nx, j = u / g.nx;
      for (int d = 0; d < 8; ++d) { int a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue; int v = b * g.nx + a;
         if (truoc[v] != -2 || ban[v] != 1) continue; if (chan[v] && v != toi && std::hypot(g.cx(v) - x, g.cy(v) - y) > 0.35) continue;   // sát vật: chỉ cho đi khi đang ở ngay đó (thoát ra)
         if (d >= 4 && (ban[j * g.nx + a] != 1 || ban[b * g.nx + i] != 1)) continue; truoc[v] = u; q.push_back(v); } }
   if (truoc[toi] == -2) return false;
   duong.clear(); for (int u = toi; u != -1; u = truoc[u]) duong.push_back(u); std::reverse(duong.begin(), duong.end()); iDuong = 0; return true;
}
int CKien::timBien(const Luoi& g, Real t) {
   int s = g.o(x, y); if (s < 0) return -1;
   cam.erase(std::remove_if(cam.begin(), cam.end(), [t](const std::pair<int, Real>& p) { return p.second < t; }), cam.end());
   std::vector<char> tham(g.N(), 0); std::deque<int> q; tham[s] = 1; q.push_back(s);
   static const int DI[4] = {1, -1, 0, 0}, DJ[4] = {0, 0, 1, -1};
   while (!q.empty()) { int u = q.front(); q.pop_front(); int i = u % g.nx, j = u / g.nx;
      if (u != s && !chan[u]) { bool bien = false;
         int chuaBiet = 0; for (int b2 = -1; b2 <= 1; ++b2) for (int a2 = -1; a2 <= 1; ++a2) { int a = i + a2, b = j + b2; if (a >= 0 && b >= 0 && a < g.nx && b < g.ny && ban[b * g.nx + a] == 0) chuaBiet++; }
         bien = chuaBiet >= 1;                                   // như web: kề ô chưa biết là biên
         if (bien) { Real ux = g.cx(u), uy = g.cy(u); bool ok = std::hypot(ux - x, uy - y) > 0.5;
            for (auto& p : cam) if (std::hypot(g.cx(p.first) - ux, g.cy(p.first) - uy) < 0.6) ok = false;
            for (int o : bienNguoiKhac) if (std::hypot(g.cx(o) - ux, g.cy(o) - uy) < 1.5) ok = false;   // con khác cùng nhóm đã nhắm gần đó
            if (ok) return u; } }
      for (int d = 0; d < 4; ++d) { int a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue; int v = b * g.nx + a;
         if (tham[v] || ban[v] != 1) continue; if (chan[v] && std::hypot(g.cx(v) - x, g.cy(v) - y) > 0.35) continue; tham[v] = 1; q.push_back(v); } }
   return -1;
}
bool CKien::diChuyen(Real vmax) {          // bám đường; true = tới nơi
   const Luoi& g = CTheGioi::I->g;
   while (iDuong < duong.size() && std::hypot(g.cx(duong[iDuong]) - x, g.cy(duong[iDuong]) - y) < 0.25) iDuong++;
   if (iDuong >= duong.size()) { banh->SetLinearVelocity(0, 0); return true; }
   size_t j = std::min(duong.size() - 1, iDuong + 3); Real tx = g.cx(duong[j]), ty = g.cy(duong[j]);
   Real e = std::atan2(ty - y, tx - x) - yaw; while (e > M_PI) e -= 2 * M_PI; while (e < -M_PI) e += 2 * M_PI;
   Real v = vmax * std::max(0.0, std::cos(e)), w = 2.5 * e;
   // phản xạ né gần (tương ứng ToF + phanh của ESP32)
   const auto& P = gan->GetReadings(); Real lx = 0, ly = 0; for (auto& r : P) { lx += r.Value * std::cos(r.Angle.GetValue()); ly += r.Value * std::sin(r.Angle.GetValue()); }
   if (lx > 0.4) { v *= 0.3; w += (ly > 0 ? -1.5 : 1.5); }
   Real vl = (v - w * 0.07) * 100, vr = (v + w * 0.07) * 100;       // cm/s, nửa trục bánh foot-bot 7 cm
   banh->SetLinearVelocity(vl, vr); return false;
}
void CKien::ControlStep() {
   CTheGioi& W = *CTheGioi::I; const Luoi& g = W.g; Real t = W.t;
   auto& p = vt->GetReading(); x = p.Position.GetX(); y = p.Position.GetY(); CRadians z, a, b; p.Orientation.ToEulerAngles(z, a, b); yaw = z.GetValue();
   if (tt == CHET) { banh->SetLinearVelocity(0, 0); return; }
   // tiến triển (chống kẹt)
   if (std::hypot(x - xTien, y - yTien) > 0.3) { xTien = x; yTien = y; tTien = t; }
   bool ket = t - tTien > 6;
   if (tt == VE_TO) {
      if (noiVe) { if (tNoiLai < 0) tNoiLai = t; banh->SetLinearVelocity(0, 0);              // về tới vùng sóng: đứng chờ trao xong bản đồ rồi mới đi tiếp
         if (t - tNoiLai >= W.chuKyTron + 0.3) { tt = THAM; duong.clear(); dich = -1; tLac = -1; tNoiLai = -1; tVeXong = t; } }
      else if (tNoiLai = -1, ket || duong.empty() || diChuyen(W.vmax)) { if (!lapDuong(g, g.o(W.toX, W.toY))) { tt = THAM; duong.clear(); } tTien = t; }
      return;
   }
   // luật kiến: lạc tổ lâu + giữ nhiều tin mới → mang tin về tổ
   if (W.cheDo == "kien") {
      if (noiVe) tLac = -1; else if (tLac < 0) tLac = t;
      if (tLac >= 0 && t - tLac >= W.lacTo && t - tVeXong >= W.nghiSauVe) {       // vừa báo tin xong thì nghỉ luật này một lúc (tránh chạy đi chạy về)
         int moi = 0, biet = 0; for (int q = 0; q < g.N(); ++q) { if (ban[q] == 1) biet++; if (ban[q] && !W.banTo[q]) moi++; }
         const int nguong = std::max(W.tinMoi, (int)(W.tinMoiTiLe * biet));   // ngưỡng theo diện tích CON KIẾN ĐÃ BIẾT (xe thật cũng chỉ biết vậy)
         if ((moi >= nguong || (moi >= nguong / 10 && t - tLac >= 4 * W.lacTo)) && lapDuong(g, g.o(W.toX, W.toY))) { tt = VE_TO; soVeTo++; tTien = t; return; }   // nhiều tin mới, hoặc tin ít nhưng giữ đã lâu
      }
   }
   bool toi = dich < 0 || duong.empty() || diChuyen(W.vmax);
   if (ket && dich >= 0) { cam.push_back({dich, t + 60}); toi = true; tTien = t; }
   if (dich >= 0 && ban[dich] != 1) toi = true;
   if (dich >= 0 && !toi) { int i = dich % g.nx, j = dich / g.nx; bool conBien = false;           // biên đã được khám → chọn biên mới
      for (int d = 0; d < 4; ++d) { static const int DI[4] = {1, -1, 0, 0}, DJ[4] = {0, 0, 1, -1}; int u = i + DI[d], w = j + DJ[d];
         if (u >= 0 && w >= 0 && u < g.nx && w < g.ny && ban[w * g.nx + u] == 0) conBien = true; }
      if (!conBien) toi = true; }
   if (toi && t - tChon >= 0.5) { tChon = t; dich = timBien(g, t);
      if (dich >= 0 && !lapDuong(g, dich)) { cam.push_back({dich, t + 20}); dich = -1; }
      if (dich < 0) { tt = NGHI; if (lapDuong(g, g.o(W.toX, W.toY))) dich = -1; } else tt = THAM; }
   if (tt == NGHI) { if (duong.empty() || diChuyen(W.vmax)) banh->SetLinearVelocity(0, 0); if (t - tChon > 3) { tt = THAM; } }
}

/* ---------------------------------------------------------------- CTheGioi */
void CTheGioi::Init(TConfigurationNode& n) {
   I = this;
   GetNodeAttributeOrDefault(n, "ban_do", tepBanDo, tepBanDo); GetNodeAttributeOrDefault(n, "che_do", cheDo, cheDo);
   GetNodeAttributeOrDefault(n, "so_kien", N, N); GetNodeAttributeOrDefault(n, "tam_song", R, R); GetNodeAttributeOrDefault(n, "suy_hao_tuong", k, k);
   GetNodeAttributeOrDefault(n, "ti_le_hong", tiLeHong, tiLeHong); GetNodeAttributeOrDefault(n, "t_hong", tHong, tHong);
   GetNodeAttributeOrDefault(n, "t_max", tMax, tMax); GetNodeAttributeOrDefault(n, "lac_to_s", lacTo, lacTo); GetNodeAttributeOrDefault(n, "tin_moi", tinMoi, tinMoi); GetNodeAttributeOrDefault(n, "tin_moi_ti_le", tinMoiTiLe, tinMoiTiLe); GetNodeAttributeOrDefault(n, "nghi_sau_ve_s", nghiSauVe, nghiSauVe);
   GetNodeAttributeOrDefault(n, "van_toc", vmax, vmax); GetNodeAttributeOrDefault(n, "muc_tieu", mucTieu, mucTieu); GetNodeAttributeOrDefault(n, "chu_ky_tron", chuKyTron, chuKyTron);
   GetNodeAttributeOrDefault(n, "seed", seed, seed); GetNodeAttributeOrDefault(n, "ket_qua", tepKq, tepKq); GetNodeAttributeOrDefault(n, "chuoi", tepChuoi, tepChuoi);
   GetNodeAttributeOrDefault(n, "nhan", nhan, nhan); GetNodeAttributeOrDefault(n, "hong_tram", hongTram, hongTram);
   rng = CRandom::CreateRNG("argos");
   /* đọc bản đồ (định dạng chữ do chay.py sinh từ JSON xuất từ web) */
   std::ifstream f(tepBanDo); if (!f) THROW_ARGOSEXCEPTION("Không mở được bản đồ " << tepBanDo);
   std::string tu; Real bx0 = 0, bx1 = 0, by0 = 0, by1 = 0; std::vector<std::pair<Real, Real>> batDau; Real tx = 0, ty = 0;
   while (f >> tu) {
      if (tu == "bien") f >> bx0 >> bx1 >> by0 >> by1;
      else if (tu == "tram") f >> tx >> ty;
      else if (tu == "xe") { Real a, b, c; f >> a >> b >> c; batDau.push_back({a, b}); }
      else if (tu == "tuong" || tu == "hop") { Vat v{}; v.tuong = tu == "tuong"; f >> v.x >> v.y >> v.hx >> v.hy; vat.push_back(v); }
      else if (tu == "tru") { Vat v{}; v.tru = true; f >> v.x >> v.y >> v.r; vat.push_back(v); }
   }
   toX = tx; toY = ty;                          // tổ (kiến) = cạnh điện thoại = chỗ đế sạc; trạm (đối chứng) cũng ở đây
   g.x0 = bx0; g.y0 = by0; g.nx = (int)std::ceil((bx1 - bx0) / g.cs); g.ny = (int)std::ceil((by1 - by0) / g.cs);
   occ.assign(g.N(), 0); occPhong.assign(g.N(), 0);
   const Real RX = 0.12, PHONG = RX + 0.03;     // bán kính xe thật SmartEdge-4WD (honhat.js R_XE) + lề
   rPhong = (int)std::ceil(PHONG / g.cs);
   for (int q = 0; q < g.N(); ++q) { Real px = g.cx(q), py = g.cy(q);
      for (auto& v : vat) { bool trong = v.tru ? std::hypot(px - v.x, py - v.y) <= v.r : (std::fabs(px - v.x) <= v.hx && std::fabs(py - v.y) <= v.hy);
         bool gan = v.tru ? std::hypot(px - v.x, py - v.y) <= v.r + PHONG : (std::fabs(px - v.x) <= v.hx + PHONG && std::fabs(py - v.y) <= v.hy + PHONG);
         if (trong) occ[q] = 1; if (gan) occPhong[q] = 1; } }
   /* ô "tự do" = với tới được từ chỗ xuất phát (mẫu số phần trăm, như K.free của web) */
   tuDo.assign(g.N(), 0); { std::deque<int> q; int s = g.o(tx, ty); if (s >= 0 && !occPhong[s]) { tuDo[s] = 1; q.push_back(s); }
      while (!q.empty()) { int u = q.front(); q.pop_front(); int i = u % g.nx, j = u / g.nx; const int DI[4] = {1, -1, 0, 0}, DJ[4] = {0, 0, 1, -1};
         for (int d = 0; d < 4; ++d) { int a = i + DI[d], b = j + DJ[d]; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue; int v = b * g.nx + a; if (tuDo[v] || occPhong[v]) continue; tuDo[v] = 1; q.push_back(v); } } }
   soTuDo = 0; for (auto v : tuDo) soTuDo += v;
   /* đặt vật cản vào ARGoS */
   int id = 0;
   for (auto& v : vat) { std::ostringstream s; s << "v" << id++;
      if (v.tru) AddEntity(*new CCylinderEntity(s.str(), CVector3(v.x, v.y, 0), CQuaternion(), false, v.r, 0.4));
      else AddEntity(*new CBoxEntity(s.str(), CVector3(v.x, v.y, 0), CQuaternion(), false, CVector3(2 * v.hx, 2 * v.hy, 0.4))); }
   /* đặt kiến: 4 chỗ xuất phát của web trước, còn lại xoắn ốc quanh tổ trên ô trống */
   std::vector<std::pair<Real, Real>> cho = batDau; for (Real r = 0.4; (int)cho.size() < N && r < 15; r += 0.35)
      for (int a = 0; a < 24 && (int)cho.size() < N; ++a) { Real px = tx + r * std::cos(a * M_PI / 12), py = ty + r * std::sin(a * M_PI / 12); int q = g.o(px, py);
         if (q < 0 || !tuDo[q]) continue; bool xa = true; for (auto& c : cho) if (std::hypot(c.first - px, c.second - py) < 0.32) xa = false; if (xa) cho.push_back({px, py}); }
   if ((int)cho.size() < N) THROW_ARGOSEXCEPTION("Không đủ chỗ đặt " << N << " kiến");
   for (int i = 0; i < N; ++i) { std::ostringstream s; s << "k" << i;
      auto* e = new CFootBotEntity(s.str(), "kien", CVector3(cho[i].first, cho[i].second, 0), CQuaternion(CRadians(rng->Uniform(CRange<Real>(-M_PI, M_PI))), CVector3::Z));
      AddEntity(*e); fb.push_back(e); auto* c = &dynamic_cast<CKien&>(e->GetControllableEntity().GetController());
      c->ma = i; c->ban.assign(g.N(), 0); c->chan.assign(g.N(), 0); kien.push_back(c); }
   banTo.assign(g.N(), 0); nhom.assign(N, -1); noiTo.assign(N, 0);
   if (!tepChuoi.empty()) { fChuoi.open(tepChuoi); fChuoi << "t,phan_tram,so_noi_to,so_ve_to\n"; }
}
void CTheGioi::quet(CKien* c) {               // "lidar" 72 tia, tầm 4 m, đúng honhat.js kpQuet (đơn giản hoá: không nhiễu)
   const Real RMAX = 4.0;
   for (int i = 0; i < 72; ++i) { Real a = c->yaw + i * M_PI / 36, dx = std::cos(a), dy = std::sin(a), d = RMAX;
      for (auto& v : vat) { Real tt = catHop(c->x, c->y, dx, dy, v); if (tt < d) d = tt; }
      for (auto* o : kien) if (o != c) { Vat r{}; r.tru = true; r.x = o->x; r.y = o->y; r.r = 0.085; Real tt = catHop(c->x, c->y, dx, dy, r); if (tt < d) d = tt; }  // xe khác che tia
      for (Real s = 0.05; s < d - 0.05; s += g.cs * 0.7) { int q = g.o(c->x + s * dx, c->y + s * dy); if (q >= 0) c->datO(g, q, 1, rPhong); }
      if (d < RMAX) { int q = g.o(c->x + (d + 0.02) * dx, c->y + (d + 0.02) * dy); if (q >= 0 && occ[q]) c->datO(g, q, 2, rPhong); } }
}
void CTheGioi::tinhSong() {
   std::vector<int> song; for (int i = 0; i < N; ++i) if (kien[i]->tt != CKien::CHET) song.push_back(i);
   std::vector<std::vector<char>> L(N, std::vector<char>(N, 0));
   for (size_t a = 0; a < song.size(); ++a) for (size_t b = a + 1; b < song.size(); ++b) { int u = song[a], v = song[b];
      L[u][v] = L[v][u] = noi(kien[u]->x, kien[u]->y, kien[v]->x, kien[v]->y); }
   std::fill(nhom.begin(), nhom.end(), -1); int m = 0;
   for (int s : song) { if (nhom[s] >= 0) continue; std::deque<int> q{s}; nhom[s] = m;
      while (!q.empty()) { int u = q.front(); q.pop_front(); for (int v : song) if (nhom[v] < 0 && L[u][v]) { nhom[v] = m; q.push_back(v); } } m++; }
   std::vector<char> nhomTo(m, 0); if (!tramChet) for (int s : song) if (noi(toX, toY, kien[s]->x, kien[s]->y)) nhomTo[nhom[s]] = 1;
   for (int i = 0; i < N; ++i) { noiTo[i] = nhom[i] >= 0 && nhomTo[nhom[i]]; kien[i]->noiVe = noiTo[i]; }
   /* trộn bản đồ + biết biên con khác nhắm */
   if (t - tTron >= chuKyTron) { tTron = t;
      for (int i : song) noiTo[i] ? tron(banTo, kien[i]->ban) : void();              // tổ/trạm nhận bản đồ con nối được về
      if (cheDo == "kien") {
         for (int gi = 0; gi < m; ++gi) { std::vector<uint8_t> chung(g.N(), 0); bool co = false;
            for (int i : song) if (nhom[i] == gi) { tron(chung, kien[i]->ban); co = true; }
            if (nhomTo[gi]) tron(chung, banTo);                                          // về tới tổ: nhận cả bản đồ tổ đang giữ
            if (co) for (int i : song) if (nhom[i] == gi) tronVaoKien(kien[i], chung); }
      } else {                                                                          // TRẠM: trộn qua trạm, hoặc nối trực tiếp
         for (int i : song) if (noiTo[i]) tronVaoKien(kien[i], banTo);
         for (int u : song) for (int v : song) if (u < v && L[u][v] && !(noiTo[u] && noiTo[v])) { tronVaoKien(kien[u], kien[v]->ban); tronVaoKien(kien[v], kien[u]->ban); }
      } }
   for (int i : song) { kien[i]->bienNguoiKhac.clear();
      for (int j : song) if (j != i && kien[j]->dich >= 0 && (cheDo == "kien" ? nhom[j] == nhom[i] : (L[i][j] || (noiTo[i] && noiTo[j])))) kien[i]->bienNguoiKhac.push_back(kien[j]->dich); }
}
void CTheGioi::PreStep() {
   t = GetSpace().GetSimulationClock() / (Real)CPhysicsEngine::GetInverseSimulationClockTick();
   for (auto* c : kien) if (c->tt != CKien::CHET) { auto& p = c->vt->GetReading(); c->x = p.Position.GetX(); c->y = p.Position.GetY(); CRadians z, a, b; p.Orientation.ToEulerAngles(z, a, b); c->yaw = z.GetValue(); }
   if (hongTram && cheDo == "tram" && !tramChet && t >= tHong) tramChet = true;   // kịch bản TRẠM HỎNG – chỉ có nghĩa ở kiến trúc có trạm (bầy kiến không có trạm để hỏng; điện thoại nối qua bất kỳ con nào)
   if (!daHong && t >= tHong && tiLeHong > 0) { daHong = true; int n = (int)std::round(tiLeHong * N); std::vector<int> id(N); for (int i = 0; i < N; ++i) id[i] = i;
      for (int i = N - 1; i > 0; --i) std::swap(id[i], id[rng->Uniform(CRange<UInt32>(0, i + 1))]); for (int i = 0; i < n; ++i) kien[id[i]]->tt = CKien::CHET; }
   long tick = GetSpace().GetSimulationClock(); int tps = (int)CPhysicsEngine::GetInverseSimulationClockTick(), chuKy = std::max(1, tps / 2);   // mỗi con quét 2 lần/s, lần lượt
   for (int i = 0; i < N; ++i) if (kien[i]->tt != CKien::CHET && (tick + i) % chuKy == 0) quet(kien[i]);
   if (tick % std::max(1, tps / 4) == 0) tinhSong();
}
void CTheGioi::PostStep() {
   int biet = 0; for (int q = 0; q < g.N(); ++q) if (tuDo[q] && banTo[q]) biet++;
   phanTram = 100.0 * biet / std::max(1, soTuDo);
   { std::vector<uint8_t> hop(g.N(), 0); int nS = 0; Real tong = 0;                    // bản đồ cả bầy (hợp các con còn sống) + trung bình từng con
     if (GetSpace().GetSimulationClock() % 10 == 0) { for (auto* c : kien) if (c->tt != CKien::CHET) { nS++; int b = 0; for (int q = 0; q < g.N(); ++q) if (c->ban[q]) { hop[q] = 1; if (tuDo[q]) b++; } tong += 100.0 * b / std::max(1, soTuDo); }
       int bh = 0; for (int q = 0; q < g.N(); ++q) if (tuDo[q] && hop[q]) bh++; if (t95Bay < 0 && 100.0 * bh / std::max(1, soTuDo) >= 95) t95Bay = t; if (nS) tbRieng = tong / nS; } }
   if (t50 < 0 && phanTram >= 50) t50 = t; if (t80 < 0 && phanTram >= 80) t80 = t; if (t95 < 0 && phanTram >= 95) t95 = t;
   if (fChuoi.is_open() && t - tGhi >= 5) { tGhi = t; int n = 0, v = 0; for (int i = 0; i < N; ++i) { n += noiTo[i]; v += kien[i]->soVeTo; } fChuoi << t << "," << phanTram << "," << n << "," << v << "\n"; }
}
void CTheGioi::PostExperiment() {
   if (t95Bay < 0) { std::vector<uint8_t> hop(g.N(), 0); for (auto* c : kien) if (c->tt != CKien::CHET) for (int q = 0; q < g.N(); ++q) if (c->ban[q]) hop[q] = 1;
      int bh = 0; for (int q = 0; q < g.N(); ++q) if (tuDo[q] && hop[q]) bh++; if (100.0 * bh / std::max(1, soTuDo) >= 95) t95Bay = t; }
   int v = 0, chet = 0; for (auto* c : kien) { v += c->soVeTo; chet += c->tt == CKien::CHET; }
   if (!tepKq.empty()) { bool moi = !std::ifstream(tepKq).good(); std::ofstream o(tepKq, std::ios::app);
      if (moi) o << "nhan,che_do,so_kien,tam_song,suy_hao,ti_le_hong,hong_tram,seed,t50,t80,t95,phan_tram_cuoi,thoi_gian,so_ve_to,so_chet,t95_ca_bay,tb_ban_do_rieng\n";
      o << nhan << "," << cheDo << "," << N << "," << R << "," << k << "," << tiLeHong << "," << hongTram << "," << seed << "," << t50 << "," << t80 << "," << t95 << "," << phanTram << "," << t << "," << v << "," << chet << "," << t95Bay << "," << tbRieng << "\n"; }
   if (fChuoi.is_open()) fChuoi.close();
}

REGISTER_CONTROLLER(CKien, "kien_controller")
REGISTER_LOOP_FUNCTIONS(CTheGioi, "the_gioi")
