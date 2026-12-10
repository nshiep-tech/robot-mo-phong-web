/* BẢN ĐỒ BỔ SUNG CHO BẢN HỢP NHẤT – chỉ nạp trong honhat.html (bản cũ không đổi)
   TS. NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
   • canho      : căn hộ chung cư 2 phòng ngủ (10 × 8 m), khách + bếp liền, hành lang, WC
   • labictu    : hành lang + 5 phòng lab (14,4 × 8 m) – kiểu dãy phòng thí nghiệm ở trường
   • ngaunhien  : 6 phòng sinh ngẫu nhiên (12 × 8 m): cửa và đồ đạc đổi mỗi lần “Dựng lại” – thử độ bền
   Mỗi đồ có trường yolo = tên lớp COCO (nếu COCO có lớp đó) – dùng cho camera YOLO. */
(function (root) {
  "use strict";
  const H = root.RobotHouse; if (!H) return;
  const T = 0.05;
  const F = (id, room, model, label, x, y, w, d, h, face, extra = {}) =>
    Object.assign({ id, room, model, label, kind: "box", x, y, hx: w / 2, hy: d / 2, h, face }, extra);
  const cay = (id, room, x, y, r, h, ap) => ({ id, room, model: "plant", label: "Chậu cây", kind: "cyl", x, y, r, h, yolo: "potted plant", approach: ap });
  const seg = (doc, c, a0, a1, gaps) => {           // doc = true: tường đứng x = c; false: tường ngang y = c
    const out = []; let a = a0;
    for (const [g0, g1] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (g0 > a) out.push(doc ? { x: c, y: (a + g0) / 2, hx: T, hy: (g0 - a) / 2 } : { x: (a + g0) / 2, y: c, hx: (g0 - a) / 2, hy: T }); a = g1; }
    if (a1 > a) out.push(doc ? { x: c, y: (a + a1) / 2, hx: T, hy: (a1 - a) / 2 } : { x: (a + a1) / 2, y: c, hx: (a1 - a) / 2, hy: T });
    return out;
  };
  const cuaD = (id, mk, name, x, y, A, B) => ({ id, marker: mk, name, x, y, width: 1.0, axis: "x", side: { [A]: { x: x - 0.62, y }, [B]: { x: x + 0.62, y } } });
  const cuaN = (id, mk, name, x, y, A, B) => ({ id, marker: mk, name, x, y, width: 1.0, axis: "y", side: { [A]: { x, y: y + 0.62 }, [B]: { x, y: y - 0.62 } } });

  /* ---------- CĂN HỘ 2 PHÒNG NGỦ ---------- */
  const CANHO = {
    name: "Căn hộ chung cư 2 phòng ngủ (10 × 8 m)", START: { x: -2.0, y: -0.5, yaw: 0 }, BOUNDS: { x0: -5, x1: 5, y0: -4, y1: 4 },
    ROOMS: {
      khach: { name: "Phòng khách", rect: [-5, 1, -4, 1], floor: "wood", center: { x: -2.0, y: -0.6 } },
      bep:   { name: "Bếp",         rect: [-5, 1, 1, 4], floor: "tile", center: { x: -1.0, y: 1.4 } },
      hanh:  { name: "Hành lang",   rect: [1, 3, -1, 1], floor: "wood", center: { x: 2.0, y: 0 } },
      ngu:   { name: "Phòng ngủ",   rect: [1, 5, 1, 4], floor: "carpet", center: { x: 2.4, y: 2.3 } },
      wc:    { name: "Nhà vệ sinh", rect: [3, 5, -1, 1], floor: "tile", center: { x: 3.7, y: 0 } },
      ngu2:  { name: "Phòng ngủ 2", rect: [1, 5, -4, -1], floor: "carpet", center: { x: 2.4, y: -2.3 } },
    },
    WALLS: seg(true, 1, -4, 4, [[-0.5, 0.5]]).concat(seg(false, 1, 1, 5, [[1.6, 2.6]]), seg(false, -1, 1, 5, [[1.6, 2.6]]), seg(true, 3, -1, 1, [[-0.5, 0.5]])),
    DOORS: [cuaD("cua_hanh", 1, "cửa hành lang", 1, 0, "khach", "hanh"), cuaN("cua_ngu", 2, "cửa phòng ngủ", 2.1, 1, "ngu", "hanh"),
      cuaN("cua_ngu2", 3, "cửa phòng ngủ 2", 2.1, -1, "hanh", "ngu2"), cuaD("cua_wc", 4, "cửa nhà vệ sinh", 3, 0, "hanh", "wc")],
    ROOM_MARKERS: [{ marker: 11, room: "khach", x: -5, y: -1.5, n: [1, 0] }, { marker: 21, room: "bep", x: -1, y: 4, n: [0, -1] }, { marker: 31, room: "ngu", x: 5, y: 2.5, n: [-1, 0] },
      { marker: 41, room: "wc", x: 5, y: 0, n: [-1, 0] }, { marker: 51, room: "ngu2", x: 5, y: -2.5, n: [-1, 0] }],
    FURNITURE: [
      F("sofa", "khach", "sofa", "Sofa", -4.55, -2.0, 0.85, 2.0, 0.8, "px", { yolo: "couch", approach: { x: -3.6, y: -0.7 } }),
      F("ban_tra", "khach", "coffee", "Bàn trà", -3.3, -2.0, 0.6, 1.0, 0.42, "px", { yolo: "dining table", approach: { x: -2.6, y: -2.0 } }),
      F("tivi", "khach", "tv", "Tivi", 0.75, -2.6, 0.4, 1.4, 0.55, "nx", { yolo: "tv", approach: { x: -0.2, y: -2.6 } }),
      F("ghe_banh", "khach", "armchair", "Ghế bành", -3.3, -3.45, 0.8, 0.8, 0.8, "py", { yolo: "chair", approach: { x: -2.4, y: -3.4 } }),
      cay("cay_khach", "khach", -4.65, 0.5, 0.2, 1.0, { x: -3.9, y: 0.3 }),
      F("tu_lanh", "bep", "fridge", "Tủ lạnh", 0.5, 3.6, 0.7, 0.7, 1.8, "ny", { yolo: "refrigerator", approach: { x: 0.5, y: 2.85 } }),
      F("bon_rua", "bep", "sink", "Bồn rửa", -1.2, 3.7, 0.9, 0.6, 0.9, "ny", { yolo: "sink", approach: { x: -1.2, y: 2.95 } }),
      F("bep_nau", "bep", "stove", "Bếp nấu", -2.4, 3.7, 1.0, 0.6, 0.9, "ny", { yolo: "oven", approach: { x: -2.4, y: 2.95 } }),
      F("ban_an", "bep", "dining", "Bàn ăn", -3.6, 2.0, 1.2, 0.8, 0.75, "py", { yolo: "dining table", approach: { x: -2.6, y: 1.2 } }),
      F("ghe_an1", "bep", "chair", "Ghế ăn", -4.0, 1.42, 0.42, 0.42, 0.9, "py", { yolo: "chair" }),
      F("ghe_an2", "bep", "chair", "Ghế ăn", -3.2, 1.42, 0.42, 0.42, 0.9, "py", { yolo: "chair" }),
      F("ghe_an3", "bep", "chair", "Ghế ăn", -4.0, 2.58, 0.42, 0.42, 0.9, "ny", { yolo: "chair" }),
      F("giuong", "ngu", "bed", "Giường", 4.0, 2.6, 1.9, 1.6, 0.55, "nx", { yolo: "bed", approach: { x: 2.6, y: 2.0 } }),
      F("tu_quan_ao", "ngu", "wardrobe", "Tủ quần áo", 1.7, 3.7, 1.2, 0.55, 2.0, "ny", { approach: { x: 1.7, y: 2.9 } }),
      cay("cay_ngu", "ngu2", 1.3, -2.3, 0.17, 0.9, { x: 2.1, y: -2.4 }),
      F("lavabo", "wc", "sink", "Lavabo", 4.68, 0.4, 0.6, 0.9, 0.9, "nx", { yolo: "sink", approach: { x: 3.9, y: 0.1 } }),
      F("giuong2", "ngu2", "bed", "Giường 2", 4.0, -2.6, 1.9, 1.6, 0.55, "nx", { yolo: "bed", approach: { x: 2.6, y: -2.0 } }),
      F("ban_hoc", "ngu2", "desk", "Bàn học", 1.7, -3.7, 1.0, 0.5, 0.75, "py", { approach: { x: 1.7, y: -3.0 } }),
    ],
    DECOR: [{ model: "rug", x: -3.3, y: -2.0, w: 1.8, d: 2.2, color: "#c9d3e3" }],
    MOVABLE: ["tivi", "ghe_banh", "cay_khach", "ban_tra", "tu_lanh", "ban_hoc", "cay_ngu"],
    MOVERS: {
      nguoi_khach: { kind: "mover", model: "person", label: "Người", r: 0.2, speed: 0.3, path: [[-1.0, -3.2], [-1.0, 0.4], [-2.2, 0.4]], look: { shirt: 0xD62839, pants: 0x13315C, hair: 0x2B1D14 } },
      meo: { kind: "mover", model: "cat", label: "Mèo", r: 0.13, speed: 0.4, path: [[1.8, -1.8], [2.6, -3.2]] },
    },
    STARTS: [{ x: -2.0, y: 0.25, yaw: 0 }, { x: -1.2, y: -0.5, yaw: 0 }, { x: -1.2, y: 0.25, yaw: 0 }],
  };

  /* ---------- DÃY PHÒNG LAB ---------- */
  const LAB = {
    name: "Dãy phòng lab ICTU (14,4 × 8 m)", START: { x: -1.5, y: 0, yaw: 0 }, BOUNDS: { x0: -7.2, x1: 7.2, y0: -4, y1: 4 },
    ROOMS: {
      hanh: { name: "Hành lang", rect: [-7.2, 7.2, -0.8, 0.8], floor: "tile", center: { x: 0, y: 0 } },
      dientu: { name: "Lab điện tử", rect: [-7.2, -2.4, 0.8, 4], floor: "tile", center: { x: -4.8, y: 1.4 } },
      robot: { name: "Lab robot", rect: [-2.4, 2.4, 0.8, 4], floor: "grid", center: { x: 0, y: 1.6 } },
      hop: { name: "Phòng họp", rect: [2.4, 7.2, 0.8, 4], floor: "wood", center: { x: 6.2, y: 1.9 } },
      kho: { name: "Kho thiết bị", rect: [-7.2, 0, -4, -0.8], floor: "grid", center: { x: -3.6, y: -1.6 } },
      ai: { name: "Lab nhúng AI", rect: [0, 7.2, -4, -0.8], floor: "tile", center: { x: 3.6, y: -1.6 } },
    },
    WALLS: seg(false, 0.8, -7.2, 7.2, [[-5.3, -4.3], [-0.5, 0.5], [6.0, 7.0]]).concat(seg(false, -0.8, -7.2, 7.2, [[-4.1, -3.1], [3.1, 4.1]]),
      seg(true, -2.4, 0.8, 4, []), seg(true, 2.4, 0.8, 4, []), seg(true, 0, -4, -0.8, [])),
    DOORS: [cuaN("cua_dt", 1, "cửa lab điện tử", -4.8, 0.8, "dientu", "hanh"), cuaN("cua_rb", 2, "cửa lab robot", 0, 0.8, "robot", "hanh"), cuaN("cua_hop", 3, "cửa phòng họp", 6.5, 0.8, "hop", "hanh"),
      cuaN("cua_kho", 4, "cửa kho", -3.6, -0.8, "hanh", "kho"), cuaN("cua_ai", 5, "cửa lab AI", 3.6, -0.8, "hanh", "ai")],
    ROOM_MARKERS: [{ marker: 11, room: "hanh", x: -7.2, y: 0, n: [1, 0] }, { marker: 21, room: "dientu", x: -7.2, y: 2.4, n: [1, 0] }, { marker: 31, room: "robot", x: 0, y: 4, n: [0, -1] },
      { marker: 41, room: "hop", x: 7.2, y: 2.4, n: [-1, 0] }, { marker: 51, room: "kho", x: -7.2, y: -2.4, n: [1, 0] }, { marker: 61, room: "ai", x: 7.2, y: -2.4, n: [-1, 0] }],
    FURNITURE: [
      F("ban_tn1", "dientu", "desk", "Bàn thí nghiệm 1", -6.2, 3.65, 1.6, 0.6, 0.75, "ny", { yolo: "dining table", approach: { x: -6.2, y: 2.6 } }),
      F("ban_tn2", "dientu", "desk", "Bàn thí nghiệm 2", -3.6, 3.65, 1.6, 0.6, 0.75, "ny", { yolo: "dining table", approach: { x: -3.6, y: 2.6 } }),
      F("ghe_tn1", "dientu", "chair", "Ghế lab", -6.2, 3.05, 0.42, 0.42, 0.9, "py", { yolo: "chair" }),
      F("ghe_tn2", "dientu", "chair", "Ghế lab", -3.6, 3.05, 0.42, 0.42, 0.9, "py", { yolo: "chair" }),
      F("tu_linh_kien", "dientu", "shelf", "Tủ linh kiện", -6.95, 1.7, 0.45, 1.4, 1.8, "px", { approach: { x: -6.1, y: 1.7 } }),
      F("ban_rb", "robot", "desk", "Bàn lắp robot", 0, 3.65, 2.0, 0.6, 0.75, "ny", { yolo: "dining table", approach: { x: 0, y: 2.7 } }),
      F("ke_rb", "robot", "shelf", "Kệ robot", 2.1, 2.4, 0.4, 1.6, 1.6, "nx", { approach: { x: 1.3, y: 2.4 } }),
      F("ban_hop", "hop", "dining", "Bàn họp", 4.4, 2.6, 1.6, 1.0, 0.75, "py", { yolo: "dining table", approach: { x: 5.9, y: 2.6 } }),
      F("ghe_hop1", "hop", "chair", "Ghế họp 1", 4.0, 1.82, 0.42, 0.42, 0.9, "py", { yolo: "chair", approach: { x: 4.0, y: 1.25 } }),
      F("ghe_hop2", "hop", "chair", "Ghế họp 2", 4.8, 1.82, 0.42, 0.42, 0.9, "py", { yolo: "chair", approach: { x: 4.8, y: 1.25 } }),
      F("tivi", "hop", "tv", "Màn hình họp", 6.95, 2.6, 0.3, 1.4, 0.55, "nx", { yolo: "tv", approach: { x: 6.1, y: 2.6 } }),
      F("ke_kho1", "kho", "shelf", "Kệ kho 1", -6.95, -2.4, 0.45, 2.4, 1.8, "px", { approach: { x: -6.1, y: -2.4 } }),
      F("ke_kho2", "kho", "shelf", "Kệ kho 2", -0.3, -2.6, 0.4, 2.0, 1.8, "nx", { approach: { x: -1.1, y: -2.6 } }),
      F("thung", "kho", "generic", "Thùng thiết bị", -3.6, -3.4, 1.0, 0.8, 0.5, "py", { approach: { x: -3.6, y: -2.5 } }),
      F("ban_ai1", "ai", "desk", "Bàn máy tính 1", 1.5, -3.65, 1.6, 0.6, 0.75, "py", { yolo: "dining table", approach: { x: 1.5, y: -2.7 } }),
      F("ban_ai2", "ai", "desk", "Bàn máy tính 2", 5.4, -3.65, 1.6, 0.6, 0.75, "py", { yolo: "dining table", approach: { x: 5.4, y: -2.7 } }),
      F("ghe_ai1", "ai", "chair", "Ghế AI", 1.5, -3.05, 0.42, 0.42, 0.9, "ny", { yolo: "chair" }),
      F("tu_lanh", "ai", "fridge", "Tủ lạnh mẫu", 6.8, -1.3, 0.7, 0.7, 1.8, "nx", { yolo: "refrigerator", approach: { x: 6.0, y: -1.5 } }),
      cay("cay_hanh", "hanh", -6.9, 0, 0.18, 1.0, { x: -6.2, y: 0 }),
    ],
    DECOR: [{ model: "rug", x: 0, y: 1.9, w: 2.4, d: 1.6, color: "#f1e3a8" }],
    MOVABLE: ["thung", "ghe_tn1", "ghe_ai1", "cay_hanh", "tu_lanh"],
    MOVERS: { nguoi_khach: { kind: "mover", model: "person", label: "Sinh viên", r: 0.2, speed: 0.35, path: [[-6.2, 0.3], [6.2, 0.3]], look: { shirt: 0x1F4E8C, pants: 0x13315C, hair: 0x2B1D14 } } },
    STARTS: [{ x: -2.3, y: 0, yaw: 0 }, { x: -3.1, y: 0, yaw: 0 }, { x: -0.7, y: 0, yaw: 0 }],
  };

  /* ---------- 6 PHÒNG NGẪU NHIÊN ---------- */
  const BO = [   // [model, nhãn, w, d, h, lớp COCO]
    ["sofa", "Sofa", 2.0, 0.85, 0.8, "couch"], ["bed", "Giường", 1.9, 1.6, 0.55, "bed"], ["fridge", "Tủ lạnh", 0.7, 0.7, 1.8, "refrigerator"],
    ["tv", "Tivi", 1.4, 0.4, 0.55, "tv"], ["desk", "Bàn", 1.2, 0.6, 0.75, "dining table"], ["shelf", "Kệ", 1.2, 0.4, 1.8, null],
    ["wardrobe", "Tủ quần áo", 1.2, 0.55, 2.0, null], ["sink", "Bồn rửa", 0.9, 0.6, 0.9, "sink"], ["armchair", "Ghế bành", 0.8, 0.8, 0.8, "chair"],
    ["generic", "Thùng", 0.8, 0.8, 0.5, null]];
  function taoNgauNhien(seed) {
    let s = (seed >>> 0) || 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const ROOMS = {}, WALLS = [], DOORS = [], FURN = [], cot = [-6, -2, 2, 6], hang = [-4, 0, 4];
    let id = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const k = "p" + (j * 3 + i + 1); ROOMS[k] = { name: "Phòng " + (j * 3 + i + 1), rect: [cot[i], cot[i + 1], hang[j], hang[j + 1]], floor: ["wood", "tile", "carpet"][(i + j) % 3], center: { x: cot[i] + 2, y: hang[j] + 2 } }; }
    const gap = (a, b) => { const c = a + 0.7 + r() * (b - a - 2.4); return [c, c + 1.0]; };
    for (const x of [-2, 2]) for (let j = 0; j < 2; j++) { const g = gap(hang[j], hang[j + 1]); WALLS.push(...seg(true, x, hang[j], hang[j + 1], [g]));
      const a = "p" + (j * 3 + (x < 0 ? 1 : 2)), b = "p" + (j * 3 + (x < 0 ? 2 : 3)); DOORS.push(cuaD("cua" + DOORS.length, DOORS.length + 1, "cửa " + ROOMS[a].name + "–" + ROOMS[b].name, x, (g[0] + g[1]) / 2, a, b)); }
    const coCua = [r() < 0.6, r() < 0.6, r() < 0.6]; if (!coCua.some(Boolean)) coCua[Math.floor(r() * 3)] = true;
    for (let i = 0; i < 3; i++) { const g = coCua[i] ? [gap(cot[i], cot[i + 1])] : []; WALLS.push(...seg(false, 0, cot[i], cot[i + 1], g));
      if (g.length) DOORS.push(cuaN("cua" + DOORS.length, DOORS.length + 1, "cửa Phòng " + (i + 4) + "–Phòng " + (i + 1), (g[0][0] + g[0][1]) / 2, 0, "p" + (i + 4), "p" + (i + 1))); }
    const tranh = DOORS.map(d => ({ x: d.x, y: d.y }));
    const dungDuoc = (o) => FURN.every(p => Math.max(Math.abs(o.x - p.x) - o.hx - p.hx, Math.abs(o.y - p.y) - o.hy - p.hy) > 0.5) && tranh.every(p => Math.max(Math.abs(o.x - p.x) - o.hx, Math.abs(o.y - p.y) - o.hy) > 0.8);
    for (const [k, R] of Object.entries(ROOMS)) {
      const [a, b, c, d] = R.rect, n = 2 + Math.floor(r() * 2);
      for (let t = 0, dat = 0; t < 60 && dat < n; t++) {
        const m = BO[Math.floor(r() * BO.length)], ben = Math.floor(r() * 4), doc = ben >= 2;   // 0 tường dưới, 1 tường trên, 2 trái, 3 phải
        const w = doc ? m[3] : m[2], dd = doc ? m[2] : m[3], hx = w / 2, hy = dd / 2;
        const x = doc ? (ben === 2 ? a + T + hx + 0.02 : b - T - hx - 0.02) : a + hx + 0.3 + r() * (b - a - w - 0.6);
        const y = doc ? c + hy + 0.3 + r() * (d - c - dd - 0.6) : (ben === 0 ? c + T + hy + 0.02 : d - T - hy - 0.02);
        const face = ["py", "ny", "px", "nx"][ben], o = { x, y, hx, hy };
        if (Math.hypot(x - R.center.x, y - R.center.y) < 0.9 || !dungDuoc(o)) continue;
        const nx = ben === 0 ? 0 : ben === 1 ? 0 : ben === 2 ? 1 : -1, ny = ben === 0 ? 1 : ben === 1 ? -1 : 0;
        const ap = { x: x + nx * (hx + 0.45), y: y + ny * (hy + 0.45) };
        FURN.push(F("d" + (++id), k, m[0], `${m[1]} (${R.name})`, x, y, w, dd, m[4], face, Object.assign({ approach: ap }, m[5] ? { yolo: m[5] } : {}))); dat++;
      }
    }
    return { name: "6 phòng ngẫu nhiên (12 × 8 m)", seed, START: { x: -4.6, y: -2.0, yaw: 0 }, BOUNDS: { x0: -6, x1: 6, y0: -4, y1: 4 }, ROOMS, WALLS, DOORS,
      ROOM_MARKERS: [], FURNITURE: FURN, DECOR: [], MOVABLE: FURN.map(f => f.id), MOVERS: {}, STARTS: [{ x: -4.6, y: -1.3, yaw: 0 }, { x: -3.8, y: -2.0, yaw: 0 }, { x: -3.8, y: -1.3, yaw: 0 }] };
  }
  H.MAPS.canho = CANHO; H.MAPS.labictu = LAB; H.MAPS.ngaunhien = taoNgauNhien(1);
  root.BanDoThem = { TEN: { canho: "Căn hộ 2 phòng ngủ (mới)", labictu: "Dãy phòng lab ICTU (mới)", ngaunhien: "6 phòng ngẫu nhiên (mới)" },
    taoNgauNhien: seed => (H.MAPS.ngaunhien = taoNgauNhien(seed)) };
})(typeof self !== "undefined" ? self : globalThis);
