"""BÀI THỬ LỖI KẸT ĐÃ SỬA (02/01/2027) – NGUYỄN SỸ HIỆP, ICTU.
Chạy thu_xe.py với hạt giống ngẫu nhiên cố định, để lỗi hiếm (1–2 % số lần) lần nào cũng tái hiện được.
Hạt 60, 71: trước khi sửa, xe tì vào góc đồ đạc sát một điểm biên khám phá, kẹt tới hết 600 s.
Chạy:  python3 kiem_thu/thu_ket_nhieu.py            (mặc định 60 71 4 97)
       python3 kiem_thu/thu_ket_nhieu.py 0-119       (quét nhiều hạt, ~10 s/hạt)"""
import contextlib, io, os, random, runpy, subprocess, sys

GOC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def mot(hat):
    random.seed(hat)
    import numpy as np; np.random.seed(hat)
    b = io.StringIO()
    with contextlib.redirect_stdout(b): runpy.run_path(os.path.join(GOC, "kiem_thu", "thu_xe.py"), run_name="__main__")
    return b.getvalue().splitlines()[:3]


if len(sys.argv) > 1 and sys.argv[1] == "--mot":                # tiến trình con: 1 hạt (thu_xe.py dùng biến toàn cục → mỗi hạt một tiến trình)
    os.chdir(GOC); print("\n".join(mot(int(sys.argv[2])))); sys.exit()

ds = []
for a in (sys.argv[1:] or ["60", "71", "4", "97"]):
    if "-" in a: x, y = map(int, a.split("-")); ds += range(x, y + 1)
    else: ds.append(int(a))
dat = 0
for h in ds:
    r = subprocess.run([sys.executable, __file__, "--mot", str(h)], capture_output=True, text=True).stdout.splitlines()
    b2 = next((l for l in r if l.startswith("2)")), "không chạy được")
    ok = "xong CÓ" in b2 and all("ĐẠT" in l for l in r if l[:2] in ("1)", "3)"))
    dat += ok
    print(f"hạt {h:3d}: {'ĐẠT ' if ok else 'CHƯA'} · {b2[3:90]}" + ("" if ok else "  ← lỗi"))
print(f"KẾT QUẢ: {dat}/{len(ds)} đạt")
sys.exit(0 if dat == len(ds) else 1)
