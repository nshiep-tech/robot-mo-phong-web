#!/usr/bin/env python3
"""XE TỰ NHẬN TÊN: đọc số seri của Pi → tra bang_xe.json → mã xe, chỗ đỗ, số đo riêng. NGUYỄN SỸ HIỆP, ICTU.
Cả bầy dùng CHUNG một mã nguồn và một bảng; chuyển USB/thẻ nhớ sang xe khác thì tự nhận đúng xe đó.
Dùng seri thay cho MAC vì Pi có hai MAC (Wi-Fi và cổng mạng), dễ đọc nhầm.
Xem seri và xe này là xe số mấy:  python3 nhan_xe.py"""
import json, math, os

TEP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bang_xe.json")
CACH_TOI_THIEU = 0.25                  # m – hai chỗ đỗ gần hơn thì thân xe (18 cm) dễ chạm nhau


def doc_seri(tep="/proc/device-tree/serial-number", cpuinfo="/proc/cpuinfo"):
    """8 ký tự cuối số seri của Pi; None nếu không phải Pi (máy tính chạy thử)."""
    s = ""
    try: s = open(tep).read()
    except OSError:
        try: s = next((d.split(":")[1] for d in open(cpuinfo) if d.startswith("Serial")), "")
        except OSError: pass
    s = s.strip("\0 \t\n").lower()
    return s[-8:] if s.strip("0") else None


def doc_bang(tep=TEP, hop_le=None):
    """→ {mã xe: dòng}. Báo ValueError nếu bảng sai (trùng mã, trùng seri, chỗ đỗ sát nhau, tên số đo lạ)."""
    ds = json.load(open(tep, encoding="utf-8"))["xe"]; B, seri = {}, {}
    for x in ds:
        ma, s = x["ma"], x.get("seri", "").strip().lower()[-8:]
        if not (isinstance(ma, int) and 1 <= ma <= 250): raise ValueError(f"mã xe {ma!r} phải là số 1–250")
        if ma in B: raise ValueError(f"mã xe {ma} ghi hai lần")
        if s and s in seri: raise ValueError(f"seri {s} ghi cho cả xe {seri[s]} và xe {ma}")
        for y in B.values():
            if math.hypot(x["x"] - y["x"], x["y"] - y["y"]) < CACH_TOI_THIEU: raise ValueError(f"chỗ đỗ xe {y['ma']} và xe {ma} cách nhau dưới {CACH_TOI_THIEU} m")
        for k in x.get("rieng", {}):
            if hop_le is not None and (k not in hop_le or k in ("MA_XE", "VI_TRI_DAU")): raise ValueError(f"xe {ma}: không có số đo riêng tên {k!r}")
        if s: seri[s] = ma
        B[ma] = dict(x, seri=s)
    return B


def ap_dung(C, ma, bang):
    """Ghi mã, chỗ đỗ, số đo riêng của xe `ma` vào cấu hình C (dict)."""
    x = bang[ma]; C["MA_XE"] = ma; C["VI_TRI_DAU"] = (float(x["x"]), float(x["y"]), math.radians(x["huong"]))
    for k, v in x.get("rieng", {}).items(): C[k] = tuple(v) if isinstance(v, list) else v


def nhan(C, seri=None, tep=TEP):
    """Gọi ở cuối cau_hinh.py. Trả (đã nhận ra?, câu báo). Không nhận ra thì C giữ nguyên MA_XE/VI_TRI_DAU điền tay."""
    seri = seri or doc_seri()
    try: B = doc_bang(tep, C)
    except (OSError, ValueError, KeyError, TypeError) as e: return False, f"bang_xe.json sai: {e}"
    if seri is None: return False, "Không đọc được seri Pi (máy tính chạy thử?)"
    ma = next((m for m, x in B.items() if x["seri"] == seri), None)
    if ma is None: return False, f"Pi seri {seri} chưa có trong bang_xe.json – điền vào dòng của xe này"
    ap_dung(C, ma, B); return True, f"Pi seri {seri} → xe R{ma}, đỗ tại x={C['VI_TRI_DAU'][0]:g} y={C['VI_TRI_DAU'][1]:g} m"


if __name__ == "__main__":
    import cau_hinh as C
    print(f"Số seri Pi này: {doc_seri() or 'không đọc được'}\n{'✓' if C.DA_NHAN_XE else '✖'} {C.BAO_NHAN_XE}")
