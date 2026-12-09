"""Chạy: python3 kiem_thu/thu_giao_thuc.py (cần g++). Kiểm tra C và Python hiểu khung của nhau."""
import subprocess, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "pi")); import giao_thuc as g
d = os.path.dirname(os.path.abspath(__file__)); exe = "/tmp/tgt"
subprocess.run(["g++", "-std=c++17", "-o", exe, os.path.join(d, "thu_giao_thuc.cpp")], check=True)
khung_py = g.dong(2, g.LENH_BANH, 9, g.lenh_banh(0.42, -1.25, True)).hex()
out = subprocess.run([exe], input=khung_py, capture_output=True, text=True).stdout.split("\n")
t = g.Tach(); kq = t.day(bytes.fromhex(out[0])); loai, xe, stt, du = kq[0]; s = g.doc_trang_thai(du)
ok1 = loai == g.TRANG_THAI and xe == 3 and stt == 77 and s["xung"] == [-1000, -2000, -3000, -4000] and s["pin_mv"] == 11800 and s["loi"] == 18 and abs(s["yaw"] - 90) < 1e-6
print("Python đọc khung C:", "ĐẠT" if ok1 else "SAI", s)
print(out[1]); ok2 = "v=0.420 w=-1.250 co=1" in out[1]
print("C đọc khung Python:", "ĐẠT" if ok2 else "SAI"); sys.exit(0 if ok1 and ok2 else 1)
