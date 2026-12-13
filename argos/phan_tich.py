#!/usr/bin/env python3
"""Phân tích kết quả ARGoS → biểu đồ (nền sáng) + BAO_CAO.md. – NGUYỄN SỸ HIỆP, ICTU
Chạy: python3 argos/phan_tich.py argos/ket_qua/day_du.csv [thư_mục_ra]"""
import os, sys, math
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

tep = sys.argv[1]; ra = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(tep), "phan_tich_" + os.path.splitext(os.path.basename(tep))[0])
os.makedirs(ra, exist_ok=True)
d = pd.read_csv(tep); d["ban_do"] = d["nhan"]
d["xong"] = d.t95 > 0
TMAX = d.thoi_gian.max()
d["t95_tinh"] = d.t95.where(d.xong, TMAX)        # chưa xong tính bằng thời gian tối đa (ước lượng bảo thủ)
MAU = {"kien": "#B23A48", "tram": "#2E6FBA"}; TEN = {"kien": "Bầy kiến (không trạm)", "tram": "Có trạm (đối chứng)"}
plt.rcParams.update({"figure.facecolor": "white", "axes.facecolor": "white", "font.size": 10, "axes.grid": True, "grid.color": "#E3E7EE"})


def tb_ci(s):
    s = s.dropna(); n = len(s)
    if n == 0: return float("nan"), float("nan"), 0
    m = s.mean(); e = 1.96 * s.std(ddof=1) / math.sqrt(n) if n > 1 else 0
    return m, e, n


dong = ["# BÁO CÁO THÍ NGHIỆM BẦY KIẾN TRÊN ARGoS", "**NGUYỄN SỸ HIỆP** – Trường ĐH Công nghệ Thông tin và Truyền thông (ICTU), ĐH Thái Nguyên", "",
        f"Tệp: `{os.path.basename(tep)}` · {len(d)} lần chạy · chỉ số chính: **t95** = thời điểm người điều khiển (bản đồ ở tổ/trạm) biết 95 % mặt bằng; "
        f"lần chưa đạt 95 % trong {TMAX:.0f} s được tính bằng {TMAX:.0f} s (bảo thủ). Sai số: khoảng tin cậy 95 %.", ""]
hinh = 0
for bd in sorted(d.ban_do.unique()):
    D = d[(d.ban_do == bd) & (d.hong_tram == 0) & (d.ti_le_hong == 0)]
    if D.empty: continue
    for k in sorted(D.suy_hao.unique()):
        E = D[D.suy_hao == k]; ns = sorted(E.so_kien.unique())
        fig, axs = plt.subplots(1, len(ns), figsize=(4.2 * len(ns), 3.4), squeeze=False)
        for ax, n in zip(axs[0], ns):
            F = E[E.so_kien == n]
            for cd in ["kien", "tram"]:
                G = F[F.che_do == cd].groupby("tam_song").t95_tinh.apply(lambda s: tb_ci(s)).apply(pd.Series)
                if G.empty: continue
                ax.errorbar(G.index, G[0], yerr=G[1], marker="o", capsize=3, color=MAU[cd], label=TEN[cd])
            ax.set_title(f"{bd} · {n} con · tường ×{k}"); ax.set_xlabel("Tầm sóng (m)"); ax.set_ylabel("t95 (s) – càng thấp càng tốt")
        axs[0][0].legend(fontsize=8); fig.tight_layout(); hinh += 1; p = f"h{hinh}_{bd}_tam_song_k{k}.png"; fig.savefig(os.path.join(ra, p), dpi=130); plt.close(fig)
        dong += [f"## Hình {hinh}. {bd} – thời gian người điều khiển biết 95 % mặt bằng theo tầm sóng (tường còn ×{k})", f"![]({p})", ""]
    # bảng tổng hợp
    T = D.groupby(["so_kien", "tam_song", "suy_hao", "che_do"]).agg(t95=("t95_tinh", "mean"), ti_le_xong=("xong", "mean"), ve_to=("so_ve_to", "mean"), n=("seed", "count")).round(1).reset_index()
    P = T.pivot_table(index=["so_kien", "tam_song", "suy_hao"], columns="che_do", values="t95").reset_index()
    if {"kien", "tram"} <= set(P.columns):
        P["nhanh_hon_%"] = (100 * (P.tram - P.kien) / P.tram).round(0)
        dong += [f"### Bảng – {bd}: t95 trung bình (s), không hỏng", "", "| Số con | Tầm sóng (m) | Tường | Bầy kiến | Có trạm | Kiến nhanh hơn |", "|---|---|---|---|---|---|"]
        dong += [f"| {r.so_kien} | {r.tam_song:g} | ×{r.suy_hao:g} | {r.kien:.0f} | {r.tram:.0f} | {r['nhanh_hon_%']:+.0f} % |" for _, r in P.iterrows()]
        dong.append("")
# hỏng xe + hỏng trạm
H = d[(d.ti_le_hong > 0) | (d.hong_tram == 1)]
if not H.empty:
    T = d.groupby(["ban_do", "che_do", "ti_le_hong", "hong_tram"]).agg(ti_le_xong=("xong", "mean"), t95=("t95_tinh", "mean"), ban_do_rieng=("tb_ban_do_rieng", "mean"), n=("seed", "count")).round(2).reset_index()
    dong += ["## Độ bền: xe hỏng giữa chừng và trạm hỏng", "", "| Sân | Kiến trúc | Tỉ lệ xe hỏng | Trạm hỏng | Tỉ lệ lần đạt 95 % | t95 TB (s) | Bản đồ riêng TB mỗi con (%) | Số lần chạy |", "|---|---|---|---|---|---|---|---|"]
    dong += [f"| {r.ban_do} | {TEN[r.che_do]} | {r.ti_le_hong:.0%} | {'có' if r.hong_tram else 'không'} | {r.ti_le_xong:.0%} | {r.t95:.0f} | {r.ban_do_rieng:.0f} | {r.n} |" for _, r in T.iterrows()]
    dong.append("")
dong += ["## Ghi chú trung thực", "- ARGoS mô phỏng robot tròn bánh vi sai (foot-bot), lập đường né thân xe thật bán kính 0,12 m; lidar 72 tia tầm 4 m và luật sóng (tầm × hệ số tường) giống bản web.",
         "- Dùng để so sánh **thuật toán bầy**; cơ khí, ma sát, trượt bánh kiểm bằng bản web (MuJoCo) và xe thật.",
         "- Thông số bầy lấy từ `xe4wd/bay_thong_so.json` – cùng tệp với xe thật và bản web."]
open(os.path.join(ra, "BAO_CAO.md"), "w", encoding="utf-8").write("\n".join(dong) + "\n")
print("→", ra)
