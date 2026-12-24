# Bản đồ móc – HopNhat.prototype

Tự sinh bởi `node tools/ban_do_moc.mjs` – không sửa tay.

Thứ tự nạp: `honhat.js` → `honhat-mo-rong.js` → `honhat-them.js` → `honhat-kichban.js` → `honhat-bosung.js` → `honhat-tim-ky.js` → `honhat-cho-dung.js` → `honhat-ngang-hang.js` → `honhat-mat-tin.js` → `honhat-tram-chuyen.js` → `honhat-cay.js` → `honhat-slam.js` → `honhat-manhinh.js` → `honhat-dienthoai.js` → `honhat-dt-lai.js`

Mỗi dòng đọc từ trong ra ngoài. **bọc**: lớp này gọi lại lớp trước. **THAY HẲN**: lớp trước không còn chạy trên web.

| Hàm | Số lớp | Chuỗi (trong → ngoài) |
|---|---|---|
| `moRongTick` | 9 | honhat (gốc) → honhat-mo-rong (bọc) → honhat-them (bọc) → honhat-kichban (bọc) → honhat-bosung (bọc) → honhat-cho-dung (bọc) → honhat-ngang-hang (bọc) → honhat-tram-chuyen (bọc) → honhat-slam (bọc) |
| `kpBatDau` | 4 | honhat (gốc) → honhat-mo-rong (bọc) → honhat-bosung (bọc) → honhat-ngang-hang (bọc) |
| `moRongDung` | 4 | honhat-mo-rong (gốc) → honhat-them (bọc) → honhat-bosung (bọc) → honhat-ngang-hang (bọc) |
| `thoatTick` | 4 | honhat-mo-rong (gốc) → honhat-kichban (bọc) → honhat-ngang-hang (bọc) → honhat-dt-lai (bọc) |
| `batTuanTra` | 3 | honhat-mo-rong (gốc) → honhat-them (THAY HẲN) → honhat-kichban (bọc) |
| `lenhChu` | 3 | honhat-mo-rong (gốc) → honhat-them (bọc) → honhat-ngang-hang (bọc) |
| `lienKet` | 3 | honhat-mo-rong (gốc) → honhat-kichban (bọc) → honhat-ngang-hang (bọc) |
| `anNinhTick` | 2 | honhat-mo-rong (gốc) → honhat-bosung (THAY HẲN) |
| `boCuoc` | 2 | honhat-them (gốc) → honhat-kichban (bọc) |
| `buoc` | 2 | honhat (gốc) → honhat-ngang-hang (bọc) |
| `cungMang` | 2 | honhat-mo-rong (gốc) → honhat-ngang-hang (bọc) |
| `dauGia` | 2 | honhat (gốc) → honhat-cho-dung (bọc) |
| `denNoi` | 2 | honhat-mo-rong (gốc) → honhat-kichban (bọc) |
| `diNguoi` | 2 | honhat-mo-rong (gốc) → honhat-bosung (bọc) |
| `dinhViTick` | 2 | honhat-mo-rong (gốc) → honhat-bosung (THAY HẲN) |
| `doiDo` | 2 | honhat-them (gốc) → honhat-kichban (bọc) |
| `ghi` | 2 | honhat (gốc) → honhat-ngang-hang (bọc) |
| `ghiNho` | 2 | honhat-mo-rong (gốc) → honhat-bosung (bọc) |
| `kenhToi` | 2 | honhat-mo-rong (gốc) → honhat-kichban (bọc) |
| `ketThucAnNinh` | 2 | honhat-mo-rong (gốc) → honhat-bosung (bọc) |
| `khoiPhuc` | 2 | honhat (gốc) → honhat-kichban (bọc) |
| `khopLidar` | 2 | honhat-mo-rong (gốc) → honhat-bosung (bọc) |
| `kpChon` | 2 | honhat (gốc) → honhat-bosung (bọc) |
| `kpQuet` | 2 | honhat (gốc) → honhat-slam (bọc) |
| `kpTick` | 2 | honhat (gốc) → honhat-tim-ky (bọc) |
| `lenhMot` | 2 | honhat (gốc) → honhat-kichban (bọc) |
| `nhTruyen` | 2 | honhat-ngang-hang (gốc) → honhat-mat-tin (THAY HẲN) |
| `thay` | 2 | honhat (gốc) → honhat-kichban (bọc) |
| `timTen` | 2 | honhat-mo-rong (gốc) → honhat-them (bọc) |
| `ttLienLac` | 2 | honhat-them (gốc) → honhat-ngang-hang (bọc) |
| `ttTick` | 2 | honhat-them (gốc) → honhat-kichban (bọc) |
| `tuanTiep` | 2 | honhat-mo-rong (gốc) → honhat-them (THAY HẲN) |

Tổng: 32 hàm có từ 2 lớp trở lên.
