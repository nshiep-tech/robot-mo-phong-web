# Quy ước code – bắt buộc cho mọi lần thêm hoặc sửa

Chủ dự án: **NGUYỄN SỸ HIỆP** – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên. Áp dụng từ 22/12/2026.

> **Gửi Claude ở phiên mới:** anh Hiệp yêu cầu mọi lần thêm hoặc sửa code phải vừa **hoàn thành nhiệm vụ**, vừa **giữ nguyên tính năng đang có**, vừa **tối ưu code**. Đọc tài liệu này cùng `HANDOFF_BAY_DAN.md` trước khi sửa.

## 1. Trước khi sửa
- `git pull` trước, vì có phiên khác cũng commit vào repo này.
- Đọc `BAN_DO_MOC.md` để biết hàm định sửa đang bị những module nào bọc lại, theo thứ tự nào.
- Tìm hàm có sẵn trước khi viết mới. Ví dụ phép tính tia–vật cản đã có `HopNhat.hit`, không chép lại.

## 2. Khi viết
- **Không để code chết.** Hàm mới thay hẳn hàm cũ thì xoá hàm cũ, trừ khi bài kiểm thử Node còn gọi tới nó (ghi chú rõ lý do).
- **Không chép code giữa các tệp.** Hàm dùng ở 2 nơi trở lên thì đưa về một chỗ và xuất ra.
- **Tính năng mới là module riêng, bật/tắt được.** Module bọc hàm theo mẫu `const oX = P.x; P.x = function () { … oX.call(this) … }`, rồi chạy `node tools/ban_do_moc.mjs` để cập nhật bản đồ móc.
- **Tải khi cần.** Phần nặng hoặc ít dùng thì chỉ nạp khi người dùng bật, không nạp lúc mở trang. Ví dụ:
  - bản cũ Nhà / Sân 5 cấp trong `web/index.html`: hàm `taiBanCu`;
  - phần so sánh bản cũ trong `web/honhat.html`: hàm `taiJs`.
- Không cài thêm thư viện nếu vài dòng code tự viết làm được.
- Trang phải chạy mượt trên iPhone 12 và laptop cũ (Dell Vostro 3550). Không vẽ lại khi không có gì thay đổi.

## 3. Trước khi commit
1. `node test/trang_cu_phap_test.mjs`: cú pháp mọi script trong các trang web.
2. `node tools/ban_do_moc.mjs --kiem`: bản đồ móc còn khớp mã.
3. Chạy bài kiểm thử Node liên quan. Sửa phần lõi thì chạy cả bộ: `node test/tong_hop_chay.mjs`.
4. Mở trang bằng Playwright ở cỡ 390 px (iPhone) và 1366 px (máy tính): không có lỗi console, hình không lệch.
5. Đổi HTML/JS thì tăng số `BAN` trong `web/sw.js`.
6. Thêm hoặc sửa tính năng thì cập nhật `web/thongtin.html`.

## 4. Báo cáo
Ghi trung thực những gì đã đo. Phần nào chưa kiểm chứng thì ghi "chưa kiểm chứng".
