#!/usr/bin/env python3
"""Tạo sân lớn 40×40 m (lưới phòng 8×8 m, cửa 1,2 m, đồ đạc ngẫu nhiên cố định) để thử bầy 10–100 con. – NGUYỄN SỸ HIỆP, ICTU"""
import json, os, random
random.seed(2026); L, P, T, C = 40.0, 8.0, 0.06, 1.2     # cạnh sân, cạnh phòng, nửa bề dày tường, bề rộng cửa
vat = []
def tuong(x0, y0, x1, y1):
    vat.append(dict(loai="tuong", x=round((x0 + x1) / 2, 3), y=round((y0 + y1) / 2, 3), hx=round(max(abs(x1 - x0) / 2, T), 3), hy=round(max(abs(y1 - y0) / 2, T), 3), ten=""))
h = L / 2; n = int(L / P)
for x0, y0, x1, y1 in [(-h, -h, h, -h), (-h, h, h, h), (-h, -h, -h, h), (h, -h, h, h)]: tuong(x0, y0, x1, y1)
for i in range(1, n):                                    # tường trong, mỗi đoạn phòng có 1 cửa
    c = -h + i * P
    for j in range(n):
        a, b = -h + j * P, -h + (j + 1) * P; m = random.uniform(a + 1.5, b - 1.5 - C)
        tuong(c, a, c, m); tuong(c, m + C, c, b)        # tường dọc
        tuong(a, c, m, c); tuong(m + C, c, b, c)        # tường ngang
for _ in range(60):                                      # đồ đạc
    x, y = random.uniform(-h + 1, h - 1), random.uniform(-h + 1, h - 1)
    if abs(x - (-h + 4)) < 2.5 and abs(y - (-h + 4)) < 2.5: continue
    vat.append(dict(loai="hop", x=round(x, 2), y=round(y, 2), hx=round(random.uniform(0.2, 0.6), 2), hy=round(random.uniform(0.2, 0.6), 2), ten=""))
to = dict(x=-h + 4, y=-h + 4)
out = dict(ten="san40", bien=dict(x0=-h, x1=h, y0=-h, y1=h), tram=to, xe=[dict(x=to["x"] + dx, y=to["y"] + dy, yaw=0) for dx, dy in [(0, 0), (0.5, 0), (0, 0.5), (0.5, 0.5)]], phong=[], vat=vat)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ban_do", "san40.json"), "w"), indent=1)
print("san40:", len(vat), "vật")
