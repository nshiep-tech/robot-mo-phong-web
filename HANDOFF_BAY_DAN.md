# HỒ SƠ BÀN GIAO – Phòng thí nghiệm robot mô phỏng & robot bầy đàn
Chủ dự án: **NGUYỄN SỸ HIỆP** – Bộ môn Điện tử, Khoa Kỹ thuật & Công nghệ, Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
Cập nhật: 30/11/2026 · Commit mới nhất: `d4ae21b` (repo `nshiep-tech/robot-mo-phong-web`, nhánh `main`)
Trang chạy: https://nshiep-tech.github.io/robot-mo-phong-web/web/

> Dán tài liệu này vào project/phiên mới để Claude hiểu toàn bộ bối cảnh và làm tiếp.

---
## 1. Quy tắc làm việc anh Hiệp yêu cầu (BẮT BUỘC)
1. **Vai trò:** chuyên gia máy tính, AI, cơ khí chế tạo, robot/UAV bầy đàn.
2. **Luôn TÍCH HỢP tính năng mới vào sản phẩm đang có** (`web/index.html`, dùng chung não PPO, ArUco, YOLO, giọng nói, 2D/3D). **Không bao giờ** làm trang/web riêng. Phải hiểu ngữ cảnh yêu cầu cũ trước khi làm.
3. Tiếng Việt, ngắn gọn; giải thích có logic liên kết + ví dụ; công việc nhiều hệ thống thì vẽ sơ đồ luồng.
4. Nền sáng (không nền đen); tên **NGUYỄN SỸ HIỆP** + tên trường ở đầu trang; chạy tốt trên máy tính và điện thoại.
5. Giao diện trạng thái phải **đứng yên, không nhảy** để bấm được (hàng cố định, cập nhật chữ tại chỗ).
6. Tính năng gây sự cố là **tùy chọn bật/tắt**, không tự xảy ra khi khởi chạy.
7. Không tự gõ mật khẩu/khóa; hỏi trước thao tác không đảo ngược. Commit kèm dòng Co-Authored-By.

## 2. Hành trình (tóm tắt theo thứ tự yêu cầu)
1. Robot 2 bánh (Pi 4) tìm đồ vật theo lệnh đơn → muốn lệnh phức tạp (A→B làm gì rồi về; B-C-B; báo tin) và 2+ robot giao tiếp, tránh va nhau.
2. Môi trường **không có WiFi** → mạng lưới vô tuyến **mesh** (1-tất cả + bắc cầu), chia sẻ dữ liệu.
3. Kiến trúc lớp trực quan; sân rộng gấp 3; thêm 3+ bản đồ; hỏi có phải train lại không (→ KHÔNG).
4. Định vị: thêm lidar + encoder (+IMU, UWB) và tích hợp.
5. Hiển thị kết nối, chuỗi lệnh, chuyển lệnh gián tiếp qua robot khác (ngoài vùng sóng).
6. Lệnh cả bầy khám phá nhanh; thẻ **📖 Câu lệnh**; học từ kiến/ong → chế độ **kiến (stigmergy)**, so sánh hiệu quả.
7. Do thám tìm đồ vật A → cả bầy **tập trung**, rồi quay về.
8. Xử lý kẹt / đồ vật không còn tồn tại (thu hồi về trạm), nút **xóa đồ vật**, chỉnh **tốc độ**, chế độ **cảnh giới** + tiếp quản khi robot hỏng/mất sóng.
9. Cảnh giới **thích nghi** (tùy biến được, không gắn với hành lang); can thiệp giữa chừng (robot chết) và xem phân việc lại.
10. Form sự cố khoa học: chọn 1/nhiều robot, loại sự cố (hỏng, ngẫu nhiên, sửa, cắt sóng), thời điểm.
11. Sửa lỗi chỉ 2 robot chạy (bóng tường bị coi là sự cố) → sự cố là tùy chọn.
12. Sửa giao diện nhảy: bảng 🛰 Bầy cố định; tab Kịch bản tĩnh; tab Tiến trình hàng cố định 44 px (commit `5abac8b`).

13. Robot kẹt góc ở sân 5 cấp → thêm **lớp gỡ kẹt** `core.makeUnstuck` (lùi → quay quét siêu âm → hướng thoáng → nhớ điểm kẹt bằng trường thế ảo), ô 🧩 bật/tắt; sửa lỗi `sim.est` cũ làm sai hướng đích (commit `e7b82aa`). Cấp 4 tới đích 26→35/60, hết giờ 29→16.
14. **Pin & trạm sạc**: `swarm.batteryTick` – <10 % về sạc nếu đế trống, đế bận thì vẫn cảnh giới; ngưỡng nguy hiểm (vừa đủ về đế, tối thiểu 2 %) → xe đang sạc phải nhường đế; sạc đầy quay lại nhiệm vụ; ô chờ khi cả 2 cùng cạn; thanh đặt pin + lệnh “R2 pin 8%”, “R2 về sạc”. Test `battery_test.js`: 0 robot hết pin ở hao ×3.
15. (01/12) Sửa luật nhường đế: xe pin nguy hiểm bắt xe ở đế có pin nhiều hơn (≥3 %) nhường; sạc tạm khi xe giữ lượt ở xa; kẹt đường 60 s thì nhả lượt. Icon: bộ SVG `web/icons.js` thay emoji (MutationObserver đổi cả chữ động). Chú thích dài dồn về tab Giải thích (mục lục + nút ⓘ ở tiêu đề nhóm).
16. (01/12) Mã nạp Pi ở `pi/` (robot.py, phan_cung.py, bo_nao.py, dinh_vi.py, go_ket.py, bảng điều khiển web, script thử/hiệu chỉnh) – chưa chạy trên xe thật.
17. (01/12) Bản đồ **Doanh trại** (bản cuối 30 × 30 m = 40 × 40 nhân 0,75 trong `scaleMap`; three.js r128 chép vào `web/vendor/` – không phụ thuộc CDN nữa (lỗi 3D trên iPhone); vẽ chi tiết xe tăng/trực thăng/máy bay/tháp canh; maps_test 146/148; trước đó thử 160 × 100 m) (`doanhtrai`): 24 khu ngoài trời (ô 26,7 × 25 m, nối bằng lối đi ảo `open`), 10 nhà cửa quay về tâm ô, định vị GPS RTK + lưới UWB (`H.GPS`), robot đi thẳng tới lối/đồ nhờ tọa độ; zoom/bám robot trên bản đồ 2D; pin 0,07 %/m. maps_test doanhtrai 217/236; 20 lệnh không định vị 20/20.
18. (02/12) Sửa rúc góc chế độ Nhà (house.js Navigator: điểm chạm trước/sau, di_vong tự lái, trapAt/steer/trapFallback, tránh cửa bị chắn, định vị dự phòng, tới chỗ nhớ đặt đồ) – `test/stuck_test.js` 360/360. Giao diện: header kiểu SpaceX tên **Robot bầy đàn** + menu lab tương lai (Trang chủ, Vật thể bay thông minh, USV tự hành); tên tác giả + trường ở **chân trang** (anh yêu cầu đổi từ đầu trang); tab Bầy ở thanh bên; zoom trong dock.

## 3. Kiến trúc 9 lớp
Giao tiếp người → Nhiệm vụ → Bản đồ chung → Định vị → Tìm đường A* → Phối hợp bầy → Lái PPO + an toàn → Mesh vô tuyến → Phần cứng.
- **Não PPO không huấn luyện lại**; mọi test dùng `web/brains/hoc_thang_300k.json`. Không chạy Kaggle cho các tính năng này (chỉ sửa mã nguồn).

## 4. Kỹ thuật chính
- **Mesh:** rssi = −40 − 30·log10(d) − suy hao tường (gạch 8 dB, bê tông 16 dB); ngưỡng liên kết −82/−85 dBm. Gossip, nhiều chặng, DTN lưu-và-chuyển, heartbeat bằng BFS tới được trạm. Robot tiếp sóng tự đỗ sát tường (`parkSpot`).
- **Phối hợp:** giữ chỗ cửa (khóa cửa), nhường theo chỉ số robot, chống khóa chết (không nhường robot đang giữ/đã hỏng).
- **Định vị:** encoder (sai tỉ lệ, trượt) + IMU + lidar so khớp (60 tia, 6 m) + UWB (hiệu chỉnh ≤3 cm/lần, chỉ mốc `lidOk`). Bản đồ chung log-odds.
- **Lệnh:** chuỗi lệnh ("rồi", dấu phẩy), `chờ N giây`, `quét` 360°, `quay về trạm` (mỗi robot về chỗ riêng), `R2 …`, `tất cả …`.
- **Nhiệm vụ:** `tram` (đấu giá phòng), `kien` (mùi + ngưỡng + giữ chỗ), do thám–tập trung, `canh` cảnh giới (cố định có tiếp quản / thích nghi: điểm = tuổi − 8×quãng đường + 40 cho vùng ưu tiên).
- **Sự cố:** `fail`, `cutRadio`, `stuck`, `repair`, ngẫu nhiên; hẹn giờ (`chaosQ`). Giám sát: kẹt 40 s → thu hồi; thất bại → thu hồi; giới hạn thời gian nhiệm vụ. Mất sóng tự nhiên chỉ tính tiếp quản khi bật `offlineTakeover` và > 60 s.

## 5. Cấu trúc mã (repo robot-mo-phong-web)
- `web/house.js` – 5 bản đồ (`nha3`, `nha5`, `kho`, `toanha`, `benhvien`; mới 14,4×10 m), Navigator (chuỗi lệnh, validate, ghost object).
- `web/swarm.js` – lớp `Swarm`: mesh, relay, nhiệm vụ, kiến, do thám, cảnh giới, sự cố, watch.
- `web/loc.js` – `Localizer`, `SharedMap`.
- `web/core.js` – `pose()` ước lượng.
- `web/app.js` – vòng chạy, định tuyến lệnh, vẽ 2D/3D, bảng 🛰 Bầy (`swPanel`), danh sách Tiến trình (`hsSwarm2`, cùng khung hàng cố định), xóa đồ vật, form sự cố. Debug: `RobotLab.swarm`, `RobotLab.locs`.
- `web/index.html` – tab Lệnh, 📖 Câu lệnh, 🧭 Tiến trình, 🏠 Kịch bản (tĩnh), 🧠 Trí nhớ; nút dock 🛰.
- `test/` – maps, loc, swarm, chain, netcmd, explore, ant, hunt, guard, guard_adapt, fault, house5. Test giao diện: Playwright + `/usr/bin/google-chrome`, `python3 -m http.server 8765`.

## 6. Kết quả đo
Do thám 10/10 · chuỗi lệnh 5/5 · bầy 45/45 · nhà 58/60 · định vị: encoder 17/35 → +IMU 26/35 → +lidar 35/35. So sánh kiến vs trạm và cảnh giới thích nghi vs cố định: xem README.

## 7. Hạn chế đã biết
- Robot chết giữa cửa chặn đường.
- Hành lang bệnh viện có thể lâu không được xem.
- Cảnh giới thích nghi yếu hơn ở tòa nhà bê tông (đề xuất: robot để lại dấu phòng khi mất sóng).
- Chế độ 3D chưa kiểm thử được (sandbox không tải được three.js).

## 8. Việc có thể làm tiếp (đã đề xuất, chờ anh duyệt)
- Cảnh giới thích nghi dùng dấu phòng khi không có sóng.
- Repo `robot-pi`: lớp trừu tượng phần cứng để nhúng mã lên Raspberry Pi 4 thật (động cơ, encoder, IMU, lidar, UWB, radio mesh).
- Tinh chỉnh PPO cấp 6 "robot đối diện" trên Kaggle (repo `kaggle-robot`).
- Project liên quan: robot 2WD (`claude/robot-2wd-tom-tat.md`), xe tăng xích mini (`claude/xe-tang-xich-mini.md`).
