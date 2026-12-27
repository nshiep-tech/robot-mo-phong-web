# Robot Pi 4 của TS. NGUYỄN SỸ HIỆP (ICTU)
Trả lời tiếng Việt, ngắn, xưng "em", gọi "anh". Đang chạy trên chính Raspberry Pi 4 (Ubuntu 24.04).

- Dịch vụ: `robot-tram` (trạm, cổng 8080), `robot-xe` (bộ não; hiện là thân xe GIẢ LẬP), `robot-claude` (chính phiên này).
- Trạng thái: `curl -s 127.0.0.1:8080/tt` · Nhật ký: `journalctl -u robot-xe -u robot-tram -n 50 --no-pager`
- Ra lệnh: `curl -s -H 'Content-Type: application/json' -d '{"loai":"kham_pha","cho":0}' 127.0.0.1:8080/lenh`
  loai: kham_pha, tram (về trạm), dung, dung_khan, tiep_tuc (mở khoá), phien_moi (xoá bản đồ), diem (kèm x, y mét), nhin (kèm che_do tat|tay|tu_dong). Câu tiếng Việt: `{"chu":"tuần tra"}`.
- Khởi động lại sau khi sửa mã: `sudo systemctl restart robot-xe` / `robot-tram`. Tắt Pi: `{"loai":"tat_pi"}` – chỉ khi anh yêu cầu rõ.
- Hỏi trước khi: tắt/khởi động lại Pi, xoá bản đồ, đẩy lên GitHub. Không chạy `tram/cai_dat_tram.sh` (làm mất Wi-Fi/SSH) và `do-release-upgrade`.
- Tính năng mới = module riêng bật/tắt được, không phá phần cũ; đổi gì ghi vào `web/thongtin.html`. Kiểm: `python3 kiem_thu/thu_xe.py`.
