# HỒ SƠ BÀN GIAO – LAB "ROBOT BẦY ĐÀN"
Cập nhật: 03/12/2026 · Repo: `nshiep-tech/robot-mo-phong-web` (public, nhánh `main`) · Trang chạy: https://nshiep-tech.github.io/robot-mo-phong-web/web/
Chủ dự án: **NGUYỄN SỸ HIỆP** – Bộ môn Điện tử, Khoa Kỹ thuật & Công nghệ, Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên.

> **Gửi Claude ở phiên mới:** đọc hết tài liệu này trước khi làm. Anh Hiệp sẽ giao lệnh nối tiếp như đang nói chuyện liên tục, ví dụ "sửa tiếp chỗ…", "thêm vào lab…". Mọi lệnh như vậy đều nhắm vào **lab đang có** ở repo trên. Bước đầu tiên: clone repo, đọc `README.md` và chạy các bài kiểm tra ở mục 7, rồi mới sửa.

---
## 1. Cách làm việc anh Hiệp yêu cầu (BẮT BUỘC)
1. **Vai trò:** chuyên gia máy tính, AI, cơ khí chế tạo, robot/UAV bầy đàn.
2. **Luôn TÍCH HỢP vào sản phẩm đang có** (`web/index.html` + các file js). Không làm trang hay web riêng, trừ khi anh bảo. Phải hiểu ngữ cảnh các yêu cầu cũ rồi phát triển tiếp; đây là điều anh từng phật ý nhất.
3. Viết tiếng Việt, ngắn gọn. Giải thích phải có logic liên kết giữa các phần và kèm ví dụ dễ hiểu. Việc liên quan đến nhiều hệ thống thì vẽ sơ đồ.
4. Hình minh họa, sơ đồ và widget dùng nền sáng, không dùng nền đen. Riêng thanh đầu trang của lab là nền đen kiểu SpaceX (anh đã duyệt).
5. **Trang có cổng đăng nhập** (user admin; trong mã chỉ lưu mã băm SHA-256 có muối, KHÔNG ghi mật khẩu gốc vào repo; đăng xuất ở chân trang). **Tên anh và tên trường đặt ở CHÂN TRANG.** Ngày 02/12 anh đổi ý; trước đó để ở đầu trang.
6. Phải hiển thị tốt trên máy tính và điện thoại (Safari iPhone, Chrome). Anh dùng máy cũ Dell Vostro 3550 chạy Win 10, nên trang phải nhẹ.
7. Ô trạng thái phải đứng yên, không nhảy: dùng hàng cố định, chỉ cập nhật chữ tại chỗ, để anh bấm được.
8. Chú thích dài để ở tab **Giải thích**; các tab khác chỉ có nút ⓘ. Icon dùng bộ SVG trong `web/icons.js`, không dùng emoji thô.
9. Mọi tính năng gây sự cố đều phải là tùy chọn bật/tắt.
10. Mỗi lần sửa phải:
    - chạy hoặc viết test Node, chụp ảnh bằng Playwright để kiểm tra;
    - commit có dòng `Co-Authored-By: Claude …`, rồi push lên `main`;
    - cập nhật hồ sơ này và README.
11. Không tự nhập mật khẩu hay khóa. Hỏi trước khi làm việc không đảo ngược được.

## 2. Tầm nhìn
Anh đang xây một **website kỹ thuật gồm nhiều lab**. Lab này tên là **Robot bầy đàn**. Sau này sẽ có thêm **Trang chủ**, **Vật thể bay thông minh** và **USV tự hành**.
Thanh đầu trang đã có menu 4 mục; mục nào chưa làm thì để mờ, ghi "Sắp ra mắt". Các lab mới nên dùng chung thanh đầu trang và chân trang này.

## 3. Lab hiện có những gì
- **Chế độ Nhà** (chế độ chính):
  - 6 bản đồ: nha3 (8 × 6 m); nha5, kho, toanha (tòa bê tông, mất sóng), benhvien (cùng cỡ 14,4 × 10 m); doanhtrai (30 × 30 m, ngoài trời).
  - Chọn bản đồ ngay trên thanh đầu trang (`#topMap`).
- **Chế độ Sân 5 cấp:** huấn luyện và chấm điểm bộ não PPO. Có lớp gỡ kẹt `core.makeUnstuck` (ô 🧩).
- **Bộ não PPO** (`web/brains/*.json`, 12 đầu vào → v, ω):
  - Dùng **Bản 2 (phạt lùi)** hoặc **hoc_thang_300k**. **Không** dùng Bản 1 (lùi 96 % số bước).
  - Các tính năng mới không cần huấn luyện lại bộ não.
- **Lệnh tiếng Việt:**
  - Chuỗi lệnh nối bằng "rồi" hoặc dấu phẩy; `chờ N giây`, `quét`, `quay về trạm`, `R2 …`, `tất cả …`.
  - Khám phá (kiểu trạm hoặc kiểu kiến); do thám rồi tập trung.
  - Cảnh giới cố định hoặc thích nghi.
  - Sự cố: "R2 hỏng / mất sóng / sửa"; pin: "R2 pin 8%", "R2 về sạc".
  - Danh sách đầy đủ ở tab 📖 Câu lệnh.
- **Bầy 1–4 robot** (`swarm.js`):
  - Mesh vô tuyến không cần WiFi: rssi = −40 − 30·log10(d) − suy hao tường; gossip, truyền nhiều chặng, lưu-và-chuyển (DTN).
  - Robot tự đứng làm trạm tiếp sóng khi cần.
  - Giữ chỗ cửa, chống khóa chết, robot khác tiếp quản khi một robot hỏng hoặc mất sóng.
  - Giám sát: robot kẹt 40 s thì bị thu hồi.
- **Định vị** (`loc.js`): encoder + IMU + lidar + UWB; ngoài trời thêm GPS RTK (cờ `H.GPS`). Có bản đồ chung dạng log-odds.
- **Pin và đế sạc:**
  - Pin dưới 10 % thì về sạc; đế đang bận thì vẫn tiếp tục làm việc.
  - Ngưỡng nguy hiểm = mức pin vừa đủ chạy về đế (tối thiểu 2 %). Khi một xe chạm ngưỡng này, xe đang ở đế có pin nhiều hơn (từ 3 % trở lên) bắt buộc nhường đế.
  - Có ô chờ, sạc tạm, và nhả lượt khi bị kẹt đường. Thanh đặt pin nằm ở tab Kịch bản.
- **Giao diện:**
  - Thanh đầu trang đen kiểu SpaceX: logo chữ "ROBOT BẦY ĐÀN" có vệt quỹ đạo, menu các lab, ô chọn bản đồ, nút Nhà / Sân 5 cấp.
  - Thanh bên gồm các tab: Lệnh, Câu lệnh, **Bầy** (bảng phân công + form gây sự cố), Tiến trình, Kịch bản (tĩnh), Trí nhớ, Robot, Giải thích (có mục lục).
  - Thanh điều khiển dưới sân chỉ 1 hàng: góc nhìn, thu phóng, ô lệnh, chạy/tốc độ.
  - Có cả 2D và 3D. **three.js r128 nằm trong `web/vendor/`**, không tải từ CDN; trước đây iPhone không hiện được 3D chính vì lý do CDN.
- **Bản đồ doanh trại 30 × 30 m:**
  - 4 khu, 7 nhà; có xe tăng, thiết giáp, trực thăng, máy bay, tháp canh, cờ…
  - 2D có bóng đổ; 3D có trời xanh, đường nhựa, bãi đáp chữ H, tường rào.
  - Robot đi qua tâm khu trước, rồi mới tới lối đi hoặc đồ vật.
  - Định nghĩa trong `house.js` (`MDT` + `scaleMap(0,75)`).
  - Các xe và vũ khí chỉ là cảnh vật: không có hành vi bắn hay chọn mục tiêu (nguyên tắc: chỉ làm cứu nạn, khảo sát, hậu cần).
- **Mã cho xe thật** (`pi/`):
  - Python cho Pi 4 + TB6612 + động cơ JGA25-370 có encoder + MPU6050 + HC-SR04 (+ INA219 nếu có).
  - Có bảng điều khiển web ở cổng 8080, script thử và hiệu chỉnh.
  - **Chưa chạy trên xe thật**; chưa có camera/YOLO trên Pi.

## 4. Cấu trúc mã
| File | Nội dung |
|---|---|
| `web/core.js` | Vật lý xe, cảm biến, `observe()` 12 số, MLPBrain, `benchmark`, `makeUnstuck`, `pose()` |
| `web/house.js` | Bản đồ (`MAPS`, `use(key)`, `roomAt` = vùng nhỏ nhất chứa điểm); `Navigator`: hiểu lệnh, A* qua cửa, các phase dinh_vi, tim_moc, toi_moc, qua_cua, tim_vat, toi_vat, ve_giua, go_ket, di_vong, lui_ra |
| `web/swarm.js` | `Swarm`: mesh, relay, nhiệm vụ, kiến, do thám, cảnh giới, sự cố, pin (`batteryTick`), giám sát |
| `web/loc.js` | `Localizer` (encoder/IMU/lidar/UWB/GPS), `SharedMap` |
| `web/app.js` | Vòng chạy, định tuyến lệnh, vẽ 2D (`drawFurniture2d`, `drawDecor2d`), 3D (`rebuild`, `decorMat`), bảng Bầy, thu phóng (`setView`/`setZoom`). Gỡ lỗi qua `RobotLab.*` |
| `web/models.js` | Mô hình 3D (B.tank, heli, plane, watchtower…), texture nền |
| `web/icons.js` | Bộ hơn 70 icon SVG; `Ico.mount` tự đổi emoji thành icon |
| `web/index.html` | Bố cục, CSS, các tab |
| `test/*.js` | Kiểm thử chạy bằng Node (mục 7) |
| `pi/` | Mã nạp cho xe thật |

## 5. Sửa lỗi "rúc góc" ngày 02/12: các xung đột đã tìm ra
1. Robot chạm vật ở phía **sau** nhưng vẫn lùi tiếp. Đã sửa: tính điểm chạm gần nhất; chạm phía sau thì tiến ra (`bumpBehind`).
2. Lối vòng được giao cho PPO, nên lớp an toàn cấm tiến trong khi bộ não không dám lùi, xe đứng im. Đã sửa: phase `di_vong` tự lái (lùi, xoay, rồi chạy thẳng).
3. Robot không nhớ điểm đã kẹt và đổi phía vòng liên tục. Đã sửa:
   - `trapAt` + `steer` (trường thế ảo đẩy hướng đi ra khỏi điểm kẹt) và giữ nguyên một phía khi vòng;
   - kẹt từ 3 lần trở lên thì `trapFallback` cho về giữa phòng;
   - kẹt 4 lần ở cùng một cửa thì đưa cửa đó vào `avoid` và tìm đường khác.
4. Không thấy mốc thì bỏ cuộc. Đã sửa: dùng vị trí ước lượng.
5. Đồ vật bị che khuất. Đã sửa: đi tới tận chỗ nhớ đặt đồ để nhìn lại (`nearTried`).

Kết quả `stuck_test`: từ 137/150 lên **360/360**.

## 6. Kết quả kiểm tra gần nhất
- maps_test: 333/333 (6 bản đồ)
- swarm: 45/45
- Chuỗi lệnh: 5/5
- Do thám: tìm thấy 9/9
- doanhtrai: 22/22
- Pin: không robot nào hết pin ở mức hao ×3; nhường đế 3/3
- Định vị ở nhà lớn: chỉ encoder 17/35 → thêm IMU 26/35 → thêm lidar 35/35
- Gỡ kẹt ở sân 5 cấp: cấp 4 tăng từ 26 lên 35/60

## 7. Cách chạy và kiểm tra
```bash
git clone https://github.com/nshiep-tech/robot-mo-phong-web.git && cd robot-mo-phong-web
cd test && node stuck_test.js 25 && node maps_test.js && node swarm_test.js && node battery_test.js && node doanhtrai_test.js
cd .. && python3 -m http.server 8765   # mở http://localhost:8765/web/
```
- Kiểm tra giao diện bằng Playwright + `/usr/bin/google-chrome`.
- Muốn chạy 3D khi không có màn hình, thêm các cờ `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.

Lưu ý khi làm bản đồ ngoài trời:
- Đặt nhà và xe lệch khỏi trục giữa của mỗi khu.
- Cửa nhà quay về phía tâm khu.
- Trong `LEX`, từ khóa có số (ví dụ "giá súng 2") phải đứng trước từ khóa chung ("giá súng").

## 8. Hạn chế còn lại
- 3D mới dựng từ khối cơ bản, trông như sa bàn. Muốn giống thật hơn phải dùng mô hình glTF, khi đó trang sẽ nặng hơn nên cần anh đồng ý.
- Robot hỏng ngay giữa cửa sẽ chặn đường của các robot khác.
- Cảnh giới thích nghi còn yếu ở tòa nhà bê tông khi mất sóng.
- Bản đồ bệnh viện: khi chạy thử pin dài, đôi khi có 1 robot kẹt ở hành lang. Robot đó đã được cho nhả lượt sạc nên không ảnh hưởng robot khác.
- Xe thật: chưa lắp, chưa thử. Cần thêm INA219 để đo pin, và GPS RTK nếu chạy ngoài trời.

## 9. Việc có thể làm tiếp (đã đề xuất, chờ anh chọn)
- Camera + YOLO (yolo11n) trên Pi, để cung cấp 3 đầu vào "nhìn" cho bộ não.
- Gắn thêm 2 cảm biến siêu âm ở hai bên sườn xe, bám tường kiểu Bug2.
- Tinh chỉnh PPO trên Kaggle (repo `kaggle-robot`): cấp 5 có vật di động, cấp 6 "robot đối diện", thưởng khi thoát ngõ cụt.
- Tùy chọn 2 đế sạc; hàng rào ảo để người dùng tự vẽ cho bãi trống.
- Làm Trang chủ và các lab Vật thể bay thông minh, USV tự hành, dùng chung khung giao diện.

## 10. Lịch sử yêu cầu (rút gọn)
1. Lệnh phức tạp (đi A → B rồi về); 2 robot giao tiếp và tránh nhau.
2. Mạng mesh không cần WiFi.
3. Kiến trúc 9 lớp; bản đồ lớn gấp 3 và thêm bản đồ.
4. Thêm lidar, encoder, IMU, UWB.
5. Hiển thị kết nối; chuỗi lệnh; chuyển lệnh gián tiếp qua robot khác.
6. Bầy khám phá; thẻ Câu lệnh; chế độ kiến.
7. Do thám rồi tập trung.
8. Kẹt, đồ biến mất, xóa đồ; tốc độ; cảnh giới và tiếp quản.
9. Sự cố chen ngang (tùy chọn, có form chọn robot).
10. Sửa giao diện bị nhảy.
11. Gỡ kẹt ở sân 5 cấp.
12. Pin và đế sạc, luật nhường đế.
13. Icon SVG; dồn chú thích về tab Giải thích.
14. Mã nạp cho Pi.
15. Sơ đồ lộ trình đưa robot ra thực tế; cơ chế tuần tra ngoài trời.
16. Doanh trại: 160 × 100 → 40 × 40 → 30 × 30 m, đồ họa chi tiết; sửa 3D trên iPhone (đưa three.js vào vendor).
17. Ô chọn bản đồ trên thanh đầu trang; thanh điều khiển 1 hàng.
18. Sửa triệt để lỗi rúc góc; thanh đầu trang kiểu SpaceX; tên tác giả xuống chân trang; tab Bầy ở thanh bên; thu phóng trong thanh điều khiển.

Tài liệu liên quan trong cùng project:
- `claude/robot-2wd-tom-tat.md`: robot 2 bánh, Kaggle, phần cứng.
- `claude/xe-tang-xich-mini.md`: khung xích, chân GPIO.
- Tài liệu phần cứng chi tiết: https://claude.ai/artifact/N5oFuJdFS6Xirvfi1QuJvK

## Cập nhật 03/12 – Trang "Thực tế" (hồ sơ phần cứng, trang riêng)
- `web/thucte.html` + `web/thucte.js`: trang độc lập (có cổng đăng nhập chung khoá `rbd.auth`). Trái: mô hình 3D xe 4 bánh (tách rời, chạm linh kiện, ẩn dây, nhìn trên). Phải: 9 mục – thông số, BOM, cơ khí (SVG), sơ đồ nguồn (SVG), đấu nối từng dây (kèm số chân vật lý), GPIO, lắp ráp, chạy thử, hiệu đính. Điện thoại: xếp dọc.
- Nút "Thực tế" ở thanh bên `index.html` chuyển sang trang này (bắt click ở pha capture); `openTab("thucte")` đổi về "robot" để không kẹt khi tab cũ còn lưu.
- Sửa chính so với HANDOFF_XE4BANH: pin 3S + XL4015 5 A; INA219 chỉ trên nhánh Pi; 2 PWM (động cơ cùng bên ghép tín hiệu); siêu âm 24/18; encoder tránh SPI; vượt gờ ≈ 2 cm.
- (03/12, bản 2) Phần cứng bám mô phỏng: thêm lidar LD06 (UART, GPIO15 chân 10), UWB DWM3000 (SPI0 10/9/11, CS 8, IRQ 7, RST 4), Camera v2 (CSI, 62° = cam_fov), công tắc cản (GPIO21 chân 40). Bỏ encoder 2 bánh sau (mô phỏng dùng 2 encoder). Mục "Từ mô phỏng ra phần cứng" đối chiếu từng cảm biến.
- `web/thucte-hinh.js`: vẽ hình đấu nối SVG chân → chân (dữ liệu trong `HINH`, bản đồ 40 chân trong `DUNG`). 10 bước lắp, mỗi bước: hình + 2–3 dòng + ô "Kiểm tra". Mã `pi/` chưa đọc lidar/UWB/camera – cần viết thêm.
- (03/12, bản 3) Ô ra lệnh `#cmdbar` luôn là hàng riêng đầu `#ctl` trên mọi màn hình (điện thoại: lưới 2 hàng, hàng dưới góc nhìn + chạy; `#cmdSlot` không dùng nữa). Xe thực tế đổi sang 4 động cơ N20 đối đầu, 4 bánh đối xứng Ø 6,5 cm, vết bánh 13 cm, thân 9 × 17,6 cm – khớp `wheel_radius 0.0325`, `wheel_base 0.13` của mô phỏng.
- (03/12, bản 4) Bỏ khối thu phóng (−, +, bám): thu phóng bằng con lăn/chụm 2 ngón, nhấp đúp về toàn bản đồ. Điện thoại: .view không bị co (flex:none) nên thanh điều khiển không còn đè lên thanh bên; mở thanh bên thì sân 42svh.
- (03/12, bản 5) Kịch bản an ninh `web/anninh.js` (SEC.Security): người lạ (mover `ext:true`, core.js bỏ qua) vào từ cửa xa trạm, lục đồ, có thể đuổi robot, bỏ chạy khi báo động >14 s hoặc lục 3 chỗ. Bầy: phát hiện (camera 3 m / lidar 2,5 m có tầm nhìn) → hủy nhiệm vụ; vai trò `bam` (giữ 2 m), `quay` (đứng xa ≤10 m có tầm nhìn, ghi video/ảnh), `chan` (canh lối ra), `vay` (áp sát 1 m + còi WebAudio), `chay` (bị đuổi → trạm gần nhất, an toàn 3 s thì quay lại). Điều khiển qua `goPoint` (giả target `an_ninh` cho Navigator). UI: tab Kịch bản › An ninh; lệnh gõ "có đột nhập", "bám theo", "áp sát", "dừng an ninh".
- (03/12, bản 6) Khôi phục an ninh; điện thoại: thanh tab dưới chia đều đủ 9 tab (trước bị khuất Robot/Thực tế/Giải thích); lớp an ninh vẽ cả ở 3D (vòng đỏ, vòng 2 m/1 m, dây nối, đèn còi) + khung #secHud góc dưới sân.
