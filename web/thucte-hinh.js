/* =====================================================================
 * Hình minh họa đấu nối cho trang "Thực nghiệm": vẽ linh kiện + dây nối từng chân bằng SVG
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 * Mỗi hình: các linh kiện (khối có chân ở 4 phía) và dây (màu theo chức năng) nối chân → chân.
 * ===================================================================== */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const C = { do: "#D62839", den: "#222831", cam: "#F08000", xanh: "#1E9E4A", lam: "#2266FF", tim: "#7A3EC8", vang: "#D4A800", xam: "#8A94A3", ngoc: "#0E9AA7", hong: "#E0559A", nau: "#8B5A2B" };
  const KIEU = {   // màu bo mạch + hình nhỏ đặc trưng
    pi: { fill: "#1F7A3A", txt: "#fff" }, tb: { fill: "#C8202A", txt: "#fff" }, mod: { fill: "#1F4FA8", txt: "#fff" }, buck: { fill: "#1A5FB4", txt: "#fff" },
    motor: { fill: "#E9EDF2", txt: "#0E1A2B" }, bat: { fill: "#FFF4E0", txt: "#0E1A2B" }, sw: { fill: "#F4F6F9", txt: "#0E1A2B" }, res: { fill: "#F5E6C8", txt: "#0E1A2B" },
    lidar: { fill: "#2B2F36", txt: "#fff" }, cam: { fill: "#14532D", txt: "#fff" }, uwb: { fill: "#4B2A86", txt: "#fff" } };
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const tx = (p, x, y, s, a = {}) => { const t = el("text", Object.assign({ x, y, "font-size": 11, "font-family": "'Be Vietnam Pro',system-ui,sans-serif", fill: "#0E1A2B" }, a), p); t.textContent = s; return t; };

  function icon(g, k, x, y, w, h) {   // hình nhỏ trong thân linh kiện cho dễ nhận ra
    if (k === "motor") { el("rect", { x: x + 10, y: y + h / 2 - 12, width: w - 46, height: 24, rx: 4, fill: "#B9C1CC", stroke: "#7A8594" }, g); el("rect", { x: x + w - 36, y: y + h / 2 - 9, width: 14, height: 18, fill: "#C9A227" }, g); el("circle", { cx: x + w - 14, cy: y + h / 2, r: 10, fill: "#2B2F36" }, g); }
    if (k === "bat") for (let i = 0; i < 3; i++) { el("rect", { x: x + 12, y: y + 30 + i * 16, width: w - 24, height: 12, rx: 6, fill: i % 2 ? "#2B6CB0" : "#D62839" }, g); }
    if (k === "lidar") { el("circle", { cx: x + w / 2, cy: y + h / 2 + 6, r: Math.min(w, h) / 2 - 16, fill: "#444B57", stroke: "#9AA3AF" }, g); el("circle", { cx: x + w / 2, cy: y + h / 2 + 6, r: 8, fill: "#111" }, g); }
    if (k === "cam") { el("circle", { cx: x + w / 2, cy: y + h / 2 + 6, r: 14, fill: "#111", stroke: "#999" }, g); el("circle", { cx: x + w / 2, cy: y + h / 2 + 6, r: 6, fill: "#3A6EA5" }, g); }
    if (k === "sonar") for (const s of [-1, 1]) el("circle", { cx: x + w / 2 + s * 20, cy: y + h / 2 + 4, r: 14, fill: "#D9DDE3", stroke: "#8A94A3", "stroke-width": 2 }, g);
    if (k === "res") { el("rect", { x: x + w / 2 - 18, y: y + h / 2 - 2, width: 36, height: 10, rx: 4, fill: "#E8C98A", stroke: "#A07A30" }, g); }
  }

  /* spec = { w, h, parts:[{id,x,y,w,h,k,ten,phu,icon,pins:{l:[],r:[],t:[],b:[]}}], wires:[[a,b,mau,nhan?]], notes:[[x,y,text,mau]] } */
  function ve(host, spec) {
    const svg = el("svg", { viewBox: `0 0 ${spec.w} ${spec.h}`, class: "dia wide fig", role: "img" });
    el("rect", { width: spec.w, height: spec.h, fill: "#fff" }, svg);
    const wl = el("g", {}, svg), pl = el("g", {}, svg), P = {};
    for (const p of spec.parts) {
      const st = KIEU[p.k] || KIEU.mod, g = el("g", {}, pl);
      el("rect", { x: p.x, y: p.y, width: p.w, height: p.h, rx: 8, fill: st.fill, stroke: "#0E1A2B", "stroke-opacity": .35 }, g);
      tx(g, p.x + p.w / 2, p.y + 16, p.ten, { "text-anchor": "middle", "font-weight": 700, "font-size": 12, fill: st.txt });
      if (p.phu) tx(g, p.x + p.w / 2, p.y + 29, p.phu, { "text-anchor": "middle", "font-size": 10, fill: st.txt, opacity: .85 });
      if (p.icon) icon(g, p.icon, p.x, p.y + 20, p.w, p.h - 20);
      for (const side of ["l", "r", "t", "b"]) {
        const L = (p.pins || {})[side]; if (!L) continue;
        L.forEach((n, i) => {
          const v = side === "l" || side === "r", k = (i + 1) / (L.length + 1);
          const x = side === "l" ? p.x : side === "r" ? p.x + p.w : p.x + p.w * k, y = side === "t" ? p.y : side === "b" ? p.y + p.h : p.y + 34 + (p.h - 40) * k;
          P[p.id + "." + n] = { x, y, side };
          el("rect", { x: x - 4, y: y - 4, width: 8, height: 8, rx: 1.5, fill: "#E7C35A", stroke: "#8A6D12" }, g);
          const inner = v ? { x: side === "l" ? x + 8 : x - 8, y: y + 4, "text-anchor": side === "l" ? "start" : "end" } : { x, y: side === "t" ? y + 16 : y - 8, "text-anchor": "middle" };
          tx(g, inner.x, inner.y, n, Object.assign({ "font-size": 10.5, "font-weight": 600, fill: st.txt }, inner));
        });
      }
    }
    const out = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] };
    spec.wires.forEach(([a, b, m, nh], i) => {
      const A = P[a], B = P[b]; if (!A || !B) { console.warn("thiếu chân", a, b); return; }
      const d = 40 + (i % 4) * 10, oa = out[A.side], ob = out[B.side];
      const path = `M${A.x} ${A.y}C${A.x + oa[0] * d} ${A.y + oa[1] * d} ${B.x + ob[0] * d} ${B.y + ob[1] * d} ${B.x} ${B.y}`;
      el("path", { d: path, fill: "none", stroke: "#fff", "stroke-width": 6, "stroke-linecap": "round" }, wl);
      el("path", { d: path, fill: "none", stroke: C[m] || m, "stroke-width": m === "cap" ? 9 : 3, "stroke-linecap": "round" }, wl);
      if (nh) tx(wl, (A.x + B.x) / 2, (A.y + B.y) / 2 - 5, nh, { "text-anchor": "middle", "font-size": 10, fill: C[m] || "#333", "font-weight": 700 });
    });
    for (const [x, y, s, m] of spec.notes || []) tx(svg, x, y, s, { "font-size": 11, fill: m || "#3D4A60" });
    host.appendChild(svg);
  }

  /* ---------------- dữ liệu các hình (chân khớp esp32/include/cau_hinh.h + xe4wd/tai_lieu/so_do_chan.md) ---------------- */
  const ESP = (h, pins, y = 20) => ({ id: "e", x: 20, y, w: 170, h, k: "pi", ten: "ESP32-S3", phu: "DevKitC-1", pins: { r: pins } });
  function dc(ben, tt, ts) {   // một mạch TB6612 cho một bên; tt = [PWM, IN1, IN2] bánh trước, ts = bánh sau
    const t = [...tt, ...ts].map(n => "GPIO " + n), v = ["3V3", "GND"];
    return { w: 700, h: 390, parts: [ESP(350, [...t, ...v]),
      { id: "tb", x: 330, y: 20, w: 140, h: 350, k: "tb", ten: "TB6612 " + ben, phu: "cầu H 2 kênh", pins: { l: ["PWMA", "AIN1", "AIN2", "PWMB", "BIN1", "BIN2", "STBY", "VCC", "GND"], r: ["AO1", "AO2", "BO1", "BO2"] } },
      { id: "m1", x: 545, y: 40, w: 140, h: 120, k: "motor", icon: "motor", ten: "Trước-" + ben, pins: { l: ["M1", "M2"] } },
      { id: "m2", x: 545, y: 230, w: 140, h: 120, k: "motor", icon: "motor", ten: "Sau-" + ben, pins: { l: ["M1", "M2"] } }],
      wires: [["e." + t[0], "tb.PWMA", "tim"], ["e." + t[1], "tb.AIN1", "xanh"], ["e." + t[2], "tb.AIN2", "ngoc"], ["e." + t[3], "tb.PWMB", "hong"], ["e." + t[4], "tb.BIN1", "lam"], ["e." + t[5], "tb.BIN2", "vang"],
        ["e.3V3", "tb.VCC", "cam"], ["e.3V3", "tb.STBY", "cam"], ["e.GND", "tb.GND", "den"], ["tb.AO1", "m1.M1", "nau"], ["tb.AO2", "m1.M2", "nau"], ["tb.BO1", "m2.M1", "nau"], ["tb.BO2", "m2.M2", "nau"]],
      notes: [[20, 385, "Chân VM và GND nguồn của TB6612 nối ở bước 2.", C.xam]] };
  }
  function enc(ben, tr, sau) {
    const t = [...tr, ...sau].map(n => "GPIO " + n);
    return { w: 700, h: 340, parts: [ESP(300, [...t, "3V3", "GND"]),
      { id: "a", x: 500, y: 20, w: 180, h: 135, k: "motor", icon: "motor", ten: "Động cơ trước-" + ben, pins: { l: ["A", "B", "VCC", "GND"] } },
      { id: "b", x: 500, y: 185, w: 180, h: 135, k: "motor", icon: "motor", ten: "Động cơ sau-" + ben, pins: { l: ["A", "B", "VCC", "GND"] } }],
      wires: [["e." + t[0], "a.A", "lam"], ["e." + t[1], "a.B", "ngoc"], ["e." + t[2], "b.A", "tim"], ["e." + t[3], "b.B", "hong"], ["e.3V3", "a.VCC", "cam"], ["e.3V3", "b.VCC", "cam"], ["e.GND", "a.GND", "den"], ["e.GND", "b.GND", "den"]] };
  }
  const i2 = (id, x, y, ten, phu, them) => ({ id, x, y, w: 190, h: 125, k: "mod", ten, phu, pins: { l: ["VCC", "GND", "SCL", "SDA"].concat(them || []) } });
  const bus = id => [["e.3V3", id + ".VCC", "cam"], ["e.GND", id + ".GND", "den"], ["e.GPIO 39 SCL", id + ".SCL", "vang"], ["e.GPIO 38 SDA", id + ".SDA", "xanh"]];
  const I2P = ["3V3", "GPIO 38 SDA", "GPIO 39 SCL", "GND"];
  const tofP = (id, x, y, ten, phu) => ({ id, x, y, w: 190, h: 140, k: "mod", ten, phu, pins: { l: ["VCC", "GND", "SCL", "SDA", "XSHUT"] } });
  const HINH = {
    uart: { w: 700, h: 230, parts: [
      { id: "pi", x: 20, y: 30, w: 200, h: 170, k: "pi", ten: "Raspberry Pi 4", phu: "đầu cắm 40 chân", pins: { r: ["Chân 8 · TX", "Chân 10 · RX", "Chân 6 · GND"] } },
      { id: "e", x: 480, y: 30, w: 200, h: 170, k: "mod", ten: "ESP32-S3", phu: "DevKitC-1", pins: { l: ["GPIO 3 (RX)", "GPIO 12 (TX)", "GND"] } }],
      wires: [["pi.Chân 8 · TX", "e.GPIO 3 (RX)", "xanh", "Pi gửi lệnh"], ["e.GPIO 12 (TX)", "pi.Chân 10 · RX", "lam", "ESP32 báo số đo"], ["pi.Chân 6 · GND", "e.GND", "den"]],
      notes: [[20, 222, "Bắt chéo: TX bên này vào RX bên kia. Cả hai đều 3,3 V, 921 600 baud.", C.xam]] },
    nguon: { w: 700, h: 400, parts: [
      { id: "bat", x: 20, y: 120, w: 110, h: 110, k: "bat", icon: "bat", ten: "Pin 3S + BMS", pins: { r: ["P+", "P−"] } },
      { id: "sw", x: 175, y: 25, w: 125, h: 70, k: "sw", ten: "Cầu chì 7,5 A", phu: "+ công tắc", pins: { l: ["VÀO"], r: ["RA"] } },
      { id: "tbL", x: 400, y: 15, w: 130, h: 75, k: "tb", ten: "TB6612 trái", pins: { l: ["VM", "GND"] } },
      { id: "tbR", x: 400, y: 105, w: 130, h: 75, k: "tb", ten: "TB6612 phải", pins: { l: ["VM", "GND"] } },
      { id: "ina", x: 175, y: 240, w: 125, h: 75, k: "mod", ten: "INA219", phu: "đo pin", pins: { l: ["VIN+"], r: ["VIN−"] } },
      { id: "buck", x: 370, y: 225, w: 140, h: 100, k: "buck", ten: "XL4015", phu: "chỉnh ra 5,1 V", pins: { l: ["IN+", "IN−"], r: ["OUT+", "OUT−"] } },
      { id: "pi", x: 575, y: 190, w: 110, h: 95, k: "pi", ten: "Pi 4", pins: { l: ["5V · 2", "GND · 14"] } },
      { id: "e", x: 575, y: 300, w: 110, h: 90, k: "mod", ten: "ESP32", pins: { l: ["5V", "GND"] } }],
      wires: [["bat.P+", "sw.VÀO", "do", "18 AWG"], ["sw.RA", "tbL.VM", "do"], ["sw.RA", "tbR.VM", "do"], ["sw.RA", "ina.VIN+", "do"], ["ina.VIN−", "buck.IN+", "do"], ["buck.OUT+", "pi.5V · 2", "cam"], ["buck.OUT+", "e.5V", "cam"], ["buck.OUT−", "pi.GND · 14", "den"], ["buck.OUT−", "e.GND", "den"],
        ["bat.P−", "tbL.GND", "den"], ["bat.P−", "tbR.GND", "den"], ["bat.P−", "buck.IN−", "den"]] },
    dcL: dc("trái", [4, 5, 6], [7, 15, 16]), dcR: dc("phải", [17, 18, 8], [9, 10, 11]),
    encL: enc("trái", [13, 14], [21, 47]), encR: enc("phải", [48, 1], [2, 42]),
    tof: { w: 700, h: 640, parts: [ESP(600, ["3V3", "GPIO 38 SDA", "GPIO 39 SCL", "GPIO 40", "GPIO 41", "GPIO 46", "GND"]),
      tofP("a", 490, 15, "ToF trước-trái", "VL53L1X · 0x30"), tofP("b", 490, 170, "ToF trước-phải", "VL53L1X · 0x31"), tofP("c", 490, 325, "ToF sau", "VL53L1X · 0x32"),
      i2("d", 490, 485, "ToF nhìn sàn", "VL53L1X · 0x2A")],
      wires: [...bus("a"), ...bus("b"), ...bus("c"), ...bus("d"), ["e.GPIO 40", "a.XSHUT", "tim"], ["e.GPIO 41", "b.XSHUT", "hong"], ["e.GPIO 46", "c.XSHUT", "ngoc"]],
      notes: [[20, 634, "ToF nhìn sàn không nối XSHUT. Dây XSHUT giúp ESP32 đổi địa chỉ từng cảm biến lúc bật nguồn.", C.xam]] },
    i2c: { w: 700, h: 450, parts: [ESP(400, I2P), i2("m", 490, 15, "BNO085 (IMU)", "0x4A"), i2("n", 490, 160, "INA219", "0x40"), i2("o", 490, 305, "OLED SH1106", "0x3C")],
      wires: [...bus("m"), ...bus("n"), ...bus("o")] },
    led: { w: 700, h: 300, parts: [ESP(260, ["GPIO 0", "GPIO 43", "GPIO 44", "5V", "GND"]),
      { id: "r", x: 280, y: 20, w: 120, h: 60, k: "res", icon: "res", ten: "Trở 330 Ω", pins: { l: ["1"], r: ["2"] } },
      { id: "l", x: 500, y: 15, w: 180, h: 110, k: "mod", ten: "LED WS2812 ×12", pins: { l: ["DIN", "5V", "GND"] } },
      { id: "a", x: 500, y: 140, w: 180, h: 60, k: "sw", ten: "Nút A", pins: { l: ["1", "2"] } },
      { id: "b", x: 500, y: 215, w: 180, h: 60, k: "sw", ten: "Nút B (dừng khẩn)", pins: { l: ["1", "2"] } }],
      wires: [["e.GPIO 0", "r.1", "xanh"], ["r.2", "l.DIN", "xanh"], ["e.5V", "l.5V", "cam"], ["e.GND", "l.GND", "den"], ["e.GPIO 43", "a.1", "tim"], ["e.GND", "a.2", "den"], ["e.GPIO 44", "b.1", "hong"], ["e.GND", "b.2", "den"]] },
    lidar: { w: 700, h: 260, parts: [
      { id: "pi", x: 20, y: 60, w: 150, h: 130, k: "pi", ten: "Raspberry Pi 4", pins: { r: ["Cổng USB"] } },
      { id: "u", x: 250, y: 30, w: 170, h: 190, k: "mod", ten: "CP2102", phu: "USB ↔ UART", pins: { l: ["USB"], r: ["5V", "RXD", "GND"] } },
      { id: "l", x: 500, y: 30, w: 180, h: 190, k: "lidar", icon: "lidar", ten: "Lidar LD06", phu: "360°, 12 m", pins: { l: ["P5V", "Tx", "GND", "PWM"] } }],
      wires: [["pi.Cổng USB", "u.USB", "#9AA3AF"], ["u.5V", "l.P5V", "cam"], ["l.Tx", "u.RXD", "lam", "230400"], ["u.GND", "l.GND", "den"], ["l.PWM", "l.GND", "den"]],
      notes: [[20, 250, "PWM nối GND để lidar tự giữ tốc độ quay. Lidar chỉ gửi dữ liệu nên chỉ cần dây Tx.", C.xam]] },
  };

  /* bản đồ 40 chân Pi: bản hiện tại chỉ dùng vài chân */
  const DUNG = { 2: ["5V vào", "do"], 6: ["GND → ESP32", "den"], 8: ["TX → ESP32 GPIO3", "xanh"], 10: ["RX ← ESP32 GPIO12", "lam"], 14: ["GND nguồn", "den"] };
  function header(host) {
    const W = 640, H = 20 * 26 + 40, svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "dia wide fig", role: "img" });
    el("rect", { width: W, height: H, fill: "#fff" }, svg);
    el("rect", { x: 270, y: 14, width: 100, height: 20 * 26 + 8, rx: 6, fill: "#1F7A3A" }, svg);
    tx(svg, 320, H - 4, "Chân 1 (ô vuông trên bo) ở đầu gần khe thẻ nhớ, xa cổng USB", { "text-anchor": "middle", "font-size": 10, fill: C.xam });
    for (let n = 1; n <= 40; n++) {
      const row = Math.floor((n - 1) / 2), left = n % 2 === 1, x = left ? 295 : 345, y = 30 + row * 26, u = DUNG[n];
      el("circle", { cx: x, cy: y, r: 8, fill: u ? (C[u[1]] || u[1]) : "#DDE3EA", stroke: "#fff", "stroke-width": 1.5 }, svg);
      tx(svg, x, y + 3.5, n, { "text-anchor": "middle", "font-size": 8.5, fill: u ? "#fff" : "#5A6B82", "font-weight": 700 });
      if (u) tx(svg, left ? 262 : 378, y + 4, u[0], { "text-anchor": left ? "end" : "start", "font-size": 11.5, "font-weight": 600, fill: C[u[1]] || "#333" });
    }
    host.appendChild(svg);
  }

  function run() {
    document.querySelectorAll("[data-hinh]").forEach(h => { if (h.firstChild) return; const k = h.dataset.hinh; k === "header" ? header(h) : ve(h, HINH[k]); });
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", run) : run();
})();
