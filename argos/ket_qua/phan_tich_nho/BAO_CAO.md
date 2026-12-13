# BÁO CÁO THÍ NGHIỆM BẦY KIẾN TRÊN ARGoS
**NGUYỄN SỸ HIỆP** – Trường ĐH Công nghệ Thông tin và Truyền thông (ICTU), ĐH Thái Nguyên

Tệp: `nho.csv` · 72 lần chạy · chỉ số chính: **t95** = thời điểm người điều khiển (bản đồ ở tổ/trạm) biết 95 % mặt bằng; lần chưa đạt 95 % trong 900 s được tính bằng 900 s (bảo thủ). Sai số: khoảng tin cậy 95 %.

## Hình 1. nha5 – thời gian người điều khiển biết 95 % mặt bằng theo tầm sóng (tường còn ×0.35)
![](h1_nha5_tam_song_k0.35.png)

## Hình 2. nha5 – thời gian người điều khiển biết 95 % mặt bằng theo tầm sóng (tường còn ×0.6)
![](h2_nha5_tam_song_k0.6.png)

### Bảng – nha5: t95 trung bình (s), không hỏng

| Số con | Tầm sóng (m) | Tường | Bầy kiến | Có trạm | Kiến nhanh hơn |
|---|---|---|---|---|---|
| 4.0 | 8 | ×0.35 | 78 | 166 | +53 % |
| 4.0 | 8 | ×0.6 | 64 | 74 | +14 % |
| 4.0 | 25 | ×0.35 | 59 | 59 | +0 % |
| 4.0 | 25 | ×0.6 | 59 | 59 | +0 % |

## Độ bền: xe hỏng giữa chừng và trạm hỏng

| Sân | Kiến trúc | Tỉ lệ xe hỏng | Trạm hỏng | Tỉ lệ lần đạt 95 % | t95 TB (s) | Bản đồ riêng TB mỗi con (%) | Số lần chạy |
|---|---|---|---|---|---|---|---|
| nha5 | Bầy kiến (không trạm) | 0% | không | 100% | 65 | 95 | 12 |
| nha5 | Bầy kiến (không trạm) | 25% | không | 75% | 340 | 95 | 12 |
| nha5 | Có trạm (đối chứng) | 0% | không | 100% | 90 | 94 | 12 |
| nha5 | Có trạm (đối chứng) | 0% | có | 0% | 900 | 97 | 12 |
| nha5 | Có trạm (đối chứng) | 25% | không | 67% | 410 | 94 | 12 |
| nha5 | Có trạm (đối chứng) | 25% | có | 0% | 900 | 95 | 12 |

## Ghi chú trung thực
- ARGoS mô phỏng robot tròn bánh vi sai (foot-bot), lập đường né thân xe thật bán kính 0,12 m; lidar 72 tia tầm 4 m và luật sóng (tầm × hệ số tường) giống bản web.
- Dùng để so sánh **thuật toán bầy**; cơ khí, ma sát, trượt bánh kiểm bằng bản web (MuJoCo) và xe thật.
- Thông số bầy lấy từ `xe4wd/bay_thong_so.json` – cùng tệp với xe thật và bản web.
