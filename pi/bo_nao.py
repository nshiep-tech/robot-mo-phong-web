"""BỘ NÃO PPO (lớp 7) – đọc đúng file .json của lab mô phỏng (định dạng robot2wd-mlp-v1), chạy bằng numpy.
12 số đầu vào GIỐNG HỆT lúc huấn luyện (web/core.js → observe()). NGUYỄN SỸ HIỆP – ICTU"""
import json, math
import numpy as np


class BoNao:
    def __init__(self, duong_dan):
        j = json.load(open(duong_dan, encoding="utf-8"))
        assert j.get("obs_dim") == 12, "Bộ não cần đầu vào 12 số"
        self.ten = j.get("name", duong_dan)
        self.lop = [(np.array(l["W"], dtype=np.float32), np.array(l["b"], dtype=np.float32), l.get("act")) for l in j["layers"]]

    def hanh_dong(self, obs):
        h = np.asarray(obs, dtype=np.float32)
        for W, b, act in self.lop:
            h = W @ h + b
            h = np.tanh(h) if act == "tanh" else np.maximum(h, 0) if act == "relu" else np.clip(h, -1, 1)
        return float(h[0]), float(h[1])


def quan_sat(sieu_am, sieu_am_tam, kc_dich, goc_dich, toc_quay, v_trai, v_phai, v_banh_max, lenh_truoc, yolo=None):
    """yolo = (góc rad, khoảng cách m, 1) nếu camera thấy vật cản; chưa lắp YOLO thì để None (bộ não vẫn chạy, chỉ dựa vào siêu âm)."""
    oa, od, os_ = (yolo if yolo else (0.0, 0.0, 0.0))
    cl = lambda v, a, b: max(a, min(b, v))
    return [
        cl(sieu_am / sieu_am_tam, 0, 1),
        cl(oa / math.radians(31), -1, 1),
        cl(od / 3.0, 0, 1),
        os_,
        cl(kc_dich / 5.0, 0, 1),
        math.sin(goc_dich), math.cos(goc_dich),
        cl(toc_quay / 3.0, -1, 1),
        cl(v_trai / v_banh_max, -1, 1),
        cl(v_phai / v_banh_max, -1, 1),
        lenh_truoc[0], lenh_truoc[1],
    ]
