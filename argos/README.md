# Bầy kiến ngang hàng trên ARGoS
**NGUYỄN SỸ HIỆP** – Trường ĐH Công nghệ Thông tin và Truyền thông (ICTU), ĐH Thái Nguyên

Thử luật bầy kiến với 4–100 con để lấy số liệu viết bài. **Cùng luật, cùng thông số** với mô phỏng web và xe thật:

| Thành phần | Mô phỏng web | ARGoS (thư mục này) | Xe thật |
|---|---|---|---|
| Thông số bầy | `web/bay_thong_so.json` (chép từ xe4wd) | đọc `xe4wd/bay_thong_so.json` | `xe4wd/bay_thong_so.json` |
| Bản đồ | `web/house.js` | `ban_do/*.json` – **xuất thẳng từ web** (`xuat_ban_do.mjs`) + sân 40×40 (`tao_san.py`) | lidar thật |
| Sóng | tầm × hệ số mỗi tường | như web | đo thật trong nhà |
| Kiến: bản đồ riêng, trộn trong nhóm sóng, mang tin về tổ | `honhat-ngang-hang.js` | `src/kien.cpp` | `pi/bay.py` + `pi/xe.py` (CHE_DO="bay") |

## Chạy
```bash
# cài ARGoS 3 (một lần) – xem 1_notebook/05_bay-kien-argos trong repo kaggle-robot
cd argos && mkdir -p build && cd build && cmake .. -DCMAKE_PREFIX_PATH=/usr/local/share/argos3/cmake && make && cd ..
python3 chay.py thu                          # 1 lần: nhà 5 phòng, 4 kiến, sóng 9 m, bê tông
python3 chay.py lo --cau-hinh nho            # 72 lần, ~20 s
python3 chay.py lo --cau-hinh day_du         # 3600 lần – chạy trên Kaggle
python3 phan_tich.py ket_qua/nho.csv         # biểu đồ + BAO_CAO.md
```
Chỉ số chính **t95**: lúc người điều khiển (bản đồ ở tổ/trạm) biết 95 % mặt bằng. Kịch bản "trạm hỏng" chỉ áp cho kiến trúc có trạm.

## Giới hạn (trung thực)
Robot ARGoS là foot-bot tròn (lập đường né thân xe thật 0,12 m); lidar không nhiễu; không trượt bánh. ARGoS dùng để so sánh **thuật toán bầy**, phần cơ khí kiểm bằng bản web (MuJoCo) và xe thật.
