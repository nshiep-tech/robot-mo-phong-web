# Thí nghiệm swarm robot của MIT (Swarm Autobots)

**NGUYỄN SỸ HIỆP** - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Kho này để chạy thử và tham khảo mô phỏng bầy xe [Swarm Autobots](https://github.com/Maaz-qureshi98/Swarm-Autobots) của Maaz Ahmad Qureshi, Sehrish Gul, Hammad Liaqat và Saleem Aslam. Thuật toán, bộ mô phỏng và phần mềm ESP32 là của họ. Phần thêm vào ở đây là trang web mô phỏng, cách chạy và chú thích tiếng Việt.

Bốn xe giữ đội hình, chỉ nói chuyện bằng ESP-NOW phát quảng bá nên tin có thể mất. Trưởng nhóm được bầu qua nhịp tim: xe trưởng nhóm im lặng thì xe khác lên thay.

![Trưởng nhóm hỏng, xe khác lên thay](hinh/hong_truong_nhom.gif)

## Trang web mô phỏng

`index.html` là trang web chạy ngay trên trình duyệt, dùng được cả trên điện thoại: kéo thanh mất tin, cho trưởng nhóm hỏng, đổi đội hình, thêm vật cản lạ, chạy 100 lượt để lấy số liệu.

Nội dung này chuyển từ kho nsh3 sang nhánh `thi-nghiem-swarm-robot-cua-MIT` của kho robot-mo-phong-web. GitHub Pages của kho phục vụ nhánh `main`, nên trang ở nhánh này chưa có địa chỉ web riêng. Xem thử trên máy: `python3 -m http.server`, rồi mở http://localhost:8000.

`mo_phong.js` viết lại thuật toán gốc bằng JavaScript. Lệnh `python3 kiem_tra/doi_chieu.py` so nó với bản Python: cùng bản đồ, cùng chuỗi nhiễu, 36 lượt, 36.000 bước, lệch lớn nhất 1,3 × 10⁻¹⁰.

## Chạy bản Python gốc trên Google Colab

[Mở trong Google Colab](https://colab.research.google.com/github/nshiep-tech/robot-mo-phong-web/blob/thi-nghiem-swarm-robot-cua-MIT/colab/swarm_autobots.ipynb), rồi bấm chạy từng ô. Không cần cài gì, không cần GPU.

## Chạy trên máy tính

```bash
git clone -b thi-nghiem-swarm-robot-cua-MIT --single-branch https://github.com/nshiep-tech/robot-mo-phong-web.git swarm
cd swarm
pip install -r requirements.txt
python3 chay_mo_phong.py --hong-truong-nhom 12
```

| Muốn xem | Thêm vào sau `python3 chay_mo_phong.py` |
|---|---|
| Mất 60% tin, có 2 vật cản lạ | `--mat-tin 0.6 --vat-can-la 2` |
| Trưởng nhóm hỏng ở giây 12 | `--hong-truong-nhom 12` |
| Đổi tam giác sang chữ Y ở giây 12 | `--doi-doi-hinh 12` |
| Bảng số liệu theo mức mất tin | `--bang` |

Kết quả là ảnh động `ket_qua.gif`.

## Kết quả chạy thử (24/12/2026)

Đội hình chữ Y, 4 xe, 40 lượt mỗi mức, lệnh `--bang`:

| Mất tin | Tới đích | Lệch đội hình thật | Hồi phục khi mất trưởng nhóm |
|---|---|---|---|
| 0% | 100% | 0,187 m | 1,65 giây |
| 20% | 100% | 0,188 m | 1,65 giây |
| 40% | 100% | 0,190 m | 1,75 giây |
| 60% | 100% | 0,190 m | 1,95 giây |

- Hồi phục được trong 98% số lượt (39 trên 40).
- Tính chặt hơn, tức là lúc dừng mọi xe lệch dưới 0,5 m và không va chạm, thì đạt 88-89% (100 lượt mỗi mức). Các lượt trượt đều do xe lệch vị trí, không do va chạm.
- Đây là mô phỏng. Theo tác giả, phần bầu trưởng nhóm, đổi đội hình và dự đoán chưa chạy trên xe thật.

## Trong kho có gì

- `index.html`, `mo_phong.js`: trang web mô phỏng. `kiem_tra/`: bài đối chiếu với bản gốc.
- `chay_mo_phong.py`, `colab/`, `hinh/`: phần thêm vào để chạy thử bản Python.
- `swarm_autobots/`: mã gốc, bản [5475d55](https://github.com/Maaz-qureshi98/Swarm-Autobots/tree/5475d55563025899f3d8e421d5c9ffd1e3474ab7) ngày 15/12/2026.
  - `sim/`: bộ mô phỏng. Kênh ESP-NOW có mất tin nằm trong `sim/core.py`, hàm `comm_step`.
  - `firmware/`: phần mềm ESP32 và bài đo mất tin `espnow_loss_test`.
  - `ros2_ws/`: gói ROS 2 Jazzy.

Khác với bản gốc: ảnh chụp và ảnh CAD không được chép sang, vì tác giả giữ bản quyền. README gốc trỏ ảnh về kho của họ. Vì vậy lệnh `make figs` của bản gốc sẽ thiếu ảnh nếu chạy ở đây.

## Giấy phép

Mã gốc theo [giấy phép MIT](LICENSE), © 2021-2026 Maaz Ahmad Qureshi, Sehrish Gul, Hammad Liaqat, Saleem Aslam. Bài báo của họ đang chuẩn bị, nên khi dùng hãy dẫn về kho gốc. Chữ "MIT" ở đây là tên giấy phép mã nguồn mở, không phải Viện Công nghệ Massachusetts.
