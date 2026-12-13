#!/usr/bin/env python3
"""Chạy thí nghiệm bầy kiến trên ARGoS – NGUYỄN SỸ HIỆP, ICTU.
Ví dụ:
  python3 argos/chay.py thu                       # 1 lần thử nhanh: nhà 5 phòng, 4 kiến
  python3 argos/chay.py lo --cau-hinh nho          # lô nhỏ (chạy được trên máy thường)
  python3 argos/chay.py lo --cau-hinh day_du --song-song 4   # lô đầy đủ cho bài báo (nên chạy trên Kaggle)
Kết quả: argos/ket_qua/<lô>.csv (mỗi dòng 1 lần chạy) + chuỗi thời gian từng lần.
Thông số dùng CHUNG với web và xe thật: xe4wd/bay_thong_so.json."""
import argparse, itertools, json, os, subprocess, sys, time, tempfile
from concurrent.futures import ThreadPoolExecutor
import threading
KHOA_GHI = threading.Lock()

GOC = os.path.dirname(os.path.abspath(__file__))
TS = json.load(open(os.path.join(GOC, "..", "xe4wd", "bay_thong_so.json"), encoding="utf-8"))


def ban_do_txt(ten):
    """JSON (xuất từ web bằng xuat_ban_do.mjs hoặc tạo bằng tao_san.py) → tệp chữ cho C++"""
    J = json.load(open(os.path.join(GOC, "ban_do", ten + ".json"), encoding="utf-8"))
    B = J["bien"]; dong = [f"bien {B['x0']} {B['x1']} {B['y0']} {B['y1']}", f"tram {J['tram']['x']} {J['tram']['y']}"]
    dong += [f"xe {c['x']} {c['y']} {c['yaw']}" for c in J["xe"]]
    for v in J["vat"]:
        dong.append(f"tru {v['x']} {v['y']} {v['r']}" if v["loai"] == "tru" else f"{v['loai']} {v['x']} {v['y']} {v['hx']} {v['hy']}")
    p = os.path.join(GOC, "build", f"bd_{ten}.txt"); open(p, "w").write("\n".join(dong) + "\n"); return p, B


def xml(cfg, ban_do_tep, B, tep_kq, tep_chuoi):
    w, h = B["x1"] - B["x0"] + 2, B["y1"] - B["y0"] + 2; cx, cy = (B["x0"] + B["x1"]) / 2, (B["y0"] + B["y1"]) / 2
    return f"""<?xml version="1.0" ?>
<argos-configuration>
  <framework><system threads="0"/><experiment length="0" ticks_per_second="10" random_seed="{cfg['seed']}"/></framework>
  <controllers>
    <kien_controller id="kien" library="{GOC}/build/libkien.so">
      <actuators><differential_steering implementation="default"/></actuators>
      <sensors><positioning implementation="default"/><footbot_proximity implementation="default" show_rays="false"/></sensors>
      <params/>
    </kien_controller>
  </controllers>
  <loop_functions library="{GOC}/build/libkien.so" label="the_gioi" ban_do="{ban_do_tep}" che_do="{cfg['che_do']}" so_kien="{cfg['so_kien']}"
     tam_song="{cfg['tam_song']}" suy_hao_tuong="{cfg['suy_hao']}" ti_le_hong="{cfg['ti_le_hong']}" t_hong="{cfg.get('t_hong', 60)}" hong_tram="{'true' if cfg.get('hong_tram') else 'false'}"
     t_max="{cfg.get('t_max', 900)}" lac_to_s="{TS['lac_to_s']}" tin_moi="{TS['tin_moi_o']}" tin_moi_ti_le="{TS['tin_moi_ti_le']}" nghi_sau_ve_s="{TS['nghi_sau_ve_s']}" van_toc="{TS['van_toc']}" muc_tieu="{cfg.get('muc_tieu', 95)}"
     chu_ky_tron="{TS['chu_ky_tron_s']}" seed="{cfg['seed']}" ket_qua="{tep_kq}" chuoi="{tep_chuoi}" nhan="{cfg['ban_do']}"/>
  <arena size="{w},{h},1" center="{cx},{cy},0.5"/>
  <physics_engines><dynamics2d id="dyn2d"/></physics_engines>
  <media/>
</argos-configuration>"""


def chay_mot(cfg, tep_kq, thu_muc_chuoi):
    """mỗi lần chạy ghi ra tệp riêng (tránh nhiều luồng ghi chen nhau), trả về dòng kết quả"""
    bd, B = cfg.get("_bd") or ban_do_txt(cfg["ban_do"])
    ten = f"{cfg['ban_do']}_{cfg['che_do']}_n{cfg['so_kien']}_r{cfg['tam_song']}_k{cfg['suy_hao']}_h{cfg['ti_le_hong']}_t{int(bool(cfg.get('hong_tram')))}_s{cfg['seed']}"
    tc = os.path.join(thu_muc_chuoi, ten + ".csv") if thu_muc_chuoi else ""
    tk = tempfile.mktemp(suffix=".csv")
    with tempfile.NamedTemporaryFile("w", suffix=".argos", delete=False) as f: f.write(xml(cfg, bd, B, tk, tc)); p = f.name
    t0 = time.time(); r = subprocess.run(["argos3", "-c", p], capture_output=True, text=True); os.unlink(p)
    if r.returncode != 0: print("LỖI", ten, r.stderr[-800:], file=sys.stderr)
    dong = open(tk).read().strip().splitlines() if os.path.exists(tk) else []
    if os.path.exists(tk): os.unlink(tk)
    if dong:
      with KHOA_GHI:
        moi = not os.path.exists(tep_kq)
        with open(tep_kq, "a") as o: o.write(("\n".join(dong) if moi else dong[-1]) + "\n")
    return ten, time.time() - t0, r.returncode


def _luoi(**k):
    return [dict(zip(k, v)) for v in itertools.product(*k.values())]


def danh_sach(ten):
    """Lô thí nghiệm. Kịch bản 'trạm hỏng' chỉ chạy cho kiến trúc có trạm (bầy kiến không có trạm để hỏng)."""
    if ten == "nho":
        ds = _luoi(ban_do=["nha5"], che_do=["kien", "tram"], so_kien=[4], tam_song=[8, 25], suy_hao=[0.35, 0.6], ti_le_hong=[0, 0.25], hong_tram=[False, True], t_hong=[20], seed=range(1, 4))
    elif ten == "thu_lon":
        ds = _luoi(ban_do=["san40"], che_do=["kien", "tram"], so_kien=[10, 25, 50, 100], tam_song=[8, 15, 30], suy_hao=[0.6], ti_le_hong=[0, 0.3], hong_tram=[False, True], t_hong=[40], seed=range(1, 3))
    elif ten == "day_du":
        ds = _luoi(ban_do=["nha5"], che_do=["kien", "tram"], so_kien=[4, 10], tam_song=[5, 10, 25], suy_hao=[0.35, 0.6], ti_le_hong=[0, 0.25], hong_tram=[False, True], t_hong=[20], seed=range(1, 31)) \
           + _luoi(ban_do=["san40"], che_do=["kien", "tram"], so_kien=[10, 25, 50, 100], tam_song=[8, 15, 30], suy_hao=[0.6], ti_le_hong=[0, 0.3], hong_tram=[False, True], t_hong=[40], seed=range(1, 21))
    else:
        raise SystemExit("lô không có: " + ten)
    return [d for d in ds if not (d["hong_tram"] and d["che_do"] == "kien")]


CAU_HINH = {"nho": None, "thu_lon": None, "day_du": None}


def main():
    a = argparse.ArgumentParser(); a.add_argument("viec", choices=["thu", "lo"]); a.add_argument("--cau-hinh", default="nho", choices=list(CAU_HINH))
    a.add_argument("--song-song", type=int, default=max(1, os.cpu_count() or 1)); a.add_argument("--ten", default=None)
    o = a.parse_args(); kq = os.path.join(GOC, "ket_qua"); os.makedirs(kq, exist_ok=True)
    if o.viec == "thu":
        tep = os.path.join(kq, "thu.csv"); cfg = dict(ban_do="nha5", che_do="kien", so_kien=4, tam_song=9, suy_hao=0.35, ti_le_hong=0, seed=1)
        print(chay_mot(cfg, tep, kq)); print(open(tep).read().strip().splitlines()[-1]); return
    ten = o.ten or o.cau_hinh; tep = os.path.join(kq, ten + ".csv"); tm = os.path.join(kq, ten + "_chuoi"); os.makedirs(tm, exist_ok=True)
    if os.path.exists(tep): os.remove(tep)
    ds = danh_sach(o.cau_hinh)
    bd = {b: ban_do_txt(b) for b in {d["ban_do"] for d in ds}}
    for d in ds: d["_bd"] = bd[d["ban_do"]]
    print(f"{len(ds)} lần chạy, {o.song_song} luồng…"); t0 = time.time(); xong = 0
    with ThreadPoolExecutor(o.song_song) as ex:
        for ten1, dt, rc in ex.map(lambda d: chay_mot(d, tep, tm), ds):
            xong += 1
            if xong % 10 == 0 or rc: print(f"  {xong}/{len(ds)}  {ten1}  {dt:.1f}s  {'OK' if rc == 0 else 'LỖI'}", flush=True)
    print(f"Xong sau {time.time() - t0:.0f} s → {tep}")


if __name__ == "__main__":
    main()
