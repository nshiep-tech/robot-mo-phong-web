"""HIỂU LỆNH TIẾNG VIỆT (mục 18) – dùng chung cho trạm và xe. NGUYỄN SỸ HIỆP, ICTU.
Bỏ dấu rồi so khớp (gõ có dấu hay không đều được). Tên phòng/đồ vật lấy từ dia_diem.json (lưu bằng lệnh "lưu điểm bếp")."""
import json, re, unicodedata, os


def bo_dau(s):
    s = unicodedata.normalize("NFD", str(s).lower()).replace("đ", "d")
    return re.sub(r"\s+", " ", "".join(c for c in s if unicodedata.category(c) != "Mn")).strip()


class HieuLenh:
    def __init__(self, tep=None):
        self.tep = tep; self.diem = {}
        if tep and os.path.exists(tep): self.diem = json.load(open(tep, encoding="utf-8"))

    def luu_diem(self, ten, x, y):
        self.diem[ten] = [x, y]
        if self.tep: json.dump(self.diem, open(self.tep, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    def tim_ten(self, n):
        best = None
        for ten in self.diem:
            t = bo_dau(ten)
            if t and t in n and (best is None or len(t) > len(bo_dau(best))): best = ten
        return best

    def hieu(self, txt):
        """→ dict(ai=None|id xe, loai=..., ...) hoặc dict(loai='khong_hieu')."""
        n = bo_dau(txt); m = re.search(r"\br(\d)\b", n); ai = int(m.group(1)) if m else None
        if re.search(r"\bdung khan\b", n): return dict(ai=None, loai="dung_khan")
        if re.search(r"\bmo khoa\b|\btiep tuc\b", n): return dict(ai=ai, loai="tiep_tuc")
        if re.search(r"^(dung|stop)\b|\bdung lai\b|\bhuy\b", n): return dict(ai=ai, loai="dung")
        m2 = re.search(r"\bluu (diem|cho)?\s*(.+)$", n)
        if m2: k = len(m2.group(2).split()); return dict(ai=ai, loai="luu_diem", ten=" ".join(str(txt).split()[-k:]))   # giữ nguyên dấu tên anh gõ
        if re.search(r"\bve (tram|sac|nha)\b", n): return dict(ai=ai, loai="tram")
        if re.search(r"\bkham pha\b|\bve ban do\b", n): return dict(ai=ai, loai="kham_pha", moi=bool(re.search(r"\blai\b|\btu dau\b", n)))
        if re.search(r"\btuan tra\b|\bcanh (gac|nha)\b", n): return dict(ai=ai, loai="tuan_tra")
        if re.search(r"\bthoat ket\b", n): return dict(ai=ai, loai="thoat_ket")
        ten = self.tim_ten(n)
        if ten: return dict(ai=ai, loai="diem", ten=ten, x=self.diem[ten][0], y=self.diem[ten][1])
        if re.search(r"\bdi chuyen\b|\b(chay|di) di\b|^(r\d )?(chay|bat dau)$", n): return dict(ai=ai, loai="kham_pha", moi=False)   # nói chung chung "di chuyển" → khám phá
        return dict(ai=ai, loai="khong_hieu", txt=txt)
