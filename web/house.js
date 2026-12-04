/* =====================================================================
 * NHÀ ẢO 3 PHÒNG + BỘ ĐIỀU PHỐI LỆNH ("đi tới tủ lạnh")
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * Phân tầng (giống xe thật):
 *   Lệnh chữ/giọng nói → hiểu lệnh (đồ vật nào, ở phòng nào)
 *   → tự nhận phòng (đọc mốc phòng ArUco) → tìm đường qua các cửa (sơ đồ mốc)
 *   → từng đoạn: quay tìm mốc/đồ vật bằng camera → BỘ NÃO PPO lái tới, né vật
 * Robot KHÔNG được biết tọa độ thật của mình; nó chỉ biết đích khi camera
 * nhìn thấy mốc hoặc đồ vật (như xe thật dùng camera + ArUco + YOLO).
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./core.js"));
  else root.RobotHouse = factory(root.RobotCore);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";
  const T = 0.05;                              // nửa bề dày tường (10 cm)
  /* ---------- BẢN ĐỒ 1: NHÀ 3 PHÒNG, 8 × 6 m ---------- */
  const M3 = (() => {
    const BOUNDS = { x0: -4, x1: 4, y0: -3, y1: 3 };

    const ROOMS = {
    khach: { name: "Phòng khách", rect: [-4, 0.6, -3, 3], floor: "wood", center: { x: -1.4, y: -1.0 } },
    bep:   { name: "Bếp",         rect: [0.6, 4, 0, 3],   floor: "tile", center: { x: 1.3, y: 0.45 } },
    ngu:   { name: "Phòng ngủ",   rect: [0.6, 4, -3, 0],  floor: "carpet", center: { x: 1.5, y: -0.8 } },
  };

  // Tường trong: x = 0,6 có 2 cửa rộng 1 m; y = 0 ngăn bếp và phòng ngủ
    const WALLS = [
    { x: 0.6, y: -2.45, hx: T, hy: 0.55 },
    { x: 0.6, y: 0.0, hx: T, hy: 0.9 },
    { x: 0.6, y: 2.45, hx: T, hy: 0.55 },
    { x: 2.3, y: 0.0, hx: 1.7, hy: T },
  ];

  // Cửa + mốc ArUco gắn trên khung cửa (nhìn thấy từ cả hai phía)
    const DOORS = [
    { id: "cua_bep", marker: 1, name: "cửa bếp", x: 0.6, y: 1.4, width: 1.0, axis: "x",
      side: { khach: { x: -0.05, y: 1.4 }, bep: { x: 1.2, y: 1.4 } } },
    { id: "cua_ngu", marker: 2, name: "cửa phòng ngủ", x: 0.6, y: -1.4, width: 1.0, axis: "x",
      side: { khach: { x: -0.05, y: -1.4 }, ngu: { x: 1.2, y: -1.4 } } },
  ];
  // Mốc phòng (dán cao trên tường) để robot tự nhận ra mình đang ở phòng nào
    const ROOM_MARKERS = [
    { marker: 11, room: "khach", x: -4.0, y: -1.0, n: [1, 0] },
    { marker: 12, room: "khach", x: -1.6, y: 3.0, n: [0, -1] },
    { marker: 13, room: "khach", x: -1.6, y: -3.0, n: [0, 1] },
    { marker: 21, room: "bep", x: 4.0, y: 1.0, n: [-1, 0] },
    { marker: 22, room: "bep", x: 1.2, y: 3.0, n: [0, -1] },
    { marker: 31, room: "ngu", x: 4.0, y: -0.5, n: [-1, 0] },
    { marker: 32, room: "ngu", x: 2.6, y: -3.0, n: [0, 1] },
  ];

  /* Đồ đạc: hình hộp va chạm (hx, hy), cao h, mô hình 3D, hướng mặt trước,
   * lớp YOLO (COCO) nếu có, điểm robot đứng khi "tới" đồ vật đó */
  const F = (id, room, model, label, x, y, w, d, h, face, extra = {}) =>
    Object.assign({ id, room, model, label, kind: "box", x, y, hx: w / 2, hy: d / 2, h, face }, extra);
    const FURNITURE = [
    // Phòng khách
    F("sofa", "khach", "sofa", "Sofa", -3.5, 0.2, 0.85, 2.0, 0.8, "px", { yolo: "couch", approach: { x: -2.75, y: 1.65 } }),
    F("ban_tra", "khach", "coffee", "Bàn trà", -2.3, 0.2, 0.6, 1.0, 0.42, "px", { yolo: "dining table", approach: { x: -1.6, y: 0.2 } }),
    F("tivi", "khach", "tv", "Tivi", 0.28, 0.1, 0.4, 1.4, 0.55, "nx", { yolo: "tv", approach: { x: -0.55, y: 0.1 } }),
    F("ghe_banh", "khach", "armchair", "Ghế bành", -2.3, -2.2, 0.8, 0.8, 0.8, "py", { yolo: "chair", approach: { x: -2.3, y: -1.35 } }),
    F("ke_sach", "khach", "shelf", "Kệ sách", -1.3, 2.78, 1.2, 0.36, 1.8, "ny", { approach: { x: -1.3, y: 2.1 } }),
    { id: "cay_khach", room: "khach", model: "plant", label: "Chậu cây", kind: "cyl", x: -3.55, y: 2.55, r: 0.22, h: 1.1, yolo: "potted plant", approach: { x: -2.95, y: 2.0 } },
    // Bếp
    F("tu_lanh", "bep", "fridge", "Tủ lạnh", 3.6, 2.6, 0.7, 0.7, 1.8, "ny", { yolo: "refrigerator", approach: { x: 3.6, y: 1.85 } }),
    F("bon_rua", "bep", "sink", "Bồn rửa", 1.75, 2.7, 0.9, 0.6, 0.9, "ny", { yolo: "sink", approach: { x: 1.75, y: 2.0 } }),
    F("bep_nau", "bep", "stove", "Bếp nấu", 2.7, 2.7, 1.0, 0.6, 0.9, "ny", { yolo: "oven", approach: { x: 2.7, y: 2.0 } }),
    F("ban_an", "bep", "dining", "Bàn ăn", 2.45, 1.0, 1.2, 0.8, 0.75, "py", { yolo: "dining table", approach: { x: 1.5, y: 1.0 } }),
    F("ghe_an1", "bep", "chair", "Ghế ăn", 2.05, 0.42, 0.42, 0.42, 0.9, "py"),
    F("ghe_an2", "bep", "chair", "Ghế ăn", 2.85, 0.42, 0.42, 0.42, 0.9, "py"),
    F("ghe_an3", "bep", "chair", "Ghế ăn", 2.05, 1.58, 0.42, 0.42, 0.9, "ny"),
    F("ghe_an4", "bep", "chair", "Ghế ăn", 2.85, 1.58, 0.42, 0.42, 0.9, "ny"),
    // Phòng ngủ
    F("giuong", "ngu", "bed", "Giường", 3.05, -2.0, 1.9, 1.6, 0.55, "nx", { yolo: "bed", approach: { x: 1.6, y: -1.7 } }),
    F("tu_quan_ao", "ngu", "wardrobe", "Tủ quần áo", 1.3, -2.72, 1.2, 0.55, 2.0, "py", { approach: { x: 1.3, y: -1.95 }, custom: true }),
    F("ban_lam_viec", "ngu", "desk", "Bàn làm việc", 3.45, -0.3, 1.0, 0.5, 0.75, "ny", { approach: { x: 3.4, y: -0.78 } }),
    { id: "cay_ngu", room: "ngu", model: "plant", label: "Chậu cây", kind: "cyl", x: 0.95, y: -0.3, r: 0.18, h: 0.9, yolo: "potted plant", approach: { x: 1.45, y: -0.55 } },
  ];
    const DECOR = [
    { model: "rug", x: -2.35, y: 0.2, w: 2.1, d: 2.5, color: "#c9d3e3" },
    { model: "rug", x: 3.05, y: -0.95, w: 1.6, d: 0.5, color: "#e8d6d8" },
  ];

  // Đồ có thể dời chỗ (đồ gắn cố định như bồn rửa, bếp, sofa, giường, bộ bàn ăn thì giữ nguyên)
    const MOVABLE = ["tivi", "ghe_banh", "cay_khach", "cay_ngu", "ban_tra", "tu_lanh", "ban_lam_viec", "ke_sach", "tu_quan_ao"];
  // Đối tượng di chuyển: đi theo lộ trình vòng, nhường xe
    const MOVERS = {
    nguoi_khach: { kind: "mover", model: "person", label: "Người", r: 0.2, speed: 0.32, path: [[-0.9, -2.3], [-0.9, 1.9], [-1.6, 2.05], [-1.6, -1.5]], look: { shirt: 0xD62839, pants: 0x13315C, hair: 0x2B1D14 } },
    nguoi_bep: { kind: "mover", model: "person", label: "Người", r: 0.2, speed: 0.24, path: [[1.25, 2.05], [3.05, 2.05]], look: { shirt: 0xF4F6F9, pants: 0x0B2545, hair: 0x4A3426, apron: 0x1F4E8C } },
    meo: { kind: "mover", model: "cat", label: "Mèo", r: 0.13, speed: 0.4, path: [[1.0, -1.25], [1.95, -0.95], [1.95, -2.2], [1.3, -2.25]] },
  };
    return { name: "Nhà 3 phòng (8 × 6 m)", START: { x: -1.4, y: -1.0, yaw: 0 }, BOUNDS, ROOMS, WALLS, DOORS, ROOM_MARKERS, FURNITURE, DECOR, MOVABLE, MOVERS };
  })();
  /* ---------- BẢN ĐỒ 2: NHÀ LỚN 5 PHÒNG, 14,4 × 10 m = 144 m² (gấp 3 nhà cũ) ---------- */
  const M5 = (() => {
    const F = (id, room, model, label, x, y, w, d, h, face, extra = {}) =>
      Object.assign({ id, room, model, label, kind: "box", x, y, hx: w / 2, hy: d / 2, h, face }, extra);
    return {
      name: "Nhà lớn 5 phòng (14,4 × 10 m)",
      START: { x: -3.4, y: -1.5, yaw: 0 },
      BOUNDS: { x0: -7.2, x1: 7.2, y0: -5, y1: 5 },
      ROOMS: {
        khach: { name: "Phòng khách", rect: [-7.2, 0, -5, 5], floor: "wood", center: { x: -3.4, y: 0.0 } },
        bep:   { name: "Bếp",          rect: [0, 7.2, 2, 5],   floor: "tile", center: { x: 3.2, y: 3.95 } },
        ngu:   { name: "Phòng ngủ",    rect: [0, 4.4, -1.5, 2], floor: "carpet", center: { x: 2.0, y: 0.5 } },
        tam:   { name: "Phòng tắm",    rect: [4.4, 7.2, -1.5, 2], floor: "tile", center: { x: 5.7, y: 0.4 } },
        ngu2:  { name: "Phòng ngủ 2",  rect: [0, 7.2, -5, -1.5], floor: "carpet", center: { x: 3.0, y: -2.8 } },
      },
      WALLS: [
        { x: 0, y: -4.4, hx: T, hy: 0.6 }, { x: 0, y: -1.4, hx: T, hy: 1.4 }, { x: 0, y: 2.0, hx: T, hy: 1.0 }, { x: 0, y: 4.5, hx: T, hy: 0.5 },
        { x: 3.6, y: 2.0, hx: 3.6, hy: T }, { x: 3.6, y: -1.5, hx: 3.6, hy: T },
        { x: 4.4, y: -0.75, hx: T, hy: 0.75 }, { x: 4.4, y: 1.5, hx: T, hy: 0.5 },
      ],
      DOORS: [
        { id: "cua_bep", marker: 1, name: "cửa bếp", x: 0, y: 3.5, width: 1.0, axis: "x", side: { khach: { x: -0.65, y: 3.5 }, bep: { x: 0.6, y: 3.5 } } },
        { id: "cua_ngu", marker: 2, name: "cửa phòng ngủ", x: 0, y: 0.5, width: 1.0, axis: "x", side: { khach: { x: -0.65, y: 0.5 }, ngu: { x: 0.6, y: 0.5 } } },
        { id: "cua_ngu2", marker: 3, name: "cửa phòng ngủ 2", x: 0, y: -3.3, width: 1.0, axis: "x", side: { khach: { x: -0.65, y: -3.3 }, ngu2: { x: 0.6, y: -3.3 } } },
        { id: "cua_tam", marker: 4, name: "cửa phòng tắm", x: 4.4, y: 0.5, width: 1.0, axis: "x", side: { ngu: { x: 3.75, y: 0.5 }, tam: { x: 5.0, y: 0.5 } } },
      ],
      ROOM_MARKERS: [
        { marker: 11, room: "khach", x: -7.2, y: 0, n: [1, 0] }, { marker: 12, room: "khach", x: -3.5, y: 5, n: [0, -1] }, { marker: 13, room: "khach", x: -3.5, y: -5, n: [0, 1] },
        { marker: 21, room: "bep", x: 7.2, y: 3.5, n: [-1, 0] }, { marker: 22, room: "bep", x: 1.2, y: 5, n: [0, -1] },
        { marker: 31, room: "ngu", x: 2.2, y: 2.0, n: [0, -1] }, { marker: 32, room: "ngu", x: 2.2, y: -1.5, n: [0, 1] },
        { marker: 41, room: "tam", x: 7.2, y: 0.3, n: [-1, 0] }, { marker: 42, room: "tam", x: 5.8, y: -1.5, n: [0, 1] },
        { marker: 51, room: "ngu2", x: 7.2, y: -2.2, n: [-1, 0] }, { marker: 52, room: "ngu2", x: 1.2, y: -5, n: [0, 1] },
      ],
      FURNITURE: [
        F("sofa", "khach", "sofa", "Sofa", -6.75, 0.0, 0.85, 2.0, 0.8, "px", { yolo: "couch", approach: { x: -5.7, y: 1.5 } }),
        F("ban_tra", "khach", "coffee", "Bàn trà", -5.3, 0.0, 0.6, 1.0, 0.42, "px", { yolo: "dining table", approach: { x: -4.5, y: 0.0 } }),
        F("tivi", "khach", "tv", "Tivi", -0.32, -1.6, 0.4, 1.4, 0.55, "nx", { yolo: "tv", approach: { x: -1.2, y: -1.6 } }),
        F("ghe_banh", "khach", "armchair", "Ghế bành", -5.3, -3.8, 0.8, 0.8, 0.8, "py", { yolo: "chair", approach: { x: -5.3, y: -2.9 } }),
        F("ke_sach", "khach", "shelf", "Kệ sách", -4.0, 4.78, 1.2, 0.36, 1.8, "ny", { approach: { x: -4.0, y: 4.0 } }),
        { id: "cay_khach", room: "khach", model: "plant", label: "Chậu cây", kind: "cyl", x: -6.75, y: 4.55, r: 0.22, h: 1.1, yolo: "potted plant", approach: { x: -6.1, y: 3.9 } },
        F("tu_lanh", "bep", "fridge", "Tủ lạnh", 5.3, 4.6, 0.7, 0.7, 1.8, "ny", { yolo: "refrigerator", approach: { x: 5.7, y: 3.95 } }),
        F("bon_rua", "bep", "sink", "Bồn rửa", 2.4, 4.7, 0.9, 0.6, 0.9, "ny", { yolo: "sink", approach: { x: 2.4, y: 3.95 } }),
        F("bep_nau", "bep", "stove", "Bếp nấu", 3.6, 4.7, 1.0, 0.6, 0.9, "ny", { yolo: "oven", approach: { x: 3.6, y: 3.95 } }),
        F("ban_an", "bep", "dining", "Bàn ăn", 4.6, 3.0, 1.2, 0.8, 0.75, "py", { yolo: "dining table", approach: { x: 3.4, y: 3.0 } }),
        F("ghe_an1", "bep", "chair", "Ghế ăn", 4.2, 2.42, 0.42, 0.42, 0.9, "py"),
        F("ghe_an2", "bep", "chair", "Ghế ăn", 5.0, 2.42, 0.42, 0.42, 0.9, "py"),
        F("ghe_an3", "bep", "chair", "Ghế ăn", 4.2, 3.58, 0.42, 0.42, 0.9, "ny"),
        F("ghe_an4", "bep", "chair", "Ghế ăn", 5.0, 3.58, 0.42, 0.42, 0.9, "ny"),
        F("giuong", "ngu", "bed", "Giường", 2.2, -0.65, 1.9, 1.6, 0.55, "py", { yolo: "bed", approach: { x: 2.2, y: 0.75 } }),
        F("tu_quan_ao", "ngu", "wardrobe", "Tủ quần áo", 1.1, 1.7, 1.2, 0.55, 2.0, "ny", { approach: { x: 1.1, y: 0.95 }, custom: true }),
        F("ban_lam_viec", "ngu", "desk", "Bàn làm việc", 3.2, 1.7, 1.0, 0.5, 0.75, "ny", { approach: { x: 3.2, y: 1.0 } }),
        { id: "cay_ngu", room: "ngu", model: "plant", label: "Chậu cây", kind: "cyl", x: 4.0, y: -1.15, r: 0.18, h: 0.9, yolo: "potted plant", approach: { x: 3.6, y: -0.35 } },
        F("lavabo", "tam", "sink", "Lavabo", 5.9, 1.65, 0.9, 0.6, 0.9, "ny", { yolo: "sink", approach: { x: 5.9, y: 0.9 } }),
        F("ke_khan", "tam", "shelf", "Kệ khăn", 6.95, -0.6, 0.36, 1.2, 1.6, "nx", { approach: { x: 6.2, y: -0.6 } }),
        F("giuong2", "ngu2", "bed", "Giường 2", 5.3, -3.6, 1.9, 1.6, 0.55, "nx", { yolo: "bed", approach: { x: 3.75, y: -3.4 } }),
        F("ban_hoc", "ngu2", "desk", "Bàn học", 2.2, -4.72, 1.0, 0.5, 0.75, "py", { approach: { x: 2.2, y: -4.0 } }),
        F("tu_ngu2", "ngu2", "wardrobe", "Tủ quần áo 2", 3.6, -1.85, 1.2, 0.55, 2.0, "ny", { approach: { x: 3.6, y: -2.6 }, custom: true }),
      ],
      DECOR: [
        { model: "rug", x: -5.3, y: 0.0, w: 2.1, d: 2.5, color: "#c9d3e3" },
        { model: "rug", x: 2.2, y: 0.55, w: 1.6, d: 0.5, color: "#e8d6d8" },
        { model: "rug", x: 3.4, y: -3.3, w: 1.6, d: 1.0, color: "#dfe6d3" },
      ],
      MOVABLE: ["tivi", "ghe_banh", "cay_khach", "cay_ngu", "ban_tra", "tu_lanh", "ban_lam_viec", "ke_sach", "tu_quan_ao", "ban_hoc", "ke_khan"],
      MOVERS: {
        nguoi_khach: { kind: "mover", model: "person", label: "Người", r: 0.2, speed: 0.32, path: [[-2.0, -4.2], [-2.0, 3.8], [-3.2, 4.0], [-3.2, -3.0]], look: { shirt: 0xD62839, pants: 0x13315C, hair: 0x2B1D14 } },
        nguoi_bep: { kind: "mover", model: "person", label: "Người", r: 0.2, speed: 0.24, path: [[1.3, 3.2], [2.9, 3.2]], look: { shirt: 0xF4F6F9, pants: 0x0B2545, hair: 0x4A3426, apron: 0x1F4E8C } },
        meo: { kind: "mover", model: "cat", label: "Mèo", r: 0.13, speed: 0.4, path: [[1.2, -2.4], [3.0, -2.6], [3.0, -4.0], [1.2, -4.0]] },
      },
    };
  })();
  /* ---------- 3 BẢN ĐỒ THEO HƯỚNG ỨNG DỤNG (cùng 14,4 × 10 m) ---------- */
  const FF = (id, room, model, label, x, y, w, d, h, face, extra = {}) =>
    Object.assign({ id, room, model, label, kind: "box", x, y, hx: w / 2, hy: d / 2, h, face }, extra);
  const vseg = (x, y0, y1, gaps, db) => {        // tường đứng x = const, chừa cửa ở các khoảng gaps
    const out = []; let a = y0;
    for (const [g0, g1] of gaps) { if (g0 > a) out.push({ x, y: (a + g0) / 2, hx: T, hy: (g0 - a) / 2, db }); a = g1; }
    if (y1 > a) out.push({ x, y: (a + y1) / 2, hx: T, hy: (y1 - a) / 2, db }); return out;
  };
  const door = (id, marker, name, x, y, A, B, dir) =>        // dir = −1: phòng A ở bên trái tường
    ({ id, marker, name, x, y, width: 1.0, axis: "x", side: { [A]: { x: x - 0.62, y }, [B]: { x: x + 0.62, y } } });

  const MKHO = {
    name: "Kho hàng 3 khu (14,4 × 10 m)", START: { x: -5.2, y: 0, yaw: 0 }, BOUNDS: { x0: -7.2, x1: 7.2, y0: -5, y1: 5 },
    ROOMS: {
      san:  { name: "Khu xuất nhập", short: "Xuất nhập", rect: [-7.2, -2.4, -5, 5], floor: "grid", center: { x: -4.8, y: 0 } },
      khoA: { name: "Kho A", short: "Kho A", rect: [-2.4, 7.2, 0, 5], floor: "grid", center: { x: 2.4, y: 2.2 } },
      khoB: { name: "Kho B", short: "Kho B", rect: [-2.4, 7.2, -5, 0], floor: "grid", center: { x: 2.4, y: -2.2 } },
    },
    WALLS: vseg(-2.4, -5, 5, [[-3.5, -2.5], [2.5, 3.5]]).concat([{ x: 2.4, y: 0, hx: 4.8, hy: T }]),
    DOORS: [door("cua_a", 1, "cửa kho A", -2.4, 3, "san", "khoA"), door("cua_b", 2, "cửa kho B", -2.4, -3, "san", "khoB")],
    ROOM_MARKERS: [
      { marker: 11, room: "san", x: -7.2, y: 0, n: [1, 0] }, { marker: 12, room: "san", x: -4.8, y: -5, n: [0, 1] },
      { marker: 21, room: "khoA", x: 7.2, y: 2.5, n: [-1, 0] }, { marker: 22, room: "khoA", x: 5.6, y: 0, n: [0, 1] },
      { marker: 31, room: "khoB", x: 7.2, y: -2.5, n: [-1, 0] }, { marker: 32, room: "khoB", x: 5.6, y: 0, n: [0, -1] },
    ],
    FURNITURE: [
      FF("ke_a1", "khoA", "shelf", "Kệ A1", -0.2, 4.72, 3.0, 0.45, 1.8, "ny", { approach: { x: -0.2, y: 3.9 } }),
      FF("ke_a2", "khoA", "shelf", "Kệ A2", 3.6, 4.72, 3.0, 0.45, 1.8, "ny", { approach: { x: 3.6, y: 3.9 } }),
      FF("pallet_a", "khoA", "generic", "Pallet hàng A", 0.4, 0.9, 1.0, 1.0, 0.5, "py", { approach: { x: 0.4, y: 1.95 } }),
      FF("xe_nang", "khoA", "generic", "Xe nâng", 6.4, 1.6, 0.8, 1.4, 1.2, "nx", { approach: { x: 5.4, y: 1.6 } }),
      FF("ke_b1", "khoB", "shelf", "Kệ B1", -0.2, -4.72, 3.0, 0.45, 1.8, "py", { approach: { x: -0.2, y: -3.9 } }),
      FF("ke_b2", "khoB", "shelf", "Kệ B2", 3.6, -4.72, 3.0, 0.45, 1.8, "py", { approach: { x: 3.6, y: -3.9 } }),
      FF("tu_dien", "khoB", "wardrobe", "Tủ điện", 6.95, -1.6, 0.5, 1.0, 2.0, "nx", { approach: { x: 6.0, y: -1.6 } }),
      FF("ban_kiem", "san", "desk", "Bàn kiểm hàng", -5.0, 4.65, 1.4, 0.6, 0.75, "ny", { approach: { x: -5.0, y: 3.85 } }),
      FF("pallet_x", "san", "generic", "Pallet xuất", -6.4, -3.8, 1.2, 1.2, 0.6, "px", { approach: { x: -5.3, y: -3.8 } }),
    ],
    DECOR: [{ model: "rug", x: -4.8, y: 0, w: 1.6, d: 6.0, color: "#f1e3a8" }],
    MOVABLE: ["pallet_a", "pallet_x", "xe_nang"],
    MOVERS: { nguoi_khach: { kind: "mover", model: "person", label: "Công nhân", r: 0.2, speed: 0.3, path: [[-3.6, -3.6], [-3.6, 3.6]], look: { shirt: 0xE0A100, pants: 0x13315C, hair: 0x2B1D14 } } },
    LABELS: { san: [-4.8, -4.55], khoA: [2.4, 0.35], khoB: [2.4, -0.35] },
    WORDS: [["khoA", ["kho a"]], ["khoB", ["kho b"]], ["san", ["khu xuat nhap", "ben xuat", "khu xuat"]]],
    LEX: [["ke_a1", ["ke a1", "ke a 1"]], ["ke_a2", ["ke a2", "ke a 2"]], ["ke_b1", ["ke b1", "ke b 1"]], ["ke_b2", ["ke b2", "ke b 2"]], ["xe_nang", ["xe nang"]],
      ["pallet_a", ["pallet a", "pallet hang a"]], ["pallet_x", ["pallet xuat", "hang xuat"]], ["tu_dien", ["tu dien"]], ["ban_kiem", ["ban kiem"]]],
    STARTS: [{ x: -5.6, y: 2.2, yaw: -0.5 }, { x: -5.6, y: -2.2, yaw: 0.5 }, { x: -3.6, y: 1.0, yaw: 0 }],
  };

  const DB = 16;                                  // tường bê tông dày: sóng mất 16 dB mỗi lần xuyên
  const MTOA = {
    name: "Tòa nhà bê tông mất sóng (14,4 × 10 m)", START: { x: -6.0, y: 0, yaw: 0 }, BOUNDS: { x0: -7.2, x1: 7.2, y0: -5, y1: 5 },
    ROOMS: {
      sanh: { name: "Sảnh", short: "Sảnh", rect: [-7.2, -3.6, -5, 5], floor: "tile", center: { x: -5.4, y: 0 } },
      k1: { name: "Khu 1", short: "Khu 1", rect: [-3.6, 0, -5, 5], floor: "grid", center: { x: -1.8, y: 0.6 } },
      k2: { name: "Khu 2", short: "Khu 2", rect: [0, 3.6, -5, 5], floor: "grid", center: { x: 1.8, y: -0.6 } },
      k3: { name: "Khu 3", short: "Khu 3", rect: [3.6, 7.2, -5, 5], floor: "grid", center: { x: 5.4, y: 0.6 } },
    },
    WALLS: vseg(-3.6, -5, 5, [[-0.5, 0.5]], DB).concat(vseg(0, -5, 5, [[3, 4]], DB), vseg(3.6, -5, 5, [[-4, -3]], DB)),
    DOORS: [door("cua_1", 1, "cửa khu 1", -3.6, 0, "sanh", "k1"), door("cua_2", 2, "cửa khu 2", 0, 3.5, "k1", "k2"), door("cua_3", 3, "cửa khu 3", 3.6, -3.5, "k2", "k3")],
    ROOM_MARKERS: [
      { marker: 11, room: "sanh", x: -7.2, y: 0, n: [1, 0] }, { marker: 12, room: "sanh", x: -5.4, y: 5, n: [0, -1] },
      { marker: 21, room: "k1", x: -1.8, y: 5, n: [0, -1] }, { marker: 22, room: "k1", x: -1.8, y: -5, n: [0, 1] },
      { marker: 31, room: "k2", x: 1.8, y: 5, n: [0, -1] }, { marker: 32, room: "k2", x: 1.2, y: -5, n: [0, 1] },
      { marker: 41, room: "k3", x: 7.2, y: 0, n: [-1, 0] }, { marker: 42, room: "k3", x: 5.4, y: 5, n: [0, -1] },
    ],
    FURNITURE: [
      FF("ban_chi_huy", "sanh", "desk", "Bàn chỉ huy", -5.4, 4.65, 1.4, 0.6, 0.75, "ny", { approach: { x: -5.4, y: 3.85 } }),
      FF("do_nat1", "k1", "generic", "Đổ nát", -1.8, -2.2, 1.2, 1.0, 0.7, "px"),
      FF("tu_cuu_hoa", "k1", "wardrobe", "Tủ cứu hỏa", -1.8, 4.72, 1.0, 0.45, 1.8, "ny", { approach: { x: -1.8, y: 3.9 } }),
      FF("do_nat2", "k2", "generic", "Đổ nát", 1.8, 1.2, 1.0, 1.2, 0.7, "px"),
      FF("cang", "k2", "bed", "Cáng cứu thương", 1.8, -4.45, 1.9, 0.9, 0.5, "py", { approach: { x: 1.8, y: -3.4 } }),
      FF("hop_so_cuu", "k3", "generic", "Hộp sơ cứu", 6.7, 3.8, 0.5, 0.5, 0.6, "nx", { approach: { x: 5.9, y: 3.8 } }),
      FF("tu_dien_tang", "k3", "wardrobe", "Tủ điện tầng", 6.95, -0.6, 0.5, 1.0, 2.0, "nx", { approach: { x: 6.0, y: -0.6 } }),
    ],
    DECOR: [], MOVABLE: [], MOVERS: {},
    LABELS: { sanh: [-5.4, -4.55], k1: [-1.8, -4.55], k2: [1.8, 4.55], k3: [5.4, -4.55] },
    WORDS: [["sanh", ["sanh"]], ["k1", ["khu 1", "khu mot"]], ["k2", ["khu 2", "khu hai"]], ["k3", ["khu 3", "khu ba"]]],
    LEX: [["ban_chi_huy", ["ban chi huy"]], ["tu_cuu_hoa", ["tu cuu hoa", "binh chua chay"]], ["cang", ["cang"]], ["hop_so_cuu", ["hop so cuu", "so cuu"]], ["tu_dien_tang", ["tu dien"]]],
    STARTS: [{ x: -6.0, y: 2.4, yaw: -0.4 }, { x: -6.0, y: -2.4, yaw: 0.4 }, { x: -4.6, y: 1.2, yaw: 0 }],
  };

  const MBV = {
    name: "Khoa bệnh viện 6 phòng (14,4 × 10 m)", START: { x: -3.0, y: -0.6, yaw: 0 }, BOUNDS: { x0: -7.2, x1: 7.2, y0: -5, y1: 5 },
    ROOMS: {
      hl:   { name: "Hành lang", short: "Hành lang", rect: [-0.8, 0.8, -5, 5], floor: "tile", center: { x: 0, y: 0 } },
      kho:  { name: "Kho thuốc", short: "Kho thuốc", rect: [-7.2, -0.8, 1.7, 5], floor: "tile", center: { x: -4, y: 3.2 } },
      truc: { name: "Phòng trực", short: "Trực", rect: [-7.2, -0.8, -1.7, 1.7], floor: "wood", center: { x: -3.6, y: 0 } },
      p101: { name: "Phòng 101", short: "P101", rect: [-7.2, -0.8, -5, -1.7], floor: "carpet", center: { x: -3.4, y: -3.35 } },
      p102: { name: "Phòng 102", short: "P102", rect: [0.8, 7.2, 1.7, 5], floor: "carpet", center: { x: 3.4, y: 3.35 } },
      p103: { name: "Phòng 103", short: "P103", rect: [0.8, 7.2, -1.7, 1.7], floor: "carpet", center: { x: 3.4, y: 0 } },
      p104: { name: "Phòng 104", short: "P104", rect: [0.8, 7.2, -5, -1.7], floor: "carpet", center: { x: 3.4, y: -3.35 } },
    },
    WALLS: vseg(-0.8, -5, 5, [[-3.85, -2.85], [-0.5, 0.5], [2.85, 3.85]]).concat(vseg(0.8, -5, 5, [[-3.85, -2.85], [-0.5, 0.5], [2.85, 3.85]]),
      [{ x: -4, y: 1.7, hx: 3.2, hy: T }, { x: -4, y: -1.7, hx: 3.2, hy: T }, { x: 4, y: 1.7, hx: 3.2, hy: T }, { x: 4, y: -1.7, hx: 3.2, hy: T }]),
    DOORS: [
      door("cua_kho", 1, "cửa kho thuốc", -0.8, 3.35, "kho", "hl"), door("cua_truc", 2, "cửa phòng trực", -0.8, 0, "truc", "hl"), door("cua_101", 3, "cửa phòng 101", -0.8, -3.35, "p101", "hl"),
      door("cua_102", 4, "cửa phòng 102", 0.8, 3.35, "hl", "p102"), door("cua_103", 5, "cửa phòng 103", 0.8, 0, "hl", "p103"), door("cua_104", 6, "cửa phòng 104", 0.8, -3.35, "hl", "p104"),
    ],
    ROOM_MARKERS: [
      { marker: 61, room: "hl", x: 0, y: 5, n: [0, -1] }, { marker: 62, room: "hl", x: 0, y: -5, n: [0, 1] },
      { marker: 11, room: "kho", x: -7.2, y: 3.35, n: [1, 0] }, { marker: 12, room: "kho", x: -2.2, y: 1.7, n: [0, 1] },
      { marker: 21, room: "truc", x: -7.2, y: 0, n: [1, 0] }, { marker: 22, room: "truc", x: -2.4, y: 1.7, n: [0, -1] },
      { marker: 31, room: "p101", x: -7.2, y: -3.35, n: [1, 0] }, { marker: 32, room: "p101", x: -2.4, y: -1.7, n: [0, -1] },
      { marker: 41, room: "p102", x: 7.2, y: 3.35, n: [-1, 0] }, { marker: 42, room: "p102", x: 2.4, y: 1.7, n: [0, 1] },
      { marker: 51, room: "p103", x: 7.2, y: 0, n: [-1, 0] }, { marker: 52, room: "p103", x: 2.4, y: 1.7, n: [0, -1] },
      { marker: 71, room: "p104", x: 7.2, y: -3.35, n: [-1, 0] }, { marker: 72, room: "p104", x: 2.4, y: -1.7, n: [0, -1] },
    ],
    FURNITURE: [
      FF("tu_thuoc", "kho", "shelf", "Tủ thuốc", -4, 4.72, 2.4, 0.45, 1.8, "ny", { approach: { x: -4, y: 3.9 } }),
      FF("xe_day", "kho", "generic", "Xe đẩy thuốc", -6.3, 2.5, 0.6, 0.9, 0.9, "px", { approach: { x: -5.4, y: 2.5 } }),
      FF("ban_truc", "truc", "desk", "Bàn trực", -5.2, 1.3, 1.4, 0.6, 0.75, "ny", { approach: { x: -5.2, y: 0.5 } }),
      FF("tu_ho_so", "truc", "wardrobe", "Tủ hồ sơ", -6.95, -0.7, 0.5, 1.0, 2.0, "px", { approach: { x: -6.0, y: -0.7 } }),
      FF("giuong101", "p101", "bed", "Giường 101", -5.6, -3.35, 1.9, 1.0, 0.55, "px", { yolo: "bed", approach: { x: -4.2, y: -3.35 } }),
      FF("giuong102", "p102", "bed", "Giường 102", 5.6, 3.35, 1.9, 1.0, 0.55, "nx", { yolo: "bed", approach: { x: 4.2, y: 3.35 } }),
      FF("giuong103", "p103", "bed", "Giường 103", 5.6, 0, 1.9, 1.0, 0.55, "nx", { yolo: "bed", approach: { x: 4.2, y: 0 } }),
      FF("giuong104", "p104", "bed", "Giường 104", 5.6, -3.35, 1.9, 1.0, 0.55, "nx", { yolo: "bed", approach: { x: 4.2, y: -3.35 } }),
    ],
    DECOR: [],
    MOVABLE: ["xe_day"],
    MOVERS: { nguoi_khach: { kind: "mover", model: "person", label: "Bác sĩ", r: 0.2, speed: 0.28, path: [[-5.6, -1.0], [-2.4, -1.0]], look: { shirt: 0xF4F6F9, pants: 0x1F4E8C, hair: 0x2B1D14 } } },
    LABELS: { hl: [0, -4.55], kho: [-4, 2.05], truc: [-2.6, -1.35], p101: [-3.4, -4.6], p102: [3.4, 4.6], p103: [2.6, -1.35], p104: [3.4, -4.6] },
    WORDS: [["kho", ["kho thuoc"]], ["truc", ["phong truc"]], ["p101", ["phong 101", "p101", "p 101"]], ["p102", ["phong 102", "p102", "p 102"]],
      ["p103", ["phong 103", "p103", "p 103"]], ["p104", ["phong 104", "p104", "p 104"]], ["hl", ["hanh lang"]]],
    LEX: [["tu_thuoc", ["tu thuoc", "ke thuoc"]], ["xe_day", ["xe day", "xe thuoc"]], ["ban_truc", ["ban truc", "quay truc"]], ["tu_ho_so", ["tu ho so"]],
      ["giuong101", ["giuong 101"]], ["giuong102", ["giuong 102"]], ["giuong103", ["giuong 103"]], ["giuong104", ["giuong 104"]]],
    STARTS: [{ x: -2.2, y: 0.8, yaw: 0 }, { x: -4.2, y: -1.0, yaw: 0 }, { x: -6.0, y: 0.5, yaw: 0 }],
  };

  /* ================= DOANH TRẠI (160 × 100 m – cỡ một khuôn viên trường đại học) =================
     Ngoài trời không có tường bao phòng: sân chia thành 24 ô 26,7 × 25 m (mỗi ô là một "vùng"),
     giữa 2 ô kề nhau là một cổng ảo (không có cánh cửa). Robot định vị bằng lưới mốc UWB/GPS nên
     đi thẳng tới cổng ảo, không cần nhìn thấy mốc ArUco. Hàng rào doanh trại = ranh giới bản đồ (geofence). */
  const gate = (id, A, B, x, y, axis) => ({ id, marker: 0, name: "lối sang " + id, x, y, width: 3, axis, open: true,
    side: axis === "y" ? { [A]: { x, y: y - 0.8 }, [B]: { x, y: y + 0.8 } } : { [A]: { x: x - 0.8, y }, [B]: { x: x + 0.8, y } } });
  const MDT = (() => {
    /* DOANH TRẠI 40 × 40 m – 4 khu 20 × 20 m, nối bằng lối đi ảo; đường nội bộ chạy giữa các khu.
       Mọi nhà/xe đặt lệch khỏi 2 trục giữa khu (x = ±10, y = ±10) để đường từ lối đi tới lối đi luôn thông. */
    const X = [-20, 0, 20], Y = [-20, 0, 20];
    const NAME = [["Khu cổng & xe chiến đấu", "Khu hàng không"], ["Khu chỉ huy", "Khu doanh trại"]];
    const WORD = [[["khu cong", "cong chinh", "bai xe", "khu xe"], ["khu hang khong", "san bay", "bai truc thang"]], [["khu chi huy"], ["khu doanh trai", "khu nha o"]]];
    const ROOMS = {}, DOORS = [], WALLS = [], MK = [], LABELS = {}, WORDS = [];
    const nz = (c, r) => "z" + c + r;
    for (let c = 0; c < 2; c++) for (let r = 0; r < 2; r++) {
      const id = nz(c, r), cx = (X[c] + X[c + 1]) / 2, cy = (Y[r] + Y[r + 1]) / 2;
      ROOMS[id] = { name: NAME[c][r], short: NAME[c][r], rect: [X[c], X[c + 1], Y[r], Y[r + 1]], floor: "grass", center: { x: cx, y: cy }, outdoor: true };
      LABELS[id] = [cx, Y[r + 1] - 0.9]; WORDS.push([id, WORD[c][r]]);
      MK.push({ marker: 100 + c * 10 + r, room: id, x: cx + 2, y: cy, n: [-1, 0] });
      if (c < 1) DOORS.push(gate(id + "-" + nz(c + 1, r), id, nz(c + 1, r), X[c + 1], cy, "x"));
      if (r < 1) DOORS.push(gate(id + "-" + nz(c, r + 1), id, nz(c, r + 1), cx, Y[r + 1], "y"));
    }
    const B = [];
    const hseg = (y, x0, x1, gaps) => { const out = []; let a = x0; for (const [g0, g1] of gaps) { if (g0 > a) out.push({ x: (a + g0) / 2, y, hx: (g0 - a) / 2, hy: T }); a = g1; } if (x1 > a) out.push({ x: (a + x1) / 2, y, hx: (x1 - a) / 2, hy: T }); return out; };
    const nha = (id, name, zone, x0, x1, y0, y1, floor, words, side, ctr) => {
      const dx = (x0 + x1) / 2, dy = (y0 + y1) / 2, yw = side === "n" ? y1 : y0;
      ROOMS[id] = { name, short: name, rect: [x0, x1, y0, y1], floor, center: ctr || { x: dx, y: dy }, building: true };
      WALLS.push(...vseg(x0, y0, y1, []), ...vseg(x1, y0, y1, []), ...hseg(y0, x0, x1, side === "s" ? [[dx - 0.6, dx + 0.6]] : []), ...hseg(y1, x0, x1, side === "n" ? [[dx - 0.6, dx + 0.6]] : []));
      const out = side === "n" ? 0.8 : -0.8;
      DOORS.push({ id: "cua_" + id, marker: 200 + B.length, name: "cửa " + name.toLowerCase(), x: dx, y: yw, width: 1.2, axis: "y", side: { [zone]: { x: dx, y: yw + out }, [id]: { x: dx, y: yw - out } } });
      MK.push({ marker: 300 + B.length, room: id, x: x0, y: dy, n: [1, 0] }); LABELS[id] = [dx, side === "n" ? y0 + 0.6 : y1 - 0.6];
      WORDS.unshift([id, words]); B.push(id);
    };
    nha("gac", "Nhà gác", "z00", -18.5, -13.5, -18.5, -14.5, "tile", ["nha gac", "chot gac", "vong gac"], "n");
    nha("dieuhanh", "Tòa điều hành", "z10", 11.5, 18.5, -18.5, -12.5, "wood", ["toa dieu hanh", "nha dieu hanh", "so chi huy", "nha chi huy"], "n");
    nha("nhaan", "Nhà ăn", "z10", 1.5, 8.5, -18.5, -12.5, "tile", ["nha an", "bep an", "nha bep"], "n");
    nha("yte", "Trạm y tế", "z10", 12.5, 18.5, -7.5, -2.5, "tile", ["tram y te", "quan y"], "s");
    nha("thapdk", "Tháp điều khiển", "z01", -18, -13.5, 2, 6.5, "grid", ["thap dieu khien", "dai chi huy bay"], "n");
    nha("dt", "Doanh trại", "z11", 1.5, 8.5, 1.5, 7.5, "wood", ["doanh trai", "nha o", "phong ngu"], "n");
    nha("khoqk", "Kho quân khí", "z11", 11.5, 18.5, 1.5, 7.5, "grid", ["kho quan khi", "kho vu khi", "kho sung"], "n", { x: 15, y: 5.2 });
    const V = (id, room, model, label, x, y, len, wid, h, extra = {}) => FF(id, room, model, label, x, y, len, wid, h, "px", extra);   // xe/máy bay hướng mũi về +x
    const FURNITURE = [
      FF("ban_gac", "gac", "desk", "Bàn trực gác", -16, -17.8, 1.4, 0.6, 0.75, "py", { approach: { x: -16, y: -16.7 } }),
      FF("ban_chi_huy", "dieuhanh", "desk", "Bàn chỉ huy", 15, -17.6, 2.0, 0.9, 0.75, "py", { approach: { x: 15, y: -16.3 } }),
      FF("man_hinh", "dieuhanh", "tv", "Màn hình tác chiến", 18.2, -15.5, 0.2, 2.2, 1.4, "nx", { approach: { x: 17.0, y: -15.5 } }),
      FF("tu_ho_so", "dieuhanh", "wardrobe", "Tủ hồ sơ", 12.2, -17.9, 1.2, 0.5, 2.0, "py", { approach: { x: 12.2, y: -16.8 } }),
      FF("tu_lanh", "nhaan", "fridge", "Tủ lạnh", 8.0, -18.0, 0.8, 0.8, 1.8, "py", { yolo: "refrigerator", approach: { x: 8.0, y: -16.8 } }),
      FF("ban_an", "nhaan", "dining", "Bàn ăn", 3.6, -16.6, 3.0, 1.0, 0.75, "ny", { yolo: "dining table", approach: { x: 3.6, y: -15.3 } }),
      FF("giuong_yte", "yte", "bed", "Giường bệnh", 17.5, -4.6, 1.9, 0.9, 0.55, "nx", { yolo: "bed", approach: { x: 15.9, y: -4.6 } }),
      FF("tu_thuoc", "yte", "shelf", "Tủ thuốc", 13.0, -4.0, 0.45, 2.0, 1.8, "px", { approach: { x: 14.1, y: -4.0 } }),
      FF("ban_dieu_khien", "thapdk", "desk", "Bàn điều khiển bay", -15.75, 2.6, 2.4, 0.8, 0.9, "py", { approach: { x: -15.75, y: 3.8 } }),
      FF("giuong1", "dt", "bed", "Giường tầng 1", 2.5, 3.0, 1.9, 0.9, 1.6, "px", { yolo: "bed", approach: { x: 4.1, y: 3.0 } }),
      FF("giuong2", "dt", "bed", "Giường tầng 2", 2.5, 5.6, 1.9, 0.9, 1.6, "px", { yolo: "bed", approach: { x: 4.1, y: 5.6 } }),
      FF("tu_do", "dt", "wardrobe", "Tủ đồ", 7.6, 2.0, 1.2, 0.5, 1.8, "py", { approach: { x: 7.6, y: 3.1 } }),
      FF("gia_sung1", "khoqk", "rack", "Giá súng 1", 13.4, 2.0, 2.8, 0.5, 1.6, "py", { approach: { x: 13.4, y: 3.2 } }),
      FF("gia_sung2", "khoqk", "rack", "Giá súng 2", 16.8, 2.0, 2.8, 0.5, 1.6, "py", { approach: { x: 16.8, y: 3.2 } }),
      FF("hom_dan", "khoqk", "crate", "Hòm đạn", 17.9, 6.6, 0.8, 0.6, 0.6, "nx", { approach: { x: 16.9, y: 6.6 } }),
      V("xe_tang", "z00", "tank", "Xe tăng", -4.6, -14.5, 6.8, 3.4, 2.4, { yolo: "truck", approach: { x: -4.6, y: -11.9 } }),
      V("xe_thiet_giap", "z00", "apc", "Xe thiết giáp", -15.0, -4.5, 6.0, 2.8, 2.3, { yolo: "truck", approach: { x: -15.0, y: -6.9 } }),
      FF("bao_cat", "z00", "sandbag", "Ụ bao cát", -3.2, -2.4, 3.0, 1.0, 0.9, "ny", { approach: { x: -3.2, y: -3.9 } }),
      FF("thap_canh1", "z00", "watchtower", "Tháp canh 1", -18.6, -1.6, 2.2, 2.2, 6, "px", { approach: { x: -16.4, y: -1.6 } }),
      V("truc_thang", "z01", "heli", "Trực thăng", -15.2, 15.2, 6.8, 2.0, 3.0, { yolo: "airplane", approach: { x: -15.2, y: 12.4 } }),
      V("may_bay", "z01", "plane", "Máy bay", -4.8, 15.0, 6.2, 6.4, 2.2, { yolo: "airplane", approach: { x: -4.8, y: 11.0 } }),
      V("xe_xang", "z01", "fueltruck", "Xe nhiên liệu", -4.8, 4.8, 5.2, 2.2, 2.6, { yolo: "truck", approach: { x: -4.8, y: 7.0 } }),
      V("xe_tai_qs", "z11", "mtruck", "Xe tải quân sự", 5.0, 15.0, 6.0, 2.4, 2.8, { yolo: "truck", approach: { x: 5.0, y: 12.7 } }),
      FF("thap_canh2", "z11", "watchtower", "Tháp canh 2", 18.6, 18.6, 2.2, 2.2, 6, "nx", { approach: { x: 16.4, y: 18.6 } }),
      FF("xa_don", "z11", "generic", "Xà đơn", 14.5, 14.0, 2.4, 0.3, 2.2, "ny", { approach: { x: 14.5, y: 12.8 } }),
      FF("cot_co", "z10", "flag", "Cột cờ", 5.0, -5.0, 0.6, 0.6, 9, "py", { approach: { x: 5.0, y: -6.4 } }),
      { id: "cay1", room: "z00", kind: "cyl", model: "tree", label: "Cây", x: -19, y: -9.0, r: 0.7, h: 4 },
      { id: "cay2", room: "z10", kind: "cyl", model: "tree", label: "Cây", x: 19, y: -10.8, r: 0.7, h: 4 },
      { id: "cay3", room: "z11", kind: "cyl", model: "tree", label: "Cây", x: 19, y: 10.8, r: 0.7, h: 4 },
      { id: "cay4", room: "z10", kind: "cyl", model: "tree", label: "Cây", x: 1.2, y: -8.6, r: 0.6, h: 4 },
    ];
    const LEX = [["ban_gac", ["ban truc gac", "ban gac"]], ["ban_chi_huy", ["ban chi huy"]], ["man_hinh", ["man hinh tac chien", "man hinh"]], ["tu_ho_so", ["tu ho so"]],
      ["tu_lanh", ["tu lanh", "tu mat"]], ["ban_an", ["ban an"]], ["giuong_yte", ["giuong benh", "giuong y te"]], ["tu_thuoc", ["tu thuoc"]], ["ban_dieu_khien", ["ban dieu khien"]],
      ["giuong2", ["giuong tang 2", "giuong 2"]], ["giuong1", ["giuong tang 1", "giuong 1", "giuong tang"]], ["tu_do", ["tu do"]], ["gia_sung2", ["gia sung 2"]], ["gia_sung1", ["gia sung 1", "gia sung"]],
      ["hom_dan", ["hom dan"]], ["xe_thiet_giap", ["xe thiet giap", "thiet giap"]], ["xe_tang", ["xe tang"]], ["bao_cat", ["bao cat", "u bao cat"]], ["thap_canh2", ["thap canh 2"]],
      ["thap_canh1", ["thap canh 1", "thap canh"]], ["truc_thang", ["truc thang"]], ["may_bay", ["may bay"]], ["xe_xang", ["xe nhien lieu", "xe xang", "xe bon"]],
      ["xe_tai_qs", ["xe tai quan su", "xe tai"]], ["xa_don", ["xa don"]], ["cot_co", ["cot co"]]];
    return {
      name: "Doanh trại (40 × 40 m)", GPS: true, BAT_PER_M: 0.1, OUTDOOR: true,
      START: { x: -6, y: -7, yaw: 0 }, BOUNDS: { x0: -20, x1: 20, y0: -20, y1: 20 },
      ROOMS, WALLS, DOORS, ROOM_MARKERS: MK, FURNITURE, MOVABLE: [],
      DECOR: [
        { model: "road", x: 0, y: -10, w: 40, d: 3.2 }, { model: "road", x: 0, y: 10, w: 40, d: 3.2 },
        { model: "road", x: -10, y: 0, w: 3.2, d: 40 }, { model: "road", x: 10, y: 0, w: 3.2, d: 40 },
        { model: "helipad", x: -15.2, y: 15.2, w: 8, d: 8 }, { model: "apron", x: -4.8, y: 15.0, w: 8.5, d: 8 },
        { model: "parade", x: 4.5, y: -4.5, w: 6.5, d: 6.5 }, { model: "track", x: 15, y: 14.5, w: 7, d: 7 },
      ],
      MOVERS: {
        linh_tuan: { kind: "mover", model: "person", label: "Lính tuần tra", r: 0.25, speed: 0.9, path: [[-18, -10], [18, -10]], look: { shirt: 0x4B5E3C, pants: 0x3F4F33, hair: 0x1D1A14 } },
        linh_tuan2: { kind: "mover", model: "person", label: "Lính tuần tra", r: 0.25, speed: 0.9, path: [[10, -18], [10, 18]], look: { shirt: 0x4B5E3C, pants: 0x3F4F33, hair: 0x1D1A14 } },
      },
      LABELS, WORDS, LEX,
      UWB: [-19.4, 0, 19.4].flatMap(x => [-19.4, 0, 19.4].map(y => ({ x, y }))),   // 9 mốc UWB trên hàng rào + giữa doanh trại
      STARTS: [{ x: -4.2, y: -7.6, yaw: 0 }, { x: -7.6, y: -5.0, yaw: 0 }, { x: -4.6, y: -5.2, yaw: 0 }],
    };
  })();
  /* Thu nhỏ doanh trại còn 3/4 (40 × 40 → 30 × 30 m): nhân mọi tọa độ và kích thước mặt bằng với K (chiều cao giữ nguyên) */
  (function scaleMap(m, K) {
    const P = p => { if (p && typeof p.x === "number") { p.x *= K; p.y *= K; } };
    const r4 = r => r.forEach((v, i) => r[i] = v * K);
    m.name = "Doanh trại (30 × 30 m)";
    for (const k of Object.keys(m.BOUNDS)) m.BOUNDS[k] *= K;
    for (const R of Object.values(m.ROOMS)) { r4(R.rect); P(R.center); }
    for (const w of m.WALLS) { w.x *= K; w.y *= K; w.hx = Math.max(T, w.hx * K); w.hy = Math.max(T, w.hy * K); if (w.hx === T * K) w.hx = T; }
    for (const d of m.DOORS) { d.x *= K; d.y *= K; d.width *= K; for (const sd of Object.values(d.side)) P(sd); }
    for (const q of m.ROOM_MARKERS) P(q);
    for (const f of m.FURNITURE) { f.x *= K; f.y *= K; if (f.kind === "cyl") f.r *= K; else { f.hx *= K; f.hy *= K; } P(f.approach); }
    for (const d of m.DECOR) { d.x *= K; d.y *= K; d.w *= K; d.d *= K; }
    for (const mv of Object.values(m.MOVERS)) mv.path = mv.path.map(([x, y]) => [x * K, y * K]);
    for (const k of Object.keys(m.LABELS)) m.LABELS[k] = m.LABELS[k].map(v => v * K);
    m.UWB.forEach(P); P(m.START); m.STARTS.forEach(P);
  })(MDT, 0.75);
  const MAPS = { nha3: M3, nha5: M5, kho: MKHO, toanha: MTOA, benhvien: MBV, doanhtrai: MDT };
  let MAPLEX = [], MAPWORDS = [], LABELS = null;
  let KEY, START, BOUNDS, ROOMS, WALLS, DOORS, ROOM_MARKERS, FURNITURE, DECOR, MOVABLE, MOVERS;
  function use(k) {
    const m = MAPS[k] || M3; KEY = MAPS[k] ? k : "nha3";
    ({ START, BOUNDS, ROOMS, WALLS, DOORS, ROOM_MARKERS, FURNITURE, DECOR, MOVABLE, MOVERS } = m);
    MAPLEX = m.LEX || []; MAPWORDS = m.WORDS || []; LABELS = m.LABELS || null;
    return KEY;
  }
  use("nha3");
  const segDist = (px, py, [ax, ay], [bx, by]) => {
    const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(px - ax - t * vx, py - ay - t * vy);
  };
  const ext = o => o.kind === "cyl" ? [o.r, o.r] : [o.hx, o.hy];
  const gap = (a, b) => { const [ax, ay] = ext(a), [bx, by] = ext(b); return Math.max(Math.abs(a.x - b.x) - ax - bx, Math.abs(a.y - b.y) - ay - by); };

  /* Xáo trộn đồ: trả về {id: {x, y, hx, hy, face}} – không chắn cửa, lối đi của người, giữa phòng, chỗ xe đứng */
  function shuffleLayout(seed, start = { x: -1.4, y: -1.0 }) {
    const R = C.rng(seed * 9973 + 1), layout = {};
    const placed = WALLS.map(w => ({ kind: "box", ...w })).concat(FURNITURE.filter(f => !MOVABLE.includes(f.id)));
    const keep = [start].concat(Object.values(ROOMS).map(r => r.center), DOORS.flatMap(d => Object.values(d.side)));
    const paths = Object.values(MOVERS).map(m => m.path);
    for (const id of MOVABLE) {
      const f = FURNITURE.find(x => x.id === id);
      let ok = null;
      for (let k = 0; k < 600 && !ok; k++) {
        const rk = Object.keys(ROOMS)[R.int(0, Object.keys(ROOMS).length - 1)], [a, b, c, d] = ROOMS[rk].rect;
        const face = ["px", "nx", "py", "ny"][R.int(0, 3)];
        const along = o => o === "px" || o === "nx";
        let hx = f.hx, hy = f.hy;
        if (f.kind !== "cyl" && along(face) !== along(f.face)) [hx, hy] = [hy, hx];
        const [ex, ey] = f.kind === "cyl" ? [f.r, f.r] : [hx, hy];
        const x = R.uniform(a + ex + 0.08, b - ex - 0.08), y = R.uniform(c + ey + 0.08, d - ey - 0.08);
        const o = f.kind === "cyl" ? { kind: "cyl", x, y, r: f.r } : { kind: "box", x, y, hx, hy };
        if (placed.some(p => gap(o, p) < (p.hx === T || p.hy === T ? 0.03 : 0.5))) continue;   // sát tường được, cách đồ khác ≥ 0,5 m để còn lối đi
        if (keep.some(p => gap(o, { kind: "cyl", x: p.x, y: p.y, r: 0 }) < 0.55)) continue;
        if (paths.some(pt => pt.some((q, i) => segDist(x, y, q, pt[(i + 1) % pt.length]) < Math.max(ex, ey) + 0.3))) continue;
        ok = { x, y, hx, hy, face, room: rk }; placed.push({ ...o, ...ok });
      }
      if (ok) layout[id] = ok;
    }
    return layout;
  }

  function buildScenario(start = { x: -1.4, y: -1.0, yaw: 0 }, layout = null, movers = []) {
    const furn = FURNITURE.map(f => {
      const o = JSON.parse(JSON.stringify(f));
      if (layout && layout[o.id]) { Object.assign(o, layout[o.id]); delete o.approach; o.moved = true; }
      return o;
    }).filter(o => !o.removed);                    // đồ đã bị xóa khỏi nhà
    const mv = movers.filter(k => MOVERS[k]).map(k => Object.assign(JSON.parse(JSON.stringify(MOVERS[k])), { id: k }))
      .map(m => Object.assign(m, { x: m.path[0][0], y: m.path[0][1], vx: 0, vy: 0, pi: 1 }));
    return {
      house: true, level: 2, seed: 1, bounds: BOUNDS,
      obstacles: WALLS.map(w => Object.assign({ kind: "wall", inner: true }, w)).concat(furn, mv),
      start: Object.assign({}, start), goal: Object.assign({}, start),
    };
  }
  const defaultMemory = () => Object.fromEntries(FURNITURE.filter(f => f.label && f.model !== "chair").map(f => [f.id, f.room]));

  // -------------------------------------------------------- hiểu lệnh
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  const LEXICON = [
    ["lavabo", ["lavabo", "bon rua mat", "chau rua mat"]],
    ["ke_khan", ["ke khan", "tu khan"]],
    ["giuong2", ["giuong 2", "giuong hai", "giuong phong ngu 2"]],
    ["tu_ngu2", ["tu quan ao 2", "tu phong ngu 2"]],
    ["ban_hoc", ["ban hoc"]],
    ["tu_lanh", ["tu lanh", "tu mat", "fridge"]],
    ["tu_quan_ao", ["tu quan ao", "tu do", "tu ao"]],
    ["sofa", ["sofa", "so fa", "ghe dai", "ghe sopha"]],
    ["ban_tra", ["ban tra", "ban nuoc", "ban uong nuoc"]],
    ["tivi", ["tivi", "ti vi", "tv", "man hinh"]],
    ["ghe_banh", ["ghe banh", "ghe don", "ghe tua"]],
    ["ke_sach", ["ke sach", "gia sach", "tu sach"]],
    ["bon_rua", ["bon rua", "chau rua", "voi nuoc", "bon rua bat"]],
    ["bep_nau", ["bep nau", "bep ga", "bep tu", "noi com", "lo nuong"]],
    ["ban_an", ["ban an", "ban com"]],
    ["giuong", ["giuong", "cho ngu", "nem"]],
    ["ban_lam_viec", ["ban lam viec", "ban hoc", "ban may tinh"]],
    ["cay", ["chau cay", "cay canh", "cay xanh", "cai cay", " cay"]],
  ];
  const ROOM_WORDS = [["ngu2", ["phong ngu 2", "phong ngu hai", "phong ngu nho", "phong con"]], ["tam", ["phong tam", "nha tam", "nha ve sinh", "toilet", "wc"]], ["bep", ["nha bep", "phong bep", "bep"]], ["ngu", ["phong ngu"]], ["khach", ["phong khach"]]];

  function parseCommand(text, robotRoom) {
    const t = " " + norm(text) + " ";
    const LEX = MAPLEX.concat(LEXICON).filter(([id]) => id === "cay" ? FURNITURE.some(f => f.id === "cay_khach") : FURNITURE.some(f => f.id === id)), RW = MAPWORDS.concat(ROOM_WORDS).filter(([id]) => ROOMS[id]);
    for (const [id, keys] of LEX) {
      if (!keys.some(k => t.includes(k.startsWith(" ") ? k : k))) continue;
      if (id === "cay") {                          // có 2 chậu cây: ưu tiên phòng được nói tới, rồi phòng đang đứng
        const r = RW.find(([, ks]) => ks.some(k => t.includes(k) && k !== "bep"));
        const room = r ? r[0] : robotRoom === "ngu" ? "ngu" : "khach";
        return { type: "object", id: room === "ngu" ? "cay_ngu" : "cay_khach" };
      }
      return { type: "object", id };
    }
    for (const [id, keys] of RW) if (keys.some(k => t.includes(k))) return { type: "room", id };
    return null;
  }
  const describe = q => !q ? "" : q.type === "room" ? ROOMS[q.id].name : FURNITURE.find(f => f.id === q.id).label;

  // -------------------------------------------------------- tìm đường qua cửa (BFS trên sơ đồ mốc)
  function planRooms(from, to, avoid) {
    if (from === to) return [];
    const prev = { [from]: null }, q = [from];
    while (q.length) {
      const r = q.shift();
      for (const d of DOORS) {
        if (!d.side[r] || (avoid && avoid.has(d.id))) continue;
        const nb = Object.keys(d.side).find(k => k !== r);
        if (nb in prev) continue;
        prev[nb] = { room: r, door: d }; q.push(nb);
        if (nb === to) {
          const legs = []; let cur = to;
          while (prev[cur]) { legs.unshift({ door: prev[cur].door, from: prev[cur].room, to: cur }); cur = prev[cur].room; }
          return legs;
        }
      }
    }
    return null;
  }
  const roomAt = (x, y) => { let best = null, ba = Infinity; for (const k in ROOMS) { const [a, b, c, d] = ROOMS[k].rect; if (x > a && x < b && y > c && y < d && (b - a) * (d - c) < ba) { ba = (b - a) * (d - c); best = k; } } return best || undefined; };   // nhà nằm trong ô sân: lấy vùng nhỏ nhất chứa điểm

  // -------------------------------------------------------- bộ điều phối
  const splitSteps = text => String(text).split(/\s*(?:[,;→]|->|\brồi\b|\bsau đó\b|\btiếp theo\b|\bxong thì\b|\bxong\b)\s*/i).map(x => x.trim()).filter(Boolean);
  const PHASE = { cho: "Đang chờ (bước trong chuỗi lệnh)", quet: "Quay 1 vòng quét lidar",
    dinh_vi: "Tự nhận phòng (quay tìm mốc phòng)",
    tim_moc: "Quay tìm mốc cửa",
    toi_moc: "Lái tới cửa",
    qua_cua: "Đi qua cửa",
    tim_vat: "Quay tìm đồ vật (YOLO)",
    toi_vat: "Lái tới đồ vật",
    ve_giua: "Không thấy, ra giữa phòng tìm lại",
    go_ket: "Bị chắn: quay quét tìm lối",
    lui_ra: "Chạm nhẹ: lùi và quay tránh",
    di_vong: "Đi vòng qua vật chắn",
    quay_mat: "Quay mặt về đồ vật",
    xong: "Đã tới nơi",
    that_bai: "Không tìm được",
    va_cham: "Va chạm",
    rong: "Chờ lệnh",
  };
  const MARKER_RANGE = 6.0, YOLO_RANGE = 5.0, SPIN = 0.55;

  class Navigator {
    constructor() { this.mem = defaultMemory(); this.reset(); }
    forget() { this.mem = defaultMemory(); }
    reset() {
      this.phase = "rong"; this.room = null; this.target = null; this.legs = []; this.leg = 0;
      this.goal = null; this.log = []; this.spun = 0; this.retries = 0; this.stuck = 0; this.best = Infinity;
      this.seen = []; this.timer = 0; this.bumps = 0; this.stack = []; this.queue = []; this.chain = null; this.pauseT = 0;
    }
    say(msg, kind = "info") { this.log.push({ msg, kind, t: this.tNow || 0 }); if (this.log.length > 60) this.log.shift(); }
    /* CHUỖI LỆNH: “tới tủ lạnh rồi vào phòng ngủ, chờ 3 giây, quay về trạm”
       Tách theo: dấu phẩy, “;”, “→”, “rồi”, “sau đó”, “tiếp theo”, “xong”. Mỗi bước là 1 lệnh đơn. */
    command(text, sim, inChain = false) {
      this.bumps = 0;                               // lệnh mới: đếm va chạm lại từ đầu
      if (!inChain) {
        this.cmdText = text;                        // giữ nguyên câu lệnh gốc (để robot làm lại sau khi đi sạc pin)
        const steps = splitSteps(text);
        this.queue = []; this.chain = null;
        if (steps.length > 1) {
          const bad = steps.filter(x => !this.parseStep(x));
          if (bad.length) { this.say(`Chưa hiểu bước “${bad[0]}” trong chuỗi lệnh.`, "bad"); return false; }
          this.chain = { steps, i: 0 }; this.queue = steps.slice(1);
          this.say(`Chuỗi lệnh ${steps.length} bước: ${steps.map((x, k) => `${k + 1}) ${x}`).join(" → ")}`, "ok");
          text = steps[0];
        }
      }
      if (this.chain) this.chain.i = this.chain.steps.length - this.queue.length;
      const w = /^(?:cho|dung|nghi|doi)\s*(\d+(?:[.,]\d+)?)?\s*(?:giay|s)?\b/.exec(norm(text));
      if (w && !parseCommand(text, this.room)) {                     // bước “chờ 3 giây”
        this.waitT = Math.round((parseFloat((w[1] || "2").replace(",", ".")) || 2) * 10);
        this.target = { id: "cho", label: `Chờ ${this.waitT / 10} giây`, isRoom: true, room: this.room };
        this.say(`Bước ${this.chain ? this.chain.i : 1}: chờ ${this.waitT / 10} giây.`); this.set("cho"); return true;
      }
      if (/^(quet|quay mot vong|quay 1 vong|quet lidar)\b/.test(norm(text))) {   // bước “quét”: quay tại chỗ 1 vòng cho lidar/camera nhìn hết phòng
        this.target = { id: "quet", label: "Quét 360°", isRoom: true, room: this.room }; this.timer = 0; this.spun = 0; this.lastYaw = (sim.pose ? sim.pose() : sim).yaw;
        this.say(`${this.chain ? `Bước ${this.chain.i}: ` : ""}quay 1 vòng quét ${this.room && ROOMS[this.room] ? ROOMS[this.room].name.toLowerCase() : "xung quanh"}.`); this.set("quet"); return true;
      }
      if (/\b(ve tram|quay ve|ve cho cu|ve sac|ve nha|ve diem xuat phat)\b/.test(norm(text))) {   // bước “quay về trạm”
        const r = roomAt(START.x, START.y);
        this.target = { id: "tram", room: r, label: "Trạm sạc", approach: { x: START.x, y: START.y }, isRoom: true };
        this.legs = []; this.leg = 0; this.retries = 0; this.seen = []; this.searched = new Set();
        this.say(`${this.chain ? `Bước ${this.chain.i}: ` : ""}quay về <b>trạm sạc</b> (${ROOMS[r].name.toLowerCase()}).`, "ok");
        this.set(this.room ? "plan" : "dinh_vi", sim); return true;
      }
      const q = parseCommand(text, this.room);
      if (!q) { this.say(`Chưa hiểu lệnh “${text}”. Thử: “đi tới tủ lạnh”, “vào phòng ngủ”.`, "bad"); return false; }
      if (q.type === "object") {
        const real = sim.sc.obstacles.find(x => x.id === q.id), o = real || FURNITURE.find(f => f.id === q.id);
        this.target = Object.assign({}, o, { obj: real || null, ghost: !real, room: this.mem[q.id] || o.room });   // ghost: đồ không còn trong nhà
      } else this.target = { id: q.id, room: q.id, label: ROOMS[q.id].name, approach: ROOMS[q.id].center, isRoom: true };
      this.legs = []; this.leg = 0; this.retries = 0; this.seen = []; this.searched = new Set(); this.gpsNear = false; this.viaC = null; this.traps = []; this.side = 0; this.fallbackN = 0; this.avoid = new Set(); this.legStuck = 0; this.nearTried = false;
      this.say(`${this.chain ? `Bước ${this.chain.i}: ` : "Hiểu lệnh: "}tới <b>${this.target.label}</b>` + (q.type === "object" ? ` (theo trí nhớ: ở ${ROOMS[this.target.room].name.toLowerCase()})` : ""), "ok");
      if (this.target.custom) this.say("Tủ quần áo không có trong bộ YOLO chuẩn (COCO) – xe thật cần huấn luyện thêm lớp này.", "warn");
      this.set(this.room ? "plan" : "dinh_vi", sim);
      return true;
    }
    /** Kiểm tra trước (không chạy) – dùng khi lệnh phải truyền qua mạng mới tới robot */
    validate(text) { return splitSteps(text).every(x => this.parseStep(x)); }
    parseStep(x) { const t = norm(x); return !!(parseCommand(x, this.room) || /^(?:cho|dung|nghi|doi|quet|quay mot vong|quay 1 vong)\b/.test(t) || /\b(ve tram|quay ve|ve cho cu|ve sac|ve nha|ve diem xuat phat)\b/.test(t)); }
    set(p, sim) {
      if (p === "plan") return this.plan(sim);
      this.phase = p; this.spun = 0; this.stuck = 0; this.best = Infinity; this.timer = 0;
    }
    plan(sim) {
      const legs = (this.avoid && this.avoid.size && planRooms(this.room, this.target.room, this.avoid)) || planRooms(this.room, this.target.room);   // tránh cửa đã bị chắn nếu còn đường khác
      if (!legs) { this.say("Không có đường tới phòng đó.", "bad"); return this.set("that_bai"); }
      this.legs = legs; this.leg = 0;
      const route = [ROOMS[this.room].name].concat(legs.map(l => `${l.door.name} (mốc ${l.door.marker})`), legs.length ? [ROOMS[this.target.room].name] : []);
      this.say(legs.length ? `Tìm đường: ${route.join(" → ")}` : `Đồ vật ở ngay phòng này.`);
      if (!legs.length && this.target.isRoom && this.target.approach) { this.setGoal(sim, this.target.approach); return this.set("toi_vat"); }
      this.set(legs.length ? "tim_moc" : (this.target.isRoom ? "xong" : "tim_vat"), sim);
    }
    setGoal(sim, p) { this.goal = { x: p.x, y: p.y }; sim.sc.goal.x = p.x; sim.sc.goal.y = p.y; sim.prevGoalDist = sim.goalPolar()[0]; }

    /* Gọi mỗi 0,1 s. brainAct(obs) = bộ não PPO. Trả về hành động [tiến, quay]. */
    act(sim, brainAct) {
      if (sim.done && sim.result === "vacham" && this.phase !== "va_cham") { this.say(`Va chạm với ${sim.hitObstacle?.label || "tường"}.`, "bad"); this.set("va_cham"); }
      const P = sim.pose ? sim.pose() : sim;              // tự định vị (encoder, IMU, lidar, UWB) hoặc vị trí lý tưởng
      const d = this.goal ? Math.hypot(this.goal.x - P.x, this.goal.y - P.y) : Infinity;
      if (this.busy && sim.steps % 4 === 0) { const r = this.observeObjects(sim); if (r) return r; }
      if (sim.bumped && this.phase !== "lui_ra") {          // công tắc chạm kích hoạt
        this.bumps = (this.bumps || 0) + 1;
        this.say(`Chạm nhẹ ${sim.hitObstacle?.label || "tường"} (lần ${this.bumps}) → dừng, lùi 10 cm, quay tránh.`, "warn");
        if (this.bumps > 25) { this.say("Chạm quá nhiều lần, dừng để an toàn.", "bad"); this.set("that_bai"); return [0, 0]; }
        const tb = this.trapAt(P, true, 0.5);
        const o = sim.hitObstacle;                          // điểm chạm = điểm gần nhất trên vật (không lấy tâm vật – vật dài sẽ sai hướng)
        const nx = o ? (o.kind === "cyl" ? o.x : Math.max(o.x - o.hx, Math.min(o.x + o.hx, sim.x))) : sim.x, ny = o ? (o.kind === "cyl" ? o.y : Math.max(o.y - o.hy, Math.min(o.y + o.hy, sim.y))) : sim.y;
        const a = o ? C.wrap(Math.atan2(ny - sim.y, nx - sim.x) - sim.yaw) : 0;
        this.turnDir = a >= 0 ? -1 : 1;                     // vật bên trái thì quay phải và ngược lại
        this.bumpBehind = Math.abs(a) > Math.PI / 2;        // chạm ở phía SAU (đang lùi vào vật): phải tiến ra, không được lùi tiếp
        if (tb.n >= 1.5 && this.phase !== "go_ket" && this.phase !== "di_vong") {   // chạm lặp lại cùng chỗ: lùi–quay nhỏ không đủ → quét 360° tìm lối thoát thật sự
          this.say(`Chạm nhiều lần cùng một chỗ → lùi ra, quét 360° tìm lối thoát.`, "warn");
          this.push(); this.set("go_ket"); this.scan = []; this.gkBack = 0; this.scanGoal = this.goal && { ...this.goal }; return [this.bumpBehind ? 0.5 : -0.5, 0];
        }
        this.push(); this.set("lui_ra");
      }
      const spin = () => { this.spun += Math.abs(sim.w || SPIN * sim.cfg.w_max) / sim.cfg.control_hz; return [0, SPIN]; };
      const drive = tol => {
        if (d < this.best - 0.05) { this.best = d; this.stuck = 0; this.bumpBehind = false; } else this.stuck++;
        if (this.stuck > 60) {
          const tr = this.trapAt(P, true);                  // ghi nhớ điểm kẹt (đếm số lần kẹt tại đây)
          const L0 = this.legs && this.legs[this.leg];
          if (L0 && (this.phase === "toi_moc" || this.phase === "qua_cua") && (this.legStuck = (this.legStuck || 0) + 1) >= 4) {   // tới 1 cửa mà kẹt 4 lần: cửa bị chắn → tìm cửa khác
            this.avoid = this.avoid || new Set(); this.avoid.add(L0.door.id); this.legStuck = 0;
            const alt = planRooms(this.room, this.target.room, this.avoid);
            if (alt) { this.say(`Lối qua ${L0.door.name} bị chắn → đổi sang đường khác (${alt.map(l => l.door.name).join(" → ")}).`, "warn"); this.stack = []; this.plan(sim); return [0, 0]; }
            this.avoid.delete(L0.door.id);
          }
          if (tr.n >= 3 && this.trapFallback(sim, P, tr)) return [0, 0];
          this.say(`Không tiến được (lần ${tr.n} tại chỗ này). Quay một vòng quét siêu âm tìm lối vòng.`, "warn");
          this.push(); this.set("go_ket"); this.scan = []; this.gkBack = 0; this.scanGoal = this.goal && { ...this.goal };
          return [0, 0];
        }
        return brainAct(this.steer(sim.obs, P));
      };
      if (this.phase === "xong" && this.queue && this.queue.length) {   // xong 1 bước → làm bước tiếp theo
        if (++this.pauseT < 10) return [0, 0];                       // dừng 1 s “làm việc” tại chỗ
        this.pauseT = 0; const nx = this.queue.shift();
        if (!this.command(nx, sim, true)) { this.queue = []; this.set("that_bai"); }
        return [0, 0];
      }
      if (this.phase === "xong" && this.chain && !this.queue.length) { this.say(`Hoàn thành cả chuỗi ${this.chain.steps.length} bước.`, "ok"); this.chain = null; }
      switch (this.phase) {
        case "cho": if (--this.waitT <= 0) { this.say("Chờ xong.", "ok"); this.set("xong"); } return [0, 0];
        case "quet": { const y = (sim.pose ? sim.pose() : sim).yaw; this.spun += Math.abs(C.wrap(y - this.lastYaw)); this.lastYaw = y;
          if (this.spun < 2 * Math.PI && ++this.timer < 90) return [0, 0.7]; this.set("xong"); return [0, 0]; }
        case "dinh_vi": {
          if (MAPS[KEY].GPS) { const r = roomAt((sim.pose ? sim.pose() : sim).x, (sim.pose ? sim.pose() : sim).y); if (r) { this.room = r; this.say(`Định vị UWB/GPS → đang ở <b>${ROOMS[r].name}</b>.`, "ok"); this.plan(sim); return [0, 0]; } }
          // mốc phòng dán chếch vào trong phòng nên không đọc được qua cửa từ phòng bên cạnh
          const here = roomAt(sim.x, sim.y);
          const m = ROOM_MARKERS.find(k => k.room === here && sim.sees(k.x, k.y, MARKER_RANGE) && (k.n[0] * (sim.x - k.x) + k.n[1] * (sim.y - k.y)) > 0);
          if (m) { this.room = m.room; this.mark(m.x, m.y); this.say(`Thấy mốc phòng số ${m.marker} → đang ở <b>${ROOMS[m.room].name}</b>.`, "ok"); this.plan(sim); return [0, 0]; }
          if (this.spun > 2.2 * Math.PI) {                  // quay 1 vòng không thấy mốc: dùng vị trí ước lượng (encoder + IMU) thay vì bỏ cuộc
            const Pp = sim.pose ? sim.pose() : sim, r = roomAt(Pp.x, Pp.y);
            if (r) { this.room = r; this.say(`Không thấy mốc phòng → dùng vị trí ước lượng (encoder + con quay): đang ở <b>${ROOMS[r].name}</b>.`, "warn"); this.plan(sim); return [0, 0]; }
            this.say("Không thấy mốc phòng nào.", "bad"); this.set("that_bai"); return [0, 0]; }
          return spin();
        }
        case "tim_moc": {
          const L = this.legs[this.leg], dr = L.door;
          if (dr.open || MAPS[KEY].GPS) {
            const R = ROOMS[L.from], Pp = sim.pose ? sim.pose() : sim, k = "L" + this.leg;   // ngoài trời: đi qua tâm khu trước (đường trục luôn thông) rồi mới tới lối đi
            if (R.outdoor && this.viaC !== k && Math.hypot(R.center.x - Pp.x, R.center.y - Pp.y) > 1.5 && Math.hypot(dr.side[L.from].x - Pp.x, dr.side[L.from].y - Pp.y) > 3) { this.viaC = k; this.push(); this.setGoal(sim, R.center); this.set("ve_giua"); return [0, 0]; }
            this.setGoal(sim, dr.side[L.from]); this.set("toi_moc"); return [0, 0]; }   // ngoài trời: biết tọa độ cổng nhờ UWB/GPS, đi thẳng tới
          if (sim.sees(dr.x, dr.y, MARKER_RANGE)) { this.mark(dr.x, dr.y); this.say(`Thấy mốc số ${dr.marker} (${dr.name}), cách ${Math.hypot(dr.x - sim.x, dr.y - sim.y).toFixed(1).replace(".", ",")} m.`); this.setGoal(sim, dr.side[L.from]); this.set("toi_moc"); return [0, 0]; }
          return this.spinOrRetry(sim, spin);
        }
        case "toi_moc": if (d < 0.25) { this.setGoal(sim, this.legs[this.leg].door.side[this.legs[this.leg].to]); this.set("qua_cua"); } return drive();
        case "qua_cua":
          if (d < 0.25) {
            const L = this.legs[this.leg]; this.room = L.to; this.leg++;
            this.say(`Qua ${L.door.name} → vào <b>${ROOMS[L.to].name}</b>.`, "ok");
            if (this.leg < this.legs.length) this.set("tim_moc");
            else if (this.target.isRoom) { this.setGoal(sim, this.target.approach); this.set("toi_vat"); }
            else { this.retries = 0; this.set("tim_vat"); }   // vào phòng đích: được tìm lại từ đầu
            return [0, 0];
          }
          return drive();
        case "tim_vat": {
          const t = this.target.obj, ap = this.target.approach, Pp = sim.pose ? sim.pose() : sim;
          const Rr = ROOMS[this.room];
          if (MAPS[KEY].GPS && ap && !this.gpsNear && Rr && Rr.outdoor && this.viaC !== "T" + this.room && Math.hypot(Rr.center.x - Pp.x, Rr.center.y - Pp.y) > 1.5 && Math.hypot(ap.x - Pp.x, ap.y - Pp.y) > 3) { this.viaC = "T" + this.room; this.push(); this.setGoal(sim, Rr.center); this.set("ve_giua"); return [0, 0]; }
          if (MAPS[KEY].GPS && ap && !this.gpsNear && Math.hypot(ap.x - Pp.x, ap.y - Pp.y) > 2) { this.gpsNear = true; this.push(); this.setGoal(sim, ap); this.set("ve_giua"); return [0, 0]; }   // vùng rộng: tới chỗ nhớ rồi mới nhìn
          if (t && sim.sees(t.x, t.y, YOLO_RANGE)) { this.found(sim, t); return [0, 0]; }
          return this.spinOrRetry(sim, spin);
        }
        case "toi_vat":
          if (d < 0.22) {
            if (this.target.isRoom) { this.say(`Đã vào giữa ${this.target.label.toLowerCase()}.`, "ok"); this.set("xong"); return [0, 0]; }
            this.set("quay_mat"); return [0, 0];
          }
          return drive();
        case "quay_mat": {
          const T = this.target.obj || this.target;
          const a = C.wrap(Math.atan2(T.y - sim.y, T.x - sim.x) - sim.yaw);
          if (Math.abs(a) < 0.15 || ++this.timer > 60) { this.say(`Đã tới <b>${this.target.label}</b>. Nhiệm vụ hoàn thành.`, "ok"); this.set("xong"); return [0, 0]; }
          return [0, Math.sign(a) * Math.min(0.6, Math.abs(a))];
        }
        case "ve_giua": {                                   // tới điểm trung gian (giữa phòng / chỗ nhớ). QUY TẮC THOÁT VÒNG LẶP: cùng một điểm mà
          const gk = this.goal ? this.goal.x.toFixed(1) + "," + this.goal.y.toFixed(1) : "";   // 25 s (cả lúc gỡ kẹt, đi vòng) vẫn chưa tới → coi như tới, đi tiếp
          if (gk !== this.vgKey) { this.vgKey = gk; this.vgT = 0; }
          const rr = roomAt(P.x, P.y);                      // điểm giữa nằm ở phòng khác với phòng xe ĐANG thật sự đứng (nhớ nhầm phòng) → định vị lại, không lao vào tường
          if (rr && this.room && rr !== this.room && roomAt(this.goal.x, this.goal.y) !== rr) { if ((this.wrongRoomT = (this.wrongRoomT || 0) + 1 / sim.cfg.control_hz) > 2) {
            this.wrongRoomT = 0; this.vgKey = null; this.say(`Nhận ra đang ở ${ROOMS[rr].name.toLowerCase()}, không phải ${ROOMS[this.room].name.toLowerCase()} → cập nhật vị trí, lập lại đường đi.`, "warn");
            this.stack = []; this.room = rr; this.legs = []; this.set("plan", sim); return [0, 0]; } } else this.wrongRoomT = 0;
          if (d < 0.3 || (d < 1.2 && (this.vgT += 1 / sim.cfg.control_hz) > 12) || this.vgT > 25) {
            if (d >= 0.3) this.say(`Không tới được điểm giữa (vướng vật cản, còn ${d.toFixed(1)} m) → bỏ qua, đi tiếp từ chỗ đang đứng.`, "warn");
            this.vgKey = null; this.pop(sim); return [0, 0]; }
          this.vgT += d < 1.2 ? 0 : 1 / sim.cfg.control_hz; return drive(); }
        case "go_ket": {                                    // quay 360°, ghi khoảng trống phía trước theo từng hướng
          if ((this.gkBack = (this.gkBack || 0) + 1) <= 8 && (sim.lastSonar ?? 9) < 0.3 && !this.bumpBehind) return [-0.5, 0];   // đang dí sát vật: lùi ra trước đã, nếu không siêu âm chỉ thấy "tường" ở mọi hướng
          this.scan.push([P.yaw, sim.lastSonar]);
          this.spun += Math.abs(sim.w || 0) / sim.cfg.control_hz;
          if (this.spun < 2 * Math.PI && ++this.timer < 80) return [0, 0.7];
          const g = this.scanGoal || { x: P.x, y: P.y }, ga = Math.atan2(g.y - P.y, g.x - P.x), tr = this.trapAt(P), n = tr ? tr.n : 1;
          let best = null;                                  // chọn hướng: đủ thoáng, gần hướng đích, tránh hướng về điểm kẹt cũ,
          for (const [yaw, free] of this.scan) {            // kẹt lặp lại thì GIỮ một phía (không đổi trái/phải liên tục – nguyên nhân lắc qua lắc lại)
            const off = C.wrap(yaw - ga);
            if (Math.abs(off) > (n >= 2 ? 2.7 : 1.9) || free < 0.45) continue;
            let sc = Math.min(free, 2) * (1.2 + Math.cos(off) / n);
            if (this.side && n >= 2 && Math.sign(off) !== this.side) sc *= 0.35;
            for (const q of this.traps) { const b = Math.atan2(q.y - P.y, q.x - P.x), dd = Math.hypot(q.x - P.x, q.y - P.y); if (dd > 0.15) sc -= 0.5 * q.n * Math.max(0, Math.cos(yaw - b)) / Math.max(0.4, dd); }
            if (!best || sc > best.sc) best = { yaw, free, sc, off };
          }
          if (!best) { const tr2 = this.trapAt(P, true); this.pop(sim); if (!this.trapFallback(sim, P, tr2)) this.stuck = 0; return [0, 0]; }
          this.side = Math.sign(best.off) || this.side || 1;
          const L = Math.min(best.free - 0.3, 0.9 + 0.45 * (n - 1), 2.2);
          this.say(`Chọn lối vòng lệch ${Math.round(best.off * 180 / Math.PI)}° so với hướng đích, đi ${L.toFixed(1).replace(".", ",")} m${n >= 2 ? " (giữ phía " + (this.side > 0 ? "trái" : "phải") + ")" : ""}.`);
          this.setGoal(sim, { x: P.x + L * Math.cos(best.yaw), y: P.y + L * Math.sin(best.yaw) });
          this.vong = { yaw: best.yaw, x: P.x, y: P.y, L, ok: false };
          this.set("di_vong"); return [0, 0];
        }
        case "di_vong": {                                   // tự lái (không qua bộ não): xoay đúng hướng thoáng rồi chạy thẳng.
          const v = this.vong, e = C.wrap(v.yaw - P.yaw), went = Math.hypot(P.x - v.x, P.y - v.y);   // trước đây giao cho bộ não → bộ não thấy vật sát mũi,
          const end = () => { this.pop(sim); this.stuck = 0; this.best = Infinity; return [0, 0]; };      // lớp an toàn cấm tiến, bộ não không dám lùi → đứng im mãi
          if (++this.timer > 90) return end();
          if (!v.ok) { if (Math.abs(e) > 0.18 && this.timer < 45) return [0, Math.max(-0.9, Math.min(0.9, 2 * e))]; v.ok = true; }
          if (went < 0.05 && (sim.lastSonar ?? 9) < 0.25 && !this.bumpBehind && (v.back = (v.back || 0) + 1) < 10) return [-0.5, 0];   // mũi vẫn sát vật: lùi thêm rồi mới chạy
          if (went >= v.L || (sim.lastSonar ?? 9) < 0.22) return end();
          return [0.6, Math.max(-1, Math.min(1, 1.5 * e))];
        }
        case "lui_ra": { const t = ++this.timer; if (t > 9) { this.pop(sim); return [0, 0]; } return t <= 4 ? [this.bumpBehind ? 0.6 : -0.6, 0] : [0, 0.9 * this.turnDir]; }
        default: return [0, 0];
      }
    }
    /* ---- Trí nhớ điểm kẹt (giống lớp gỡ kẹt ở sân 5 cấp) ---- */
    trapAt(P, add, w = 1) {
      this.traps = this.traps || []; let t = this.traps.find(q => Math.hypot(q.x - P.x, q.y - P.y) < 0.6);
      if (add) { if (t) t.n += w; else { t = { x: P.x, y: P.y, n: w }; this.traps.push(t); } }
      return t;
    }
    /** hướng tới đích đưa vào bộ não bị đẩy lệch khỏi các điểm đã kẹt (trường thế ảo) → không lao lại vào góc cũ */
    steer(obs, P) {
      if (!this.traps || !this.traps.length || !this.goal) return obs;
      const ga = Math.atan2(this.goal.y - P.y, this.goal.x - P.x); let vx = Math.cos(ga), vy = Math.sin(ga);
      for (const q of this.traps) { const dx = P.x - q.x, dy = P.y - q.y, dd = Math.hypot(dx, dy); if (dd > 0.02 && dd < 1.4) { const f = 0.3 * q.n / (dd * dd); vx += f * dx / dd; vy += f * dy / dd; } }
      const a = C.wrap(Math.atan2(vy, vx) - P.yaw), o = Array.from(obs); o[5] = Math.sin(a); o[6] = Math.cos(a); return o;
    }
    /** kẹt ≥ 3 lần cùng chỗ: bỏ đường thẳng, đi về điểm chắc chắn thông (tâm phòng / cửa vừa qua) rồi thử lại từ đó */
    trapFallback(sim, P, tr) {
      const R = this.room && ROOMS[this.room]; if (!R || this.phase === "ve_giua" || (this.stack || []).some(z => (z.phase || z) === "ve_giua")) return false;
      const c = R.center || { x: (R.rect[0] + R.rect[1]) / 2, y: (R.rect[2] + R.rect[3]) / 2 };
      if (Math.hypot(c.x - P.x, c.y - P.y) < 0.8 || (this.fallbackN = (this.fallbackN || 0) + 1) > 4) return false;
      tr.n = 1.5; this.stuck = 0; this.best = Infinity;
      this.say(`Kẹt lặp lại ở cùng một chỗ → về giữa ${R.name.toLowerCase()} (chỗ thoáng) rồi tìm đường khác.`, "warn");
      this.push(); this.setGoal(sim, c); this.set("ve_giua"); return true;
    }
    spinOrRetry(sim, spin) {
      if (this.spun <= 2.1 * Math.PI) return spin();
      if (this.retries++ < (this.phase === "tim_vat" ? 1 : 2)) {
        const c = ROOMS[this.room].center;
        this.say("Quay một vòng chưa thấy (bị che). Ra giữa phòng rồi tìm lại.", "warn");
        this.push(); this.setGoal(sim, c); this.set("ve_giua"); return [0, 0];
      }
      const ap = this.target.approach;
      if (this.phase === "tim_vat" && !this.target.isRoom && ap && !this.nearTried && roomAt(ap.x, ap.y) === this.room) {   // còn nhớ chỗ đặt đồ: tới tận chỗ đó nhìn lại (vật bị che khi đứng giữa phòng)
        this.nearTried = true; this.say(`Tới gần chỗ nhớ đặt <b>${this.target.label}</b> để nhìn lại.`, "warn");
        this.push(); this.setGoal(sim, ap); this.set("ve_giua"); return [0, 0];
      }
      if (this.phase === "tim_vat" && !this.target.isRoom) {          // đồ có thể đã bị dời: đi tìm phòng khác
        this.searched.add(this.room);
        const left = Object.keys(ROOMS).filter(r => !this.searched.has(r))
          .sort((a, b) => (planRooms(this.room, a) || []).length - (planRooms(this.room, b) || []).length);
        if (left.length) {
          this.say(`Không thấy <b>${this.target.label}</b> ở ${ROOMS[this.room].name.toLowerCase()} – có thể đã bị dời chỗ. Đi tìm ở <b>${ROOMS[left[0]].name}</b>.`, "warn");
          this.target.room = left[0]; this.retries = 0; this.gpsNear = true; this.plan(sim); return [0, 0];
        }
        this.say(`Đã tìm khắp ${Object.keys(ROOMS).length} phòng vẫn không thấy ${this.target.label}. Dừng và báo người dùng.`, "bad"); this.set("that_bai"); return [0, 0];
      }
      this.say("Đã tìm 3 lần vẫn không thấy. Dừng và báo người dùng.", "bad"); this.set("that_bai"); return [0, 0];
    }
    /* Thấy đồ vật cần tới: ghi nhớ phòng, tính điểm đứng trước đồ vật */
    found(sim, t) {
      this.mark(t.x, t.y);
      this.say(`YOLO nhận ra <b>${t.label}</b>${t.yolo ? ` (lớp “${t.yolo}”)` : ""}, cách ${Math.max(0, Math.hypot(t.x - sim.x, t.y - sim.y) - 0.3).toFixed(1).replace(".", ",")} m.`, "ok");
      this.remember(t);
      this.setGoal(sim, t.approach || this.approachPoint(sim, t)); this.set("toi_vat");
    }
    remember(o) {
      const r = roomAt(o.x, o.y); if (!r || !o.id) return;
      if (this.mem[o.id] !== r) { this.say(`Ghi nhớ: <b>${o.label}</b> giờ ở <b>${ROOMS[r].name}</b> (trước nhớ ở ${ROOMS[this.mem[o.id]]?.name.toLowerCase() || "?"}).`, "ok"); this.mem[o.id] = r; }
    }
    /* Vừa đi vừa nhìn: cập nhật trí nhớ; nếu thấy đúng đồ vật cần tìm ở chỗ khác thì đổi đường */
    observeObjects(sim) {
      for (const o of sim.sc.obstacles) {
        if (!o.id || !o.label || o.model === "chair" || o.kind === "mover" || o.kind === "wall") continue;
        if (!sim.sees(o.x, o.y, YOLO_RANGE)) continue;
        this.remember(o);
        const t = this.target;
        if (t && !t.isRoom && o.id === t.id && ["dinh_vi", "tim_moc", "toi_moc"].includes(this.phase) && this.room) {
          const r = roomAt(o.x, o.y);
          if (r === this.room) { this.say(`Thấy ngay <b>${o.label}</b> trong phòng này, đi thẳng tới.`, "ok"); this.found(sim, o); return [0, 0]; }
          if (r !== t.room) { t.room = r; this.say(`Thấy <b>${o.label}</b> qua cửa, ở ${ROOMS[r].name.toLowerCase()} – đổi đường.`, "ok"); this.plan(sim); return [0, 0]; }
        }
      }
      return null;
    }
    /* Điểm robot đứng trước đồ vật: phía gần robot, trống, cùng phòng với đồ vật */
    approachPoint(sim, o) {
      const room = roomAt(o.x, o.y), base = Math.atan2(sim.y - o.y, sim.x - o.x);
      const clear = p => sim.allObstacles().every(q => q === o || q.kind === "mover" || gap({ kind: "cyl", x: p.x, y: p.y, r: 0 }, q) > 0.2);
      for (const off of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.8, -1.8, 2.3, -2.3, 3.1]) {
        const a = base + off, ux = Math.cos(a), uy = Math.sin(a);
        const e = o.kind === "cyl" ? o.r : Math.abs(ux) * o.hx + Math.abs(uy) * o.hy, p = { x: o.x + ux * (e + 0.33), y: o.y + uy * (e + 0.33) };
        if (roomAt(p.x, p.y) === room && clear(p)) return p;
      }
      return { x: o.x + Math.cos(base) * 0.6, y: o.y + Math.sin(base) * 0.6 };
    }
    /* Ngăn xếp pha: hành vi phụ (lùi tránh, gỡ kẹt, ra giữa phòng) xong thì quay lại việc đang làm */
    push() { (this.stack = this.stack || []).push({ phase: this.phase, goal: this.goal && { ...this.goal } }); }
    pop(sim) {
      const top = (this.stack || []).pop();
      if (!top) return this.set("rong");
      if (top.goal) this.setGoal(sim, top.goal);
      this.set(top.phase);
    }
    mark(x, y) { this.seen.push({ x, y, t: Date.now() }); if (this.seen.length > 8) this.seen.shift(); }
    get busy() { return !["rong", "xong", "that_bai", "va_cham"].includes(this.phase) || (this.phase === "xong" && !!(this.queue && this.queue.length)) || (this.phase === "xong" && !!this.chain); }
  }

  return {
    get KEY() { return KEY; }, get START() { return START; }, get BOUNDS() { return BOUNDS; }, get ROOMS() { return ROOMS; }, get WALLS() { return WALLS; },
    get DOORS() { return DOORS; }, get ROOM_MARKERS() { return ROOM_MARKERS; }, get FURNITURE() { return FURNITURE; }, get DECOR() { return DECOR; },
    get MOVABLE() { return MOVABLE; }, get LABELS() { return LABELS; }, get GPS() { return !!MAPS[KEY].GPS; }, get UWB() { return MAPS[KEY].UWB || []; }, get MAPDEF() { return MAPS[KEY]; }, get MOVERS() { return MOVERS; }, MAPS, use, PHASE, buildScenario, shuffleLayout, defaultMemory, parseCommand, describe, planRooms, roomAt, norm, Navigator };
});
