"""ĐỒNG BỘ MÃ PYTHON XE 4 BÁNH SANG WEB – NGUYỄN SỸ HIỆP, ICTU.
Nguồn DUY NHẤT: xe4wd/pi/. Web chỉ có BẢN SAO trong web/py/ (tạo tự động, KHÔNG sửa tay).
  python3 xe4wd/tools/dong_bo_web.py          # sao chép + ghi MANIFEST (sha256)
  python3 xe4wd/tools/dong_bo_web.py --kiem   # thoát mã lỗi 1 nếu bản sao lệch nguồn
Chỉ đưa lên web các mô-đun THUẦN (không socket/serial/luồng phần cứng)."""
import hashlib, os, shutil, sys
GOC = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
NGUON = os.path.join(GOC, "xe4wd", "pi"); DICH = os.path.join(GOC, "web", "py")
THUAN = ["bo_lai.py", "ban_do.py", "dinh_vi.py", "thoat_ket.py", "lenh.py", "cau_hinh.py", "giao_thuc.py"]
def bam(p): return hashlib.sha256(open(p, "rb").read()).hexdigest()
if "--kiem" in sys.argv:
    loi = [f for f in THUAN if not os.path.exists(os.path.join(DICH, f)) or bam(os.path.join(NGUON, f)) != bam(os.path.join(DICH, f))]
    print("LỆCH NGUỒN:", loi or "không"); sys.exit(1 if loi else 0)
os.makedirs(DICH, exist_ok=True); dong = []
for f in THUAN:
    shutil.copyfile(os.path.join(NGUON, f), os.path.join(DICH, f)); dong.append(f"{bam(os.path.join(DICH, f))}  {f}")
open(os.path.join(DICH, "MANIFEST"), "w").write("\n".join(dong) + "\n"); print("Đã đồng bộ", len(THUAN), "mô-đun")
