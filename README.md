# Phòng thí nghiệm robot ảo

**Chạy ngay:** https://nshiep-tech.github.io/robot-mo-phong-web/

**NGUYỄN SỸ HIỆP**, Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Đây là một trang web chạy hoàn toàn trên trình duyệt (máy tính và điện thoại). Trang nạp **bộ não đã huấn luyện trên Kaggle**, rồi thả robot 2 bánh vào sân 5×5 m để xem nó tự lái và né vật cản theo thời gian thực, không cần phần cứng.

```
kaggle-robot (huấn luyện PPO)  →  policy_pi.npz  →  tools/npz2json.py  →  web/brains/*.json  →  trang web (web/)
                                         └──────────── nạp thẳng .npz trên trang ───────────┘
```

## Bật trang chạy trên GitHub (GitHub Pages) – làm 1 lần

Repo đã ở chế độ **Public**. Còn một bước bật Pages, chỉ chủ repo bấm được:

1. Mở trình duyệt (không dùng app GitHub) và đăng nhập **nshiep-tech**.
2. Vào thẳng: https://github.com/nshiep-tech/robot-mo-phong-web/settings/pages
3. Mục **Build and deployment**:
   - **Source**: chọn *Deploy from a branch*
   - **Branch**: chọn `main`, ô bên cạnh chọn `/ (root)`, rồi bấm **Save**
4. Đợi 1–2 phút, tải lại trang. Phía trên sẽ hiện dòng *Your site is live at …*
5. Mở: **https://nshiep-tech.github.io/robot-mo-phong-web/** (tự chuyển vào thư mục `web/`)

Từ đó, mỗi lần đẩy mã mới lên `main`, trang tự cập nhật sau khoảng 1 phút.

## Cấu trúc

Trước khi sửa code, đọc `QUY_UOC_CODE.md` và `BAN_DO_MOC.md`.

Từ 22/12/2026 trang chính chỉ còn bộ não Hợp nhất. Bản cũ Nhà / Sân 5 cấp (`app.js`, `anninh.js`, `kyuc-ui.js`, `giaothuc.js`, `dieuphoi-ui.js`, `khampha-ui.js`, `loc.js` cùng 4 bài thử của nó, và giao diện trong `index.html`). Các mục mô tả bản cũ bên dưới chỉ còn là lịch sử đã xoá, lưu nguyên ở nhánh `luu-tru-ban-cu`.

| Thư mục / file | Vai trò |
|---|---|
| `web/index.html` | Giao diện (đầu trang ghi tên và trường; hiển thị tốt trên điện thoại) |
| `web/core.js` | Lõi mô phỏng: động học vi sai, động cơ TT, siêu âm, YOLO giả lập, 5 cấp kịch bản, mạng MLP, chấm điểm. Chạy được cả trong Node. |
| `web/house.js` | Nhà ảo 3 phòng, mốc ArUco, bộ điều phối lệnh (hiểu lệnh → nhận phòng → qua cửa → tìm đồ vật → bộ não lái) |
| `web/swarm.js` | Bầy robot trong lab chính: giữ chỗ cửa, nhường đường, mạng mesh, chia sẻ trí nhớ đồ vật |
| `web/swarm/` | Trang riêng "Bầy robot khi mất tin" (Swarm Autobots, giấy phép MIT): bốn xe giữ đội hình khi gói tin bị mất, trưởng nhóm hỏng. Địa chỉ ngắn: `/swarm/`. Mã Python gốc và bài đối chiếu ở nhánh `thi-nghiem-swarm-robot-cua-MIT` |
| `web/models.js` | Mô hình 3D đồ đạc (sofa, tủ lạnh, giường…) và robot |
| `web/brains/` | Các bộ não đã đổi sang JSON (định dạng `robot2wd-mlp-v1`) |
| `tools/npz2json.py` | Đổi `policy_pi.npz` (Kaggle) thành JSON |
| `test/benchmark.js` | Kiểm tra lõi bằng Node: `node test/benchmark.js` |

## Tính năng

**Chế độ Nhà thông minh** (mặc định): ra lệnh bằng chữ hoặc giọng nói, ví dụ "đi tới tủ lạnh" hay "vào phòng ngủ". Robot đọc mốc ArUco để tự nhận phòng, tìm đường qua các cửa theo sơ đồ mốc, nhận đồ vật bằng YOLO, rồi để bộ não PPO lái tới nơi. Khi bị chắn, robot quay một vòng quét siêu âm để tìm lối vòng. Có công tắc chạm. Có thể bật thêm đối tượng di chuyển: người ở phòng khách, người ở bếp và mèo; họ biết dừng nhường xe.

**Bản đồ** (tab 🏠 Kịch bản, cùng bộ não PPO, mốc ArUco, YOLO, giọng nói, 2D/3D): Nhà 3 phòng 8 × 6 m; và 4 bản đồ 14,4 × 10 m (144 m², gấp 3): Nhà lớn 5 phòng, 📦 Kho hàng 3 khu, 🧱 Tòa nhà bê tông mất sóng (tường mất 16 dB), 🏥 Khoa bệnh viện 6 phòng. Kiểm tra: `node test/maps_test.js` (mọi đồ vật và phòng × các điểm xuất phát, tự định vị đủ cảm biến): nhà cũ 17/17, nhà lớn 22/24, kho 48/48, tòa nhà 36/36, bệnh viện 60/60.

**Trạm tiếp sóng tự động:** khi một robot đang làm nhiệm vụ bị cắt sóng khỏi trạm, robot rảnh gần nhất tự đi tới phòng ở giữa đường làm cầu; vẫn chưa nối được thì robot tiếp theo đi xa thêm một phòng.

**Bầy robot trong nhà** (tab 🏠 Kịch bản → Bầy robot: 1–4 robot): mỗi robot có bộ não PPO và bộ điều phối riêng, thấy robot khác như vật cản di động. Robot giữ chỗ cửa hẹp, số nhỏ đi trước. Mạng mesh không cần Wi-Fi: sóng yếu dần qua tường (8 dB mỗi tường), trí nhớ đồ vật lan truyền qua các robot. Ra lệnh bằng ô chọn robot cạnh dòng lệnh, hoặc gõ “R2 vào bếp”. Mã: `web/swarm.js`. Kiểm tra: `node test/swarm_test.js` (45/45 robot hoàn thành).

**Tự định vị – lớp 4** (tab 🏠 Kịch bản → Tự định vị, mặc định bật): robot lái theo vị trí *ước lượng* như xe thật. Encoder (sai tỉ lệ ±3 %, trượt khi va), IMU MPU6050 (lệch con quay), lidar 2D 60 tia 6 m so khớp với bản đồ mặt bằng, UWB đo khoảng cách tới trạm và robot đứng yên. Lidar của cả bầy vẽ chung một bản đồ (người, xe đi qua tự được xóa). Mã: `web/loc.js`. Kiểm tra `node test/loc_test.js` trên nhà lớn: lý tưởng 35/35, chỉ encoder 17/35, encoder + IMU 26/35, thêm lidar 35/35 (sai số TB 1–2 cm).

**Chuỗi lệnh:** nối nhiều bước bằng “rồi”, dấu phẩy, “sau đó”, “tiếp theo”; thêm bước “chờ 3 giây”, “quay về trạm”. Ví dụ “tới tủ thuốc rồi tới giường 103, chờ 2 giây, quay về trạm”, hoặc “R2 tới giường 101 rồi tới giường 104”. Kiểm tra `node test/chain_test.js`: 5/5 chuỗi trên 5 bản đồ.

**Lệnh đi qua mạng mesh** (mặc định bật): lệnh xuất phát ở trạm, nhảy từng bước qua các robot (0,5 s một bước). Robot ngoài vùng sóng nhận gián tiếp, ví dụ `Trạm → R2 → R3 → R1`; nếu chưa có đường, lệnh chờ ở trạm và robot rảnh tự đi làm trạm tiếp sóng. Robot đang giữ lệnh mà đi lại gần robot đích thì trao tay. Kiểm tra `node test/netcmd_test.js`.

**Lệnh cho cả bầy:** “tất cả quay về trạm”, “cả bầy vào bếp”… gửi cùng lệnh cho mọi robot. **“Tất cả khám phá”** chia các phòng cho cả bầy theo kiểu đấu giá (cặp robot–phòng gần nhất được chọn trước), mỗi phòng: vào → quét 360° → bản đồ lidar chung; xong thì về trạm. Thêm bước “quét” cho chuỗi lệnh. Đo `node test/explore_test.js` (thời gian bản đồ đạt 90 %): nhà lớn 173 s → 52 s (3 robot), kho 114 s → 43 s, bệnh viện 160 s → 62 s; tòa nhà bê tông các phòng nối thành một chuỗi nên thêm robot không nhanh hơn (cổ chai ở cửa).

**Thẻ 📖 Câu lệnh** (thanh bên trái): liệt kê mọi kiểu lệnh (đơn, chuỗi, bước đặc biệt, từng robot, cả bầy), các hành vi robot tự làm, và ví dụ theo bản đồ đang chọn. Chạm một câu lệnh để đưa vào ô lệnh.

**Bầy tự tổ chức kiểu kiến** (lệnh “tất cả khám phá kiểu kiến”): không trạm chia việc; quét xong phòng nào robot để lại “mùi” (phòng tô xanh, phai dần), robot chỉ ngửi được mùi phòng mình đang đứng, có sóng thì trao đổi thêm; rảnh thì tự chọn phòng chưa có mùi gần nhất, tới nơi thấy mùi mới thì đổi việc. Giả lập lỗi: “R2 hỏng”, ô 📵 Gây nhiễu. So sánh `node test/ant_test.js` (4 robot, thời gian quét đủ mọi khu):

| Bản đồ | Bình thường (trạm / kiến) | Hỏng 1 robot | Hỏng 1 robot + mất sóng |
|---|---|---|---|
| Nhà lớn | 102 s / **53 s** | **84 s** / 93 s | chưa xong (4/5) / **232 s** |
| Kho hàng | 60 s / **44 s** | **56 s** / 127 s | chưa xong (2/3) / **150 s** |
| Bệnh viện | **118 s** / 122 s | 151 s / **101 s** | chưa xong (6/7) / **275 s** |
| Tòa nhà bê tông | 110 s / **100 s** | **110 s** / 132 s | **110 s** / 123 s |

Ghi chú: robot hỏng đúng giữa khung cửa thì chắn lối, cách nào cũng tắc; bài đo cho robot hỏng ở chỗ không chắn cửa.

**Do thám + tập trung** (“tất cả do thám tìm tủ lạnh rồi tập trung, chờ 10 giây, quay về trạm”): cả bầy tỏa đi tìm kiểu kiến (kể cả khi đồ đã bị dời); ai thấy trước báo qua mạng mesh, robot nhận tin tới đứng quanh đồ vật (mỗi con một chỗ, cách tường ≥ 0,4 m); đủ người thì chờ N giây rồi mỗi robot về chỗ đỗ riêng cạnh trạm. Mất sóng: tin chỉ lan khi gặp nhau, robot đi hết phòng thì tuần lại phòng cũ để gặp đồng đội; quá 3 phút không liên lạc được thì không chờ nữa. Kiểm tra `node test/hunt_test.js`: 10/10 tình huống (5 bản đồ × có/mất sóng) tìm thấy, tập trung đủ và về trạm.

**Cảnh giới** (“tất cả cảnh giới mỗi 30 giây”, “tất cả cảnh giới bếp, phòng khách mỗi 20 giây”): chia vùng cho từng robot (viền màu robot), tuần tra vào phòng → quét, hết vòng nghỉ N giây rồi rà lại; robot hỏng, kẹt hoặc mất nhịp tim quá 20 s → robot đang rảnh (ưu tiên) hoặc gần nhất tiếp quản thêm vùng; quay lại được thì trả vùng. “tất cả dừng” hủy mọi nhiệm vụ và về trạm. Kiểm tra `node test/guard_test.js`.

**Cảnh giới thích nghi** (mặc định; chọn ở tab Kịch bản hoặc gõ “cố định”/“thích nghi” trong lệnh): mỗi điểm quan sát có “tuổi” = thời gian chưa ai xem; robot rảnh chọn điểm có điểm số = tuổi − 8 × quãng đường + 40 nếu thuộc vùng ưu tiên của mình, bỏ qua điểm robot khác đã nhận; mọi điểm còn mới hơn chu kỳ thì nghỉ. Không cần luật riêng cho hành lang hay cho từng kiểu sự cố. So sánh `node test/guard_adapt_test.js` (thông tin cũ nhất, giây, 4 robot, 7 phút):

| Bản đồ | Bình thường (cố định / thích nghi) | R2 hỏng | R2 hỏng sóng + R3 chết |
|---|---|---|---|
| Nhà lớn | 165 / **122** | **165** / 183 | 299 / **160** |
| Kho hàng | 37 / **31** | 40 / **30** | 264 / **119** |
| Bệnh viện | **185** / 192 | **290** / 322 | 345 / **285** |
| Tòa nhà bê tông | **42** / 147 | 307 / **151** | 358 / **141** |

**Bảng 🛰 Bầy & phân công** (góc dưới phải sân, hiện khi có ≥ 2 robot): mỗi robot đang làm gì, vùng của nó (gồm vùng nhận thay ai), sóng; nút 💥 📵 🔧 để can thiệp ngay lúc đang chạy và 🎲 sự cố ngẫu nhiên. Trên sân: đường chấm nối robot → chỗ đang được giao; khu được chuyển giao nhấp nháy viền màu robot nhận việc kèm nhãn “R1 nhận thay R2”.

**Gây sự cố có chủ đích** – là tùy chọn, mặc định TẮT; bật ô “⚠ Chế độ thử sự cố” trong tab Kịch bản thì mới hiện nút ⚠ Gây sự cố và 💥 📵 🔧 trên bảng Bầy & phân công. Robot chỉ khuất sóng sau tường vẫn được coi là đang làm việc bình thường (không bị giao việc cho robot khác), trừ khi bật ô “mất liên lạc quá 60 s cũng coi là sự cố”. Các bước: 1) chọn một hoặc nhiều robot (hoặc 1–3 robot ngẫu nhiên); 2) loại sự cố: 💥 hỏng hẳn, 📵 cắt sóng, 🪤 kẹt 30 s, 🎲 lỗi bất kỳ, 🔧 sửa; 3) lúc xảy ra: ngay, sau 10 s, sau 30 s, ngẫu nhiên trong 60 s (bí mật). Danh sách sự cố đã hẹn có nút ✕ để hủy. **Xóa / khôi phục đồ vật**: danh sách có ô tích theo phòng (tab Kịch bản), bỏ tích = đồ bị lấy khỏi nhà, tích lại = trả về.

**Sự cố chen ngang:** “R2 hỏng” (chết hẳn), “R3 mất sóng” (vẫn chạy nhưng không liên lạc được), “R2 sửa”, “sự cố ngẫu nhiên 2” (2 robot bất kỳ gặp lỗi trong 60 s tới, không báo trước); hoặc nút 💥 📵 🔧 cạnh tên từng robot trong danh sách bầy. Cảnh giới đi tới các điểm quan sát (phòng dài > 5 m có 2–3 điểm) rồi quét 360°. Kiểm tra `node test/fault_test.js`.

**Xử lý sự cố:** 🗑 Xóa đồ vật (tab Kịch bản) – robot vẫn tìm theo trí nhớ, tìm khắp nơi không thấy thì báo “không còn” rồi tự về trạm; khi cả bầy do thám mà quét hết không thấy thì cả bầy về trạm. Chống kẹt: 40 s không đi được 0,4 m → bỏ nhiệm vụ, tự về trạm (kẹt tiếp → đứng yên báo cần người gỡ). Thời hạn mỗi nhiệm vụ (không / 3 / 5 / 10 phút). Tốc độ xe tối đa chọn nhanh trong tab Kịch bản (0,2–0,6 m/s; bộ não huấn luyện ở 0,3 m/s).

**Dời đồ đạc:** có nút xáo trộn ngẫu nhiên, hoặc chạm để dời từng món. Robot không được báo khi đồ bị dời. Nó có **trí nhớ đồ vật**: tìm ở phòng cũ không thấy thì đi tìm các phòng khác, và vừa đi vừa nhìn để cập nhật trí nhớ.

Kiểm tra:
- `node test/house_test.js`: đồ ở chỗ cũ, thành công 56–58/60 nhiệm vụ.
- `node test/house_shuffle_test.js`: đồ bị xáo trộn, có người và mèo đi lại, thành công 79/84.

**Chế độ Sân huấn luyện 5 cấp:**

1. Năm cấp kịch bản giống lúc huấn luyện, chọn bằng mã bản đồ (seed) nên lặp lại được.
2. Bốn bộ não có sẵn. Có thể tải thêm `.npz` hoặc `.json`, lái tay (phím mũi tên, WASD, nút trên điện thoại), hoặc tự viết bộ điều khiển bằng JavaScript.
3. Bốn góc nhìn: 2D từ trên, 3D xoay, 3D bám xe, mắt robot.
4. Theo dõi trực tiếp 12 số đầu vào và 128 nơ-ron lớp ẩn.
5. Chấm điểm hàng loạt trên 5 cấp và so sánh các bộ não; kết quả xuất CSV.
6. Sửa bản đồ: thêm trụ, hộp, tường, người đi lại; đặt đích và điểm xuất phát; lưu bản đồ, xuất/nhập JSON.
7. Đổi thông số robot (bánh, tốc độ, cảm biến), xuất hồ sơ robot.

## Dự trù cho dự án sau

Trên trang có sẵn đối tượng `window.RobotLab`:

```js
RobotLab.registerRobot({ name: "Robot 4 bánh", wheel_base: 0.18, v_max: 0.5 }); // robot mới
RobotLab.loadBrain(json);            // bộ não mới (MLP nhiều lớp, tanh/relu)
RobotLab.loadScenario(map);          // bản đồ mới
RobotLab.setController(obs => [1, 0]);
RobotLab.benchmark(3, 50);           // chấm điểm cấp 3, 50 lượt
```

Muốn thêm một robot mới (drone, robot chó, xe 4 bánh…), viết một `Sim` mới trong `web/core.js` có cùng giao diện `load()` / `step()` / `obs`. Phần giao diện giữ nguyên.

## Lưu ý

Bộ não bản 1 trên Kaggle (26/11) đi lùi khoảng 95% số bước. Lý do: điểm thưởng không phạt việc đi lùi, còn lớp an toàn chỉ chặn đi tiến, nên lùi trở thành cách "lách luật". Vì xe chỉ có cảm biến ở phía trước, lùi tức là lái mù. Bản 2 đã phạt đi lùi. Bảng chấm điểm trên trang có thêm cột % bước lùi để kiểm tra.


Phần vật lý ở đây là bản 2D gần đúng của PyBullet. Cấp 1 đến 3 khớp với số liệu Kaggle; cấp 4 và 5 thấp hơn khoảng 10–18%. Trang này dùng để so sánh và giảng dạy; số liệu chính thức vẫn lấy từ Kaggle.

Chạy thử trên máy: `cd web && python3 -m http.server`, rồi mở `http://localhost:8000`. Có thể bật GitHub Pages cho thư mục `web/`.

Thêm bộ não mới: `python3 tools/npz2json.py policy_pi.npz web/brains/ten_moi.json "Tên hiển thị"`, (bản cũ dùng `BUILTIN_BRAINS` trong `web/app.js`, nay đã xoá – xem nhánh `luu-tru-ban-cu`).

## Lớp gỡ kẹt (30/11) – không cần huấn luyện lại
Bộ não PPO chỉ "nhìn" phía trước và bị hút về đích, nên dễ lao vào góc/ngõ cụt rồi đứng đó (lớp an toàn chặn đi tiến, bản 2 lại bị phạt lùi → đứng yên tới hết giờ). Lớp gỡ kẹt (`core.makeUnstuck`, ô 🧩 trong tab Robot, mặc định bật) nằm trên bộ não:
1. **Phát hiện**: 2,5 s xe dịch < 12 cm, hoặc siêu âm báo sát vật liên tục 1,5 s.
2. **Thoát**: lùi ngắn → quay 1 vòng ghi siêu âm → xoay về hướng thoáng nhất (tránh hướng điểm kẹt) → chạy thẳng 0,5–1 m → trả quyền cho bộ não.
3. **Nhớ điểm kẹt** (✖ đỏ trên sân): hướng tới đích đưa vào bộ não bị đẩy lệch khỏi các điểm đã kẹt (trường thế ảo) → không lao vào lại. Kẹt lại cùng chỗ thì lùi/chạy xa hơn, đổi chiều quay.

Kết quả 60 lượt/cấp (tới đích/va chạm/hết giờ):
```
ban2_phat_lui gốc    c1: 60/0/0 | c2: 55/2/3 | c3: 45/6/9 | c4: 26/5/29 | c5: 29/18/13
ban2_phat_lui GỠ KẸT c1: 60/0/0 | c2: 58/2/0 | c3: 53/7/0 | c4: 35/9/16 | c5: 31/21/8
hoc_thang_300k gốc    c1: 60/0/0 | c2: 57/3/0 | c3: 42/9/9 | c4: 27/3/30 | c5: 31/15/14
hoc_thang_300k GỠ KẸT c1: 60/0/0 | c2: 57/3/0 | c3: 50/10/0 | c4: 37/11/12 | c5: 39/13/8
```
Sửa kèm: vị trí ước lượng cũ của lớp định vị (`sim.est`) không còn bị mang sang sân 5 cấp — trước đây sau khi dùng chế độ Nhà có bật tự định vị, bộ não ở sân 5 cấp nhận sai hướng tới đích.

## Pin & trạm sạc (30/11, sửa 01/12)
Tab Kịch bản → nhóm **Pin & trạm sạc**: bật/tắt, tốc độ hao (×1 thật ≈ 0,25 %/m + 0,02 %/s; ×3/×6/×10 tua nhanh, sạc nhanh theo), thanh đặt pin cho từng robot/cả bầy. Lệnh: “R2 pin 8%”, “R2 về sạc”. Đế sạc cạnh trạm + 1 ô chờ.

Luật (`swarm.batteryTick`, mỗi 0,5 s):
1. Pin < 10 % → đế trống thì về sạc; đế có xe khác thì vẫn làm nhiệm vụ.
2. Ngưỡng nguy hiểm = pin vừa đủ chạy về đế (theo quãng đường, tối thiểu 2 %). Tới ngưỡng → về gấp; **xe ở đế có pin nhiều hơn (hơn ≥ 3 %) bắt buộc nhường**, kể cả đang sạc dở – không nhường thì xe kia hết pin và bị vô hiệu hóa. Xe ở đế ít pin hơn thì xe tới sau đứng ô chờ; xe ở đế sạc lên nhiều hơn thì lại phải nhường.
3. Xe giữ lượt mà còn ở xa thì xe đang ở ô chờ được sạc tạm, xe kia về gần thì nhường lại.
4. Xe đi về đế 60 s không tiến gần hơn (kẹt đường) → nhả lượt cho xe khác, vẫn tìm đường về.
5. Sạc đầy 100 % → quay lại nhiệm vụ. Hết pin giữa đường → đứng im (đặt lại pin để chạy tiếp).

`test/battery_test.js` (4 robot cảnh giới 900 s, hao ×3; và tình huống “R1 đang sạc 60 %, R2 ở xa còn vừa đủ về”):
```
nha5: dock (-4.2,-1.0) · về sạc 13 · cắm sạc 11 · đầy 5 · chờ trạm (vẫn làm) 9 · nhường 7 · HẾT PIN 0 · ít nhất 2/4 robot luôn làm việc
   pin cuối: R1 39% R2 15%(ve) R3 70% R4 22%(cho)
benhvien: dock (-3.8,-0.1) · về sạc 12 · cắm sạc 11 · đầy 6 · chờ trạm (vẫn làm) 7 · nhường 4 · HẾT PIN 1 · ít nhất 1/4 robot luôn làm việc
   pin cuối: R1 70%(sac) R2 48% R3 0% R4 88%
kho: dock (-6.0,0.5) · về sạc 9 · cắm sạc 8 · đầy 6 · chờ trạm (vẫn làm) 4 · nhường 2 · HẾT PIN 0 · ít nhất 2/4 robot luôn làm việc
   pin cuối: R1 44% R2 58% R3 24%(ve) R4 23%
nha5: R1 đang sạc 60 %, R2 còn 19.7 % → R1 nhường ✔ · R2 đã cắm sạc ✔ (còn 11.9 %)
kho: R1 đang sạc 60 %, R2 còn 23.0 % → R1 nhường ✔ · R2 đã cắm sạc ✔ (còn 12.8 %)
benhvien: R1 đang sạc 60 %, R2 còn 20.6 % → R1 nhường ✔ · R2 đã cắm sạc ✔ (còn 10.7 %)
```
Còn 1 lần hết pin ở bệnh viện: robot kẹt định tuyến ở hành lang (lỗi điều hướng, không phải luật pin) – lớp pin đã nhả lượt để 3 xe còn lại vẫn sạc bình thường.

## Giao diện (01/12)
- Bộ icon nét mảnh tự vẽ `web/icons.js` (70+ icon SVG, dùng chung cho HTML và bản đồ canvas) thay toàn bộ emoji; chữ trong nhật ký/trạng thái tự đổi emoji → icon.
- Các đoạn diễn giải dài chuyển hết về tab **Giải thích** (có mục lục, dạng thuật ngữ – định nghĩa); ở các tab chỉ còn nút ⓘ cạnh tiêu đề nhóm để nhảy tới đoạn giải thích tương ứng.


## Bản đồ Doanh trại 30 × 30 m (01/12, rút từ 160 × 100 → 40 × 40 → 30 × 30 m)
4 khu 20 × 20 m (cổng & xe chiến đấu, hàng không, chỉ huy, doanh trại) nối bằng đường nhựa; 7 nhà (gác, tòa điều hành, nhà ăn, y tế, tháp điều khiển, doanh trại, kho quân khí); xe tăng, thiết giáp, xe tải, xe nhiên liệu, trực thăng, máy bay, 2 tháp canh, ụ bao cát, cột cờ, cây; vẽ chi tiết 2D có bóng đổ và mô hình 3D. Robot đi qua tâm khu rồi mới tới lối đi/đồ vật (trục giữa khu luôn thông). GPS RTK + 9 mốc UWB.
Kiểm tra: `node test/doanhtrai_test.js` 22/22 lệnh; `node test/maps_test.js doanhtrai` (có tự định vị) 146/148.

## Sửa triệt để "rúc góc" trong chế độ Nhà (02/12)
Nguyên nhân (tìm bằng `test/stuck_test.js` – xuất phát ngẫu nhiên vị trí + hướng ở mọi bản đồ):
1. **Lùi mù vào vật phía sau**: chạm vật phía SAU nhưng lệnh thoát luôn là "lùi 10 cm" → chạm lại → vòng lặp vô tận. Nay tính điểm chạm gần nhất trên vật; chạm phía sau thì tiến ra.
2. **Giao lối vòng cho bộ não PPO**: mũi xe sát vật → lớp an toàn cấm tiến, bộ não (bị phạt lùi) không dám lùi → đứng im. Nay đoạn lối vòng do Navigator tự lái: lùi khỏi vật, xoay đúng hướng thoáng, chạy thẳng.
3. **Không có trí nhớ điểm kẹt, đổi phía liên tục**: quét xong chọn trái, lần sau chọn phải… và bộ não lại bị đích hút về góc cũ. Nay nhớ điểm kẹt (trường thế ảo đẩy hướng đích), kẹt lặp lại thì giữ một phía, đi xa dần; kẹt ≥ 3 lần → về giữa phòng; tới một cửa kẹt 4 lần → coi cửa bị chắn, tìm cửa khác.
4. **Không thấy mốc phòng thì bỏ cuộc**: nay dùng vị trí ước lượng (encoder + con quay).
5. **Đồ bị che khi đứng giữa phòng**: tới tận chỗ nhớ đặt đồ để nhìn lại trước khi kết luận "không có".

Kết quả: trước 137/150 (91 %) → sau **360/360** (60 lượt × 6 bản đồ); `maps_test` 333/333 ở cả 6 bản đồ.

## Giao diện (02/12)
Thanh đầu trang tối giản (logo chữ giãn + vệt quỹ đạo, menu các lab: Trang chủ · Robot bầy đàn · Vật thể bay thông minh · USV tự hành – các lab khác "sắp ra mắt"); thông tin tác giả ở chân trang; bảng Bầy & phân công thành mục "Bầy" ở thanh bên; nút thu phóng nằm trong thanh điều khiển dưới sân.
