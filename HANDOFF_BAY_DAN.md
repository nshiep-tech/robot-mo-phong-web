# HỒ SƠ BÀN GIAO – LAB "ROBOT BẦY ĐÀN"
Cập nhật: 03/12/2026 · Repo: `nshiep-tech/robot-mo-phong-web` (public, nhánh `main`) · Trang chạy: https://nshiep-tech.github.io/robot-mo-phong-web/web/
Chủ dự án: **NGUYỄN SỸ HIỆP** – Bộ môn Điện tử, Khoa Kỹ thuật & Công nghệ, Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên.

> **Gửi Claude ở phiên mới:** đọc hết tài liệu này trước khi làm. Anh Hiệp sẽ giao lệnh nối tiếp như đang nói chuyện liên tục, ví dụ "sửa tiếp chỗ…", "thêm vào lab…". Mọi lệnh như vậy đều nhắm vào **lab đang có** ở repo trên. Bước đầu tiên: clone repo, đọc `README.md` và chạy các bài kiểm tra ở mục 7, rồi mới sửa.

> **Xoá bản cũ 22/12/2026:** giao diện Nhà / Sân 5 cấp và các tệp `app.js`, `anninh.js`, `kyuc-ui.js`, `giaothuc.js`, `dieuphoi-ui.js`, `khampha-ui.js` đã xoá; mô tả về chúng bên dưới chỉ còn là lịch sử. Bản đầy đủ ở nhánh git `luu-tru-ban-cu`.
> **Từ 22/12/2026:** mọi lần thêm/sửa code phải theo `QUY_UOC_CODE.md` (tối ưu code, không code chết, không chép code, giữ nguyên tính năng).

---
## 1. Cách làm việc anh Hiệp yêu cầu (BẮT BUỘC)
1. **Vai trò:** chuyên gia máy tính, AI, cơ khí chế tạo, robot/UAV bầy đàn.
2. **Luôn TÍCH HỢP vào sản phẩm đang có** (`web/index.html` + các file js). Không làm trang hay web riêng, trừ khi anh bảo. Phải hiểu ngữ cảnh các yêu cầu cũ rồi phát triển tiếp; đây là điều anh từng phật ý nhất.
3. Viết tiếng Việt, ngắn gọn. Giải thích phải có logic liên kết giữa các phần và kèm ví dụ dễ hiểu. Việc liên quan đến nhiều hệ thống thì vẽ sơ đồ.
4. Hình minh họa, sơ đồ và widget dùng nền sáng, không dùng nền đen. Riêng thanh đầu trang của lab là nền đen kiểu SpaceX (anh đã duyệt).
5. **Tên anh và tên trường đặt ở CHÂN TRANG.** Ngày 02/12 anh đổi ý; trước đó để ở đầu trang.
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
cd test && node stuck_test.js 25 && node swarm_test.js && node battery_test.js && node doanhtrai_test.js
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

## Cập nhật 04/12 – (mã nền = bản d778a6d, 03/12 00:25)
- Khôi phục trang **Thực tế** (`thucte.html/js`, `thucte-hinh.js`, bỏ cổng đăng nhập trong trang) + nút ở thanh bên.
- **Chọn phiên bản** (`web/phienban.js`): nút "Phiên bản" trên thanh tiêu đề; lấy lịch sử commit thư mục web/ từ GitHub API, hiện 5 bản gần nhất + bản ghim ★ (localStorage `rbd.pins`); bấm → mở bản đó qua rawcdn.githack.com/<sha>; đang xem bản cũ thì hiện dải cam "Về bản mới nhất".
- **Nhãn màu theo mục**: biến `--acc` cho từng tab (rail, tiêu đề bảng, chấm nhóm, viền trái nhóm). Điện thoại: thanh tab dưới chia đều đủ tab.
- **Chống chết pin vì kẹt** (swarm.js + house.js): sạc "đủ dùng" rồi nhường khi có xe chờ; `canYield` (chỉ bắt nhường khi xe đang sạc tự đi tiếp an toàn, tối đa 2 lần); ô chờ cách đế ≥1,8 m, không ở cửa; leo thang kẹt khi về đế (dọn đường `clearDock` → lùi giữa phòng (pin đủ) → cắm theo phễu ≤1,3 m → nhả lượt vào hàng chờ; pin quá thấp thì không nhả lượt); hàng chờ chỉ 1 xe kế tiếp tới ô chờ; xin sạc sớm hơn +6 %/xe đang trong hàng; không "tranh thủ sạc" khi xe giữ lượt nguy kịch; `doorJam` (kẹt cửa ≥2 xe 8 s: chọn chiều theo xe pin thấp/về sạc, xe gần cửa đi trước, đổi xe nếu ưu tiên cũ vẫn đứng); khóa cửa tự nhả khi xe giữ 8 s không nhúc nhích; xe về sạc được ưu tiên qua cửa; cảnh giới kẹt lần 2 cùng chỗ → ra giữa phòng, lần 3 → về chỗ đỗ; Navigator `ve_giua` tối đa 25 s + tự nhận ra nhớ nhầm phòng.
- `window.__rbd = S` để kiểm thử tự động.

## Cập nhật 05/12 – Lưới chống kẹt (luật kiến/ong) cho "tìm → tập trung → về trạm"
- Lỗi anh báo: "tất cả tìm tủ lạnh rồi tập trung, chờ 10 giây, quay về trạm" → xe chắn lối, vào góc hẹp, lệnh mâu thuẫn, vòng lặp không thoát.
- Nguyên nhân: (1) chỗ tập trung chọn sát nhau (0,2 m) và chắn lối ra; (2) về trạm cả 4 xe cùng xuất phát; (3) 5 luật cũ cùng ra lệnh cho 1 xe (giữ chỗ cửa / nhường số nhỏ / doorJam lùi / kẹt 40 s về trạm / kẹt nữa đứng im) → A chờ B, B lùi vào A…; (4) **core.js**: 2 xe lỡ chồng lấn (cùng lao vào nhau trong 1 bước) thì công tắc chạm chặn cả việc lùi ra → đứng chết vĩnh viễn.
- Sửa: mô-đun mới `web/luoi.js` (gắn vào Swarm qua `install`, bật/tắt ô 🐜 `hsGrid`, localStorage `robotlab:grid`, mặc định bật): lưới 0,1 m + Dijkstra tránh xe khác; luật ong (chỗ đứng cách ≥0,6 m, đường vào chỗ mới không sát chỗ xe khác và ngược lại, hết chỗ → chờ ngoài cửa); luật kiến (về theo hàng, xe gần lối ra đi trước, cách 0,9 m; mỗi cửa 1 xe); nhường khi chạm mặt (xe lượt sau/đứng không né sang ô trống, 12 s chưa thông → đổi vai); chạm thì lùi xa vật vừa chạm; kẹt 45 s → tính lại, tối đa 3 lần rồi báo người. Xe đang theo lưới (`r.gp`) bị coordinate/watch/doorJam bỏ qua → một nguồn lệnh.
- core.js: cho phép chuyển động làm 2 xe đang chồng lấn TÁCH XA nhau (chỉ với proxy xe).
- app.js: bước mô phỏng dùng `sw.gridAct(r)` khi `r.gp`; anyBusy tính `gridBusy()`; vẽ đường lưới nét chấm trên 2D. Giải thích: khối `h8g`.
- Kiểm thử: harness 4 xe × 6 bản đồ × nhiều seed = 72/72 về đủ (bản cũ 3/15 ở nha3/nha5/toanha); mất sóng 6/6; nha3 tủ lạnh ~90 s (cũ 350–600 s/kẹt). Hồi quy test/*.js: guard_adapt, battery, explore, chain, fault, loc, maps, stuck, unstuck, swarm, netcmd… giống hệt; ant 139→149 s (dao động); tìm đồ đã mất nhanh hơn. Playwright 1280×800 + 390×844: 4/4 về, không lỗi JS.

## Cập nhật 05/12 (chiều) – Giao diện + tab An ninh
- Bỏ nút "Trợ lý AI" ở thanh bên (link trên thanh tiêu đề vẫn giữ). "Thực tế" → "Thực nghiệm" (rail, thucte.html/js).
- Màu nhãn mục (`--acc`) đổi hết sang đỏ thẫm #8B1A1A.
- Tab mới **An ninh** (`data-tab="secu"`, `web/anninh.js`, `window.AnNinh`): thả người lạ (hành vi: ngẫu nhiên-ẩn / lảng vảng / rình mò / bỏ chạy / đứng nấp; phòng chọn hoặc ngẫu nhiên). Robot: phát hiện bằng camera 4 m/gần 1,2 m → ảnh CCTV (canvas) gửi trạm qua mesh (mất sóng thì đợi) → bám theo 2 m (đường lưới) → còi ≤1,5 m (loa tùy chọn) → báo bầy, robot gần cửa nhất chặn cửa. Chấm mức nghi vấn từ đặc điểm quỹ đạo, nhãn "chưa nhận diện".
- Tách biệt: không đụng H.FURNITURE/trí nhớ/lệnh; đối tượng = mover tạm `intruder:true` trong sc.obstacles của từng robot; robot bị điều khiển có `r.secu` (watch bỏ qua), việc cũ chỉ tạm dừng. Hook app.js: AnNinh.act/tick/draw/busy, `window.__rbdRebuild`, `window.__rbdPlay`.
- Kiểm thử Playwright 4 hành vi (PC) + ngẫu nhiên (điện thoại) khi đang cảnh giới: phát hiện 1–12 s, bám theo, ảnh về trạm, Kết thúc gỡ sạch, cảnh giới vẫn chạy, FURNITURE không đổi, không lỗi JS. Hồi quy swarm/guard/battery giống hệt.

## Cập nhật 06/12 – Giao diện
- Icon thanh bên: xanh hải quân #0B2545. Đầu đề mục (.grp>.gt trong tab): đỏ tươi #E3121B, đậm.
- Điện thoại: khi mở bảng bên, sân cố định 38svh phía trên, `.sidebody` tự cuộn (overflow-y:auto, touch-action:pan-y) – trước đây sân sticky chiếm gần hết màn hình nên vuốt rơi vào canvas, không cuộn được.
- Chuyển nhóm "🔋 Kịch bản pin & trạm sạc" và "⚠ Kịch bản sự cố" (hsFaultOn, hsOffTake, hsJam) từ tab Kịch bản sang tab Bầy (giữ nguyên id → JS không đổi).

## Cập nhật 06/12 – Ký ức dài hạn chia sẻ cả bầy + thi đua có/không ký ức
- `web/kyuc.js` (RobotMemory, gắn vào Swarm sau luoi.js; tắt bằng `sw.memOn=false`, mặc định TẮT trên sân – ô `kyOn`): ký ức đồ vật (ghi mọi đồ nhìn thấy, cả khi đang tìm thứ khác; vp = chỗ đứng nhìn thấy; conf), mùi kinh nghiệm lưới 0,2 m (va chạm/kẹt → cộng chi phí, `g.mem` trong dijkstra luoi.js, mờ ×0,97/nhiệm vụ), nhật ký nhiệm vụ. huntStart: robot gần nhất đi thẳng tới vp → quay mặt nhìn → không thấy thì giảm tin cậy, dò như thường. Đồng bộ: bộ đệm riêng từng robot, đẩy vào kho chung khi có đường sóng về trạm.
- `web/kyuc/kyuc_chung.json`: ký ức chung gốc (6 bản đồ) trên GitHub; trình duyệt lưu bản đang học ở localStorage `rbd.kyuc`; nút nạp từ GitHub / tải tệp / nạp tệp / xóa.
- `web/kyuc-ui.js`: nhóm trong tab Trí nhớ + thi đua (makeRace: 2 xe giống hệt, A có ký ức, B không; chạy ngầm, không đụng sân) – biểu đồ cột, bảng, 2 hình đường đi, nhật ký 🧠; lớp ký ức trên bản đồ 2D (ô `kyHeat`).
- luoi.js: chỗ thoáng chạy tốc độ 1,0 (sát vật cản 0,75). swarm.js: antChoose bỏ qua xe có r.gp.
- Kết quả thi đua 8 lượt: nha3 A ~10 s/lượt khi dùng ký ức vs B 83–141 s; nha5 A 14–34 s vs 28–180 s; tòa nhà A nhanh hơn 10–30 %. Lưới hồi quy 12/12; swarm/guard/battery giống hệt.

## Cập nhật 06/12 (chiều) – Giao thức ra lệnh (thử như ngoài đời)
- `web/giaothuc.js` (window.GiaoThuc), nhóm "📡 Giao thức ra lệnh" cuối tab Lệnh: kênh (điện thoại→trạm / nói với R1..R4), gửi cho (cả bầy / 1 xe), xem trước "Trạm hiểu là…" + gói JSON (id, to, cmd, obj, then, ttl, sig). Gói lan theo sw.links (0,3 s/bước; dừng khẩn nhanh ×3). Xác nhận ✓ ▶ ✔ / ✖ (không chữ ký, quá hạn) / ⓘ (lệnh của xe khác) / ■ dừng. Màn LED ảo: lưới thẻ trong panel + bảng nhỏ trên bản đồ 2D (ô gtShow). Thực thi qua `window.__rbdSend` = sendCommand sẵn có (lệnh riêng chạy khi xe đích nhận gói).
