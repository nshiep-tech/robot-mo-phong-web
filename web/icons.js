/* =====================================================================
 * BỘ ICON NÉT MẢNH (tự vẽ, 24×24, nét 1,8) – dùng chung cho giao diện HTML và bản đồ canvas
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 * Ico.svg(tên) → chuỗi <svg>;  Ico.draw(ctx, tên, x, y, cỡ, màu) → vẽ lên canvas;
 * Ico.deco(chuỗi) → thay emoji trong chữ bằng icon (emoji không có trong bảng thì bỏ đi).
 * ===================================================================== */
(function (root) {
  "use strict";
  const O = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;   // đường tròn
  const R = (x, y, w, h, r = 2) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const P = {
    // ---- giao diện
    chat: "M4 5h16v11H9l-5 4z M8 9.5h8 M8 12.5h5",
    book: "M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z M12 5.5V19",
    route: O(6, 18, 2) + O(18, 6, 2) + "M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16",
    home: "M3.5 11 12 4l8.5 7 M6 9.5V20h12V9.5 M10 20v-5.5h4V20",
    brain: R(6, 6, 12, 12, 2.5) + R(9.5, 9.5, 5, 5, 1) + "M9 3v3 M15 3v3 M9 18v3 M15 18v3 M3 9h3 M3 15h3 M18 9h3 M18 15h3",
    target: O(12, 12, 8.5) + O(12, 12, 4.5) + O(12, 12, 1),
    pulse: "M3 12h4l2.5-6 4 12 2.5-6H21",
    bars: "M4 20h16 M7 16v-5 M12 16V6 M17 16v-8",
    pencil: "M4 20l1-4.5L15.5 5a2 2 0 0 1 3 3L8 18.5z M13.5 7l3 3",
    code: "M8.5 7 3.5 12l5 5 M15.5 7l5 5-5 5 M13.5 4.5l-3 15",
    robot: R(5, 8, 14, 11, 3) + "M12 4.5V8 M12 4.5" + O(12, 3.6, 0.9) + O(9.3, 13, 1.1) + O(14.7, 13, 1.1) + "M9.5 16.5h5 M3 12v3 M21 12v3",
    help: O(12, 12, 9) + "M9.5 9.5a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.8 M12 17.2v.3",
    map: "M3.5 6 9 4l6 2 5.5-2v14L15 20l-6-2-5.5 2z M9 4v14 M15 6v14",
    cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9",
    video: R(3, 6.5, 12.5, 11, 2) + "M15.5 10.5 21 7.5v9l-5.5-3",
    eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" + O(12, 12, 3),
    tag: "M3.5 3.5h8l9 9-8 8-9-9z" + O(8, 8, 1.4),
    mic: R(9, 3, 6, 11, 3) + "M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5V21 M8.5 21h7",
    send: "M4 12 20 4l-5 16-3.5-6.5z M11.5 13.5 20 4",
    play: "M7 4.5v15l12.5-7.5z",
    pause: "M7.5 5v14 M16.5 5v14",
    step: "M5.5 5v14l10-7z M18.5 5v14",
    reset: "M4 5v5h5 M4.6 10A8 8 0 1 1 6.3 17.6",
    shuffle: "M3 7h3.5c3 0 4.5 1.5 6 5s3 5 6 5H21 M3 17h3.5c1.5 0 2.6-.4 3.5-1.2 M14 8.2c.9-.8 2-1.2 3.5-1.2H21 M18 4l3 3-3 3 M18 14l3 3-3 3",
    swarm: O(12, 5.5, 2) + O(5, 17.5, 2) + O(19, 17.5, 2) + "M10.8 7.2 6.2 15.8 M13.2 7.2l4.6 8.6 M7 17.5h10",
    antenna: "M12 11v10 M8.5 21h7" + O(12, 9, 1.6) + "M7.8 4.8a6 6 0 0 0 0 8.4 M16.2 4.8a6 6 0 0 1 0 8.4 M5 2.5a9.5 9.5 0 0 0 0 13 M19 2.5a9.5 9.5 0 0 1 0 13",
    signal: "M5 19v-3 M10 19v-7 M15 19V8 M20 19V4",
    alert: "M12 3.5 21.5 20h-19z M12 9.5v5 M12 17.3v.3",
    fail: "M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z M9 9l6 6 M15 9l-6 6",
    nosignal: "M3 3l18 18 M8.5 13a5 5 0 0 1 4-1.2 M5.2 9.7A9.5 9.5 0 0 1 9 7.7 M15.7 9.5a9.6 9.6 0 0 1 3.1 2.2 M12 17.5v.3",
    sparkles: "M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z M18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z",
    wrench: "M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5 M14.5 6.5 17.5 3.5a4 4 0 0 1 3 3l-3 3",
    bolt: "M13 2.5 4.5 13.5H11L10 21.5l8.5-11H12z",
    battery: R(2.5, 7, 17, 10, 2) + "M21.5 10.5v3 M5.5 10v4 M8.5 10v4",
    batlow: R(2.5, 7, 17, 10, 2) + "M21.5 10.5v3 M5.5 10v4",
    plug: "M9 3v5 M15 3v5 M6.5 8h11v3a5.5 5.5 0 0 1-11 0z M12 16.5V21",
    shield: "M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z M8.8 12l2.2 2.2 4.2-4.4",
    trash: "M4 6.5h16 M9.5 6.5V4h5v2.5 M6 6.5l1 13.5h10l1-13.5 M10 10.5v6 M14 10.5v6",
    user: O(12, 7.5, 3.5) + "M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6",
    users: O(9, 8, 3) + "M3 19.5c.8-3.3 3.2-5 6-5s5.2 1.7 6 5 M16 5.2a3 3 0 0 1 0 5.6 M17.5 14.6c1.8.6 3 2.2 3.5 4.9",
    cat: "M5 20v-8.5L4 4.5l4 3h8l4-3-1 7V20z M9 12.5v.3 M15 12.5v.3 M11 16h2",
    pin: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" + O(12, 10, 2.3),
    check: "M4.5 12.5l5 5 10-11",
    x: "M6 6l12 12 M18 6 6 18",
    flag: "M5 21V4 M5 4.5h11l-2 4 2 4H5",
    search: O(10.5, 10.5, 6) + "M15 15l5.5 5.5",
    clock: O(12, 12, 9) + "M12 7v5.5l3.5 2",
    hourglass: "M6.5 3h11 M6.5 21h11 M7.5 3c0 5 9 5 9 9s-9 4-9 9 M16.5 3c0 5-9 5-9 9s9 4 9 9",
    layers: "M12 3.5 21 8l-9 4.5L3 8z M3 12.5l9 4.5 9-4.5 M3 16.5l9 4.5 9-4.5",
    save: "M5 3.5h11.5L20.5 7.5v13h-15.5z M8 3.5v5h7.5v-5 M8 20.5v-6.5h8v6.5",
    upload: "M12 15V4 M7.5 8.5 12 4l4.5 4.5 M4 15v5h16v-5",
    download: "M12 4v11 M7.5 10.5 12 15l4.5-4.5 M4 15v5h16v-5",
    folder: "M3 6.5h6.5l2 2.5H21v10.5H3z",
    link: "M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2 M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2",
    refresh: "M20 5v5h-5 M4 19v-5h5 M19.4 10A8 8 0 0 0 5 8 M4.6 14A8 8 0 0 0 19 16",
    scan: O(12, 12, 2.5) + "M12 3a9 9 0 0 1 9 9 M12 21a9 9 0 0 1-9-9 M3 7V3h4 M21 17v4h-4",
    stuck: "M3 21V3h18v18 M3 13h7v8 M14 3v7h7",
    sos: O(12, 12, 9) + O(12, 12, 4) + "M5.6 5.6l3.6 3.6 M18.4 5.6l-3.6 3.6 M5.6 18.4l3.6-3.6 M18.4 18.4l-3.6-3.6",
    back: "M9 6 3.5 11.5 9 17 M3.5 11.5H15a5.5 5.5 0 0 1 0 11h-2",
    yield: "M20 7H6 M10 3 6 7l4 4 M4 17h14 M14 13l4 4-4 4",
    ant: O(12, 5.5, 2) + R(10, 8.5, 4, 5, 2) + O(12, 17.5, 3) + "M10 10 5 8 M14 10l5-2 M10 12 4.5 13.5 M14 12l5.5 1.5 M10 15.5 5.5 19 M14 15.5l4.5 3.5",
    handshake: "M3 11l4-4 4 2 3-2 4 1.5 3 3.5 M3 11l6 6.5c.8.8 2 .8 2.8 0 M8 14l3.5 3.5 M10.5 12.5l4 4 M13 11l3.5 3.5 M21 12.5l-4.5 4.5",
    megaphone: "M3.5 10v4h3l8 5V5l-8 5z M6.5 14l1.5 6h2.5l-1.5-6 M18 9.5a3.5 3.5 0 0 1 0 5",
    finish: "M5 21V4 M5 4h14v9H5 M9 4v9 M13 4v9 M5 8.5h14",
    info: O(12, 12, 9) + "M12 11v6 M12 7.5v.3",
    speed: "M4.5 17a8.5 8.5 0 1 1 15 0 M12 13l4-4.5 M12 13v.2",
    radio: O(12, 12, 2) + "M7.8 7.8a6 6 0 0 0 0 8.4 M16.2 7.8a6 6 0 0 1 0 8.4 M5 5a10 10 0 0 0 0 14 M19 5a10 10 0 0 1 0 14",
    gear: O(12, 12, 3.2) + "M12 2.5v3 M12 18.5v3 M2.5 12h3 M18.5 12h3 M5.3 5.3l2.1 2.1 M16.6 16.6l2.1 2.1 M5.3 18.7l2.1-2.1 M16.6 7.4l2.1-2.1",
    micro: "M9.5 3h4l-.5 4h-3z M11.5 7v6 M9 13h5 M6 21h12 M10 17h4 M14 9a6 6 0 0 1 1.5 10",
    puzzle: "M5 8h3.5a2 2 0 1 1 4 0H16v3.5a2 2 0 1 1 0 4V19H5v-3.5a2 2 0 1 0 0-4z",
    wall: R(3, 4, 18, 16, 1) + "M3 9.3h18 M3 14.7h18 M9 4v5.3 M15 4v5.3 M12 9.3v5.4 M9 14.7V20 M15 14.7V20",
    hospital: R(4, 4, 16, 16, 2.5) + "M12 8v8 M8 12h8",
    box: "M12 3 20.5 7.5v9L12 21l-8.5-4.5v-9z M3.5 7.5 12 12l8.5-4.5 M12 12v9 M7.8 5.3l8.5 4.5",
    // ---- phòng & đồ vật
    sofa: "M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3 M2.5 12.5a1.5 1.5 0 0 1 3 0V15h13v-2.5a1.5 1.5 0 0 1 3 0V18h-19z M5 18v2 M19 18v2",
    table: "M3 9h18 M5 9v10 M19 9v10 M3 9l2-3h14l2 3",
    tv: R(3, 5, 18, 12, 2) + "M8 20.5h8 M12 17v3.5",
    chair: "M7 3.5v10h10v-10 M7 8h10 M5.5 13.5h13 M7 13.5 6 20.5 M17 13.5l1 7",
    shelf: R(4, 3, 16, 18, 1) + "M4 9h16 M4 15h16 M7 6.5v2.5 M9 6v3 M14 12v3 M8 18v3",
    plant: "M7.5 14.5h9l-1.5 6h-6z M12 14.5V9 M12 10c0-3 2-5 5.5-5 0 3.5-2 5.5-5.5 5 M12 12c0-2.5-1.8-4.5-5-4.5 0 3 1.8 4.5 5 4.5",
    fridge: R(5.5, 2.5, 13, 19, 2) + "M5.5 10h13 M8.5 5.5v2 M8.5 13v3",
    sink: "M3 11h18 M4.5 11a7.5 4.5 0 0 0 15 0 M12 11V5.5a2 2 0 0 1 4 0",
    flame: "M12 21c-4 0-6.5-2.6-6.5-6 0-3.5 3-5.5 3.5-9 2.5 1.5 3.5 3.5 3.5 5.5 1-.8 1.6-2 1.6-3.5 2 1.7 3.4 4 3.4 7 0 3.4-2.5 6-5.5 6z",
    pot: "M3.5 10h17 M5 10v7.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V10 M9 4.5c0 1.5 1 1.5 1 3 M14 4.5c0 1.5 1 1.5 1 3 M2.5 12.5H5 M19 12.5h2.5",
    bed: "M3 18.5V5.5 M3 13h18v5.5 M3 16h18" + R(5, 9.5, 5, 3.5, 1.5) + "M11.5 13V10h7a2.5 2.5 0 0 1 2.5 2.5V13",
    wardrobe: R(4.5, 2.5, 15, 18, 1.5) + "M12 2.5v18 M10 10v2 M14 10v2 M6.5 20.5v1 M17.5 20.5v1",
    desk: R(5, 4, 14, 9, 1.5) + "M9.5 17h5 M12 13v4 M3 20h18",
    drop: "M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z",
    basket: "M3 10h18l-2 10H5z M7.5 10 10 4 M16.5 10 14 4 M8.5 13.5l.5 4 M12 13.5v4 M15.5 13.5l-.5 4",
    door: "M5 21V3.5h11V21 M3 21h15.5 M13 12.5v.3 M16 5l4 1.5V21",
    rack: R(3, 3, 18, 18, 1) + "M3 9h18 M3 15h18" + R(6, 4.8, 4, 3, .5) + R(13, 10.8, 5, 3, .5) + R(7, 16.8, 5, 3, .5),
    forklift: O(7, 18.5, 2) + O(16, 18.5, 2) + "M5 16.5V10h6l2 5.5 M11 10V6H7v4 M18 18.5h3.5 M18 4v14.5",
    panel: R(5, 2.5, 14, 19, 1.5) + "M13 6.5 9.5 12h5L11 17.5",
    clipboard: R(5, 4.5, 14, 17, 2) + R(9, 2.5, 6, 4, 1) + "M8.5 11h7 M8.5 14.5h7 M8.5 18h4",
    extinguisher: R(8, 7.5, 7, 14, 3) + "M11.5 7.5V5 M9 3.5h4.5L17 5 M13.5 3.5 15 6",
    firstaid: R(3, 6.5, 18, 14, 2) + "M9 6.5V4h6v2.5 M12 10.5v6 M9 13.5h6",
    pill: "M4.9 13.4 13.4 4.9a4.2 4.2 0 0 1 5.9 5.9l-8.5 8.5a4.2 4.2 0 0 1-5.9-5.9z M9.1 9.1l5.8 5.8",
    cart: "M3 4h2.5l2.5 12h11l2-8.5H7 M9 20.3v.2 M17 20.3v.2",
    steth: "M6 3.5v5a4.5 4.5 0 0 0 9 0v-5 M10.5 13v2.5a4.5 4.5 0 0 0 9 0V13" + O(19.5, 11, 2),
    files: "M7.5 3.5H15l4 4v13H7.5z M15 3.5v4h4 M4.5 7v14h11",
    walk: O(13, 4.5, 1.8) + "M10 21l2.2-6.5 3 2.5V21 M8 11.5 11.5 8l3 3 3 1 M12.2 14.5 11.5 8",
    bath: "M3 12h18v2.5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z M5.5 12V5.5a2 2 0 0 1 3.8-.9 M7 19.5l-1 1.5 M17 19.5l1 1.5",
    truck: R(2.5, 6, 11, 10, 1) + "M13.5 9.5h4l3.5 3.5v3h-7.5" + O(7, 17.5, 1.8) + O(17, 17.5, 1.8),
    moon: "M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z",
  };
  // emoji → icon (chữ trong nhật ký, trạng thái, nút)
  const EMO = {
    "💬": "chat", "📖": "book", "🧭": "route", "🏠": "home", "🧠": "brain", "🎯": "target", "📈": "pulse", "📊": "bars", "✏": "pencil", "⌨": "code",
    "🤖": "robot", "❓": "help", "🗺": "map", "🧊": "cube", "🎥": "video", "👁": "eye", "🏷": "tag", "🎤": "mic", "➤": "send", "▶": "play", "⏸": "pause",
    "⏭": "step", "↺": "reset", "🎲": "shuffle", "🛰": "swarm", "📡": "antenna", "⚠": "alert", "💥": "fail", "📵": "nosignal", "🔧": "wrench", "✨": "sparkles", "⚡": "bolt",
    "🔋": "battery", "🪫": "batlow", "🔌": "plug", "🛡": "shield", "🗑": "trash", "🚶": "walk", "🐈": "cat", "📍": "pin", "✅": "check", "✓": "check",
    "✗": "x", "✕": "x", "✖": "x", "🏁": "finish", "🔎": "search", "👀": "eye", "⏱": "clock", "⏳": "hourglass", "🪤": "stuck", "🆘": "sos", "↩": "back",
    "↪": "yield", "🐜": "ant", "🤝": "handshake", "📣": "megaphone", "🚨": "alert", "🔗": "link", "🔄": "refresh", "🔁": "refresh", "💾": "save",
    "📥": "download", "📂": "folder", "🧩": "puzzle", "🔬": "micro", "🏎": "speed", "📋": "clipboard", "🧱": "wall", "🏥": "hospital", "📦": "box", "🔀": "shuffle",
    "✋": "user", "🧑": "user", "🍳": "pot", "📷": "video", "🎮": "gear", "✍": "pencil", "🛑": "fail", "🚪": "door", "🛋": "sofa", "☕": "table",
    "📺": "tv", "🪑": "chair", "📚": "shelf", "🪴": "plant", "🚰": "drop", "🔥": "flame", "🍽": "table", "🛏": "bed", "💻": "desk", "😴": "moon",
    "🛁": "bath", "🛌": "bed", "🚚": "truck", "💊": "pill", "🩺": "steth", "🧺": "basket", "🗄": "rack", "🚜": "forklift", "🧯": "extinguisher",
    "🩹": "firstaid", "🛒": "cart", "🗂": "files", "🔵": "info", "⭕": "target", "↔": "yield",
  };
  const SVG = (n, cls) => P[n] ? `<svg class="ico${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>` : "";
  const RE = /(\p{Extended_Pictographic}|[←-⇿■-◿✀-➿⏩-⏺⬀-⯿])️?/gu;
  const KEEP = new Set(["→", "←", "↑", "↓", "▾", "▴", "▲", "▼", "◀", "■", "●", "★", "·"]);
  const hasEmo = v => { RE.lastIndex = 0; let m, r = false; while ((m = RE.exec(v))) if (!KEEP.has(m[1])) { r = true; break; } RE.lastIndex = 0; return r; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const Ico = {
    P, EMO, has: n => !!P[n],
    svg: SVG,
    /** emoji trong chuỗi (đã escape hoặc chữ thuần) → icon SVG; emoji lạ thì bỏ */
    deco(s, isHtml) { const t = isHtml ? String(s) : esc(s); return t.replace(RE, (m, e) => KEEP.has(e) ? e : EMO[e] ? SVG(EMO[e]) : "").replace(/\s{2,}/g, " ").trim(); },
    /** bỏ hết emoji (cho chỗ không vẽ được icon: tiêu đề tab trình duyệt, ô chọn) */
    strip(s) { return String(s).replace(RE, (m, e) => KEEP.has(e) ? e : "").replace(/\s{2,}/g, " ").trim(); },
    /** emoji đầu chuỗi → tên icon */
    lead(s) { const m = /^\s*(\p{Extended_Pictographic}|[←-⇿✀-➿⏩-⏺])️?/u.exec(s); return m ? EMO[m[1]] || null : null; },
    _p2d: {},
    draw(ctx, n, x, y, size, color, lw) {
      if (!P[n] || typeof Path2D === "undefined") return; const p = this._p2d[n] || (this._p2d[n] = new Path2D(P[n]));
      ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
      ctx.strokeStyle = color; ctx.lineWidth = (lw || Math.max(1.4, size / 12)) * 24 / size;   // nét tính theo pixel màn hình
      ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(p); ctx.restore();
    },
    /** đổi emoji trong mọi chữ tĩnh của trang thành icon; theo dõi chữ mới sinh ra (nhật ký, bảng trạng thái) */
    mount(rootEl) {
      const fix = node => {
        if (node.nodeType === 3) { const v = node.nodeValue; if (!hasEmo(v)) return;
          const pe = node.parentNode; if (!pe || /^(SCRIPT|STYLE|TEXTAREA|OPTION|TITLE)$/.test(pe.nodeName)) { if (pe && pe.nodeName === "OPTION") node.nodeValue = Ico.strip(v); return; }
          if (pe.closest && pe.closest("svg")) return;
          const span = document.createElement("span"); span.className = "ict"; span.innerHTML = Ico.deco(v); pe.replaceChild(span, node);
          if (span.childNodes.length === 1 && span.firstChild.nodeType === 3) pe.replaceChild(span.firstChild, span);
          return; }
        if (node.nodeType !== 1 || node.nodeName === "SVG" || node.nodeName === "svg") return;
        if (node.nodeName === "OPTION") { if (hasEmo(node.textContent)) node.textContent = Ico.strip(node.textContent); return; }
        for (const a of ["title", "aria-label", "placeholder", "data-title"]) { const v = node.getAttribute && node.getAttribute(a); if (v && hasEmo(v)) node.setAttribute(a, Ico.strip(v)); }
        for (const c of [...node.childNodes]) fix(c);
      };
      fix(rootEl);
      new MutationObserver(ms => { for (const m of ms) { if (m.type === "characterData") fix(m.target); else for (const n of m.addedNodes) fix(n); if (m.type === "attributes") fix(m.target); } })
        .observe(rootEl, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["title", "data-title"] });
    },
  };
  root.Ico = Ico; if (typeof module === "object" && module.exports) module.exports = Ico;
})(typeof self !== "undefined" ? self : this);
