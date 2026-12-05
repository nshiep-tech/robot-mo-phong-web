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

  /* ---------------- dữ liệu các hình (chân khớp pi/cau_hinh.py) ---------------- */
  const PI = (y, h, pins, x = 20) => ({ id: "pi", x, y, w: 170, h, k: "pi", ten: "Raspberry Pi 4", phu: "đầu cắm 40 chân", pins: { r: pins } });
  function tb(ben, g) {
    const [a, b, pw, c33, gnd] = ben === "trái" ? ["Chân 29 · GPIO5", "Chân 31 · GPIO6", "Chân 32 · GPIO12", "Chân 1 · 3,3 V", "Chân 9 · GND"] : ["Chân 36 · GPIO16", "Chân 37 · GPIO26", "Chân 33 · GPIO13", "Chân 17 · 3,3 V", "Chân 34 · GND"];
    const stb = "Chân 22 · GPIO25";
    return { w: 700, h: 360, parts: [PI(30, 300, [a, b, pw, stb, c33, gnd]),
      { id: "tb", x: 330, y: 20, w: 140, h: 320, k: "tb", ten: "TB6612 " + ben, phu: "mạch cầu H 2 kênh", pins: { l: ["AIN1", "BIN1", "AIN2", "BIN2", "PWMA", "PWMB", "STBY", "VCC", "GND"], r: ["AO1", "AO2", "BO1", "BO2"] } },
      { id: "m1", x: 545, y: 30, w: 140, h: 120, k: "motor", icon: "motor", ten: "Động cơ trước-" + ben, pins: { l: ["M1", "M2"] } },
      { id: "m2", x: 545, y: 210, w: 140, h: 120, k: "motor", icon: "motor", ten: "Động cơ sau-" + ben, pins: { l: ["M1", "M2"] } }],
      wires: [["pi." + a, "tb.AIN1", "xanh"], ["pi." + a, "tb.BIN1", "xanh"], ["pi." + b, "tb.AIN2", "ngoc"], ["pi." + b, "tb.BIN2", "ngoc"], ["pi." + pw, "tb.PWMA", "tim"], ["pi." + pw, "tb.PWMB", "tim"],
        ["pi." + stb, "tb.STBY", "xam"], ["pi." + c33, "tb.VCC", "cam"], ["pi." + gnd, "tb.GND", "den"], ["tb.AO1", "m1.M1", "nau"], ["tb.AO2", "m1.M2", "nau"], ["tb.BO1", "m2.M1", "nau"], ["tb.BO2", "m2.M2", "nau"]],
      notes: [[20, 352, "VM, GND nguồn của TB6612 đã nối ở bước 2. STBY có trở 10 kΩ xuống GND.", C.xam]] };
  }
  const HINH = {
    nguon: { w: 700, h: 330, parts: [
      { id: "bat", x: 20, y: 110, w: 110, h: 110, k: "bat", icon: "bat", ten: "Pin 3S + BMS", pins: { r: ["P+", "P−"] } },
      { id: "sw", x: 175, y: 25, w: 125, h: 60, k: "sw", ten: "Công tắc", phu: "+ cầu chì 7,5 A", pins: { l: ["VÀO"], r: ["RA"] } },
      { id: "tbL", x: 400, y: 15, w: 120, h: 70, k: "tb", ten: "TB6612 trái", pins: { l: ["VM", "GND"] } },
      { id: "tbR", x: 400, y: 105, w: 120, h: 70, k: "tb", ten: "TB6612 phải", pins: { l: ["VM", "GND"] } },
      { id: "ina", x: 175, y: 235, w: 125, h: 70, k: "mod", ten: "INA219", pins: { l: ["VIN+"], r: ["VIN−"] } },
      { id: "buck", x: 385, y: 215, w: 140, h: 95, k: "buck", ten: "XL4015", phu: "chỉnh ra 5,1 V", pins: { l: ["IN+", "IN−"], r: ["OUT+", "OUT−"] } },
      { id: "pi", x: 575, y: 200, w: 110, h: 110, k: "pi", ten: "Pi 4", pins: { l: ["Chân 2 · 5V", "Chân 6 · GND"] } }],
      wires: [["bat.P+", "sw.VÀO", "do", "18 AWG"], ["sw.RA", "tbL.VM", "do"], ["sw.RA", "tbR.VM", "do"], ["sw.RA", "ina.VIN+", "do"], ["ina.VIN−", "buck.IN+", "do"], ["buck.OUT+", "pi.Chân 2 · 5V", "cam"], ["buck.OUT−", "pi.Chân 6 · GND", "den"],
        ["bat.P−", "tbL.GND", "den"], ["bat.P−", "tbR.GND", "den"], ["bat.P−", "buck.IN−", "den"]] },
    tbL: tb("trái"), tbR: tb("phải"),
    enc: { w: 700, h: 330, parts: [PI(20, 290, ["Chân 11 · GPIO17", "Chân 13 · GPIO27", "Chân 15 · GPIO22", "Chân 16 · GPIO23", "Chân 17 · 3,3 V", "Chân 20 · GND"]),
      { id: "a", x: 500, y: 20, w: 180, h: 135, k: "motor", icon: "motor", ten: "Động cơ trước-trái", pins: { l: ["A", "B", "VCC", "GND"] } },
      { id: "b", x: 500, y: 180, w: 180, h: 135, k: "motor", icon: "motor", ten: "Động cơ trước-phải", pins: { l: ["A", "B", "VCC", "GND"] } }],
      wires: [["pi.Chân 11 · GPIO17", "a.A", "lam"], ["pi.Chân 13 · GPIO27", "a.B", "lam"], ["pi.Chân 15 · GPIO22", "b.A", "lam"], ["pi.Chân 16 · GPIO23", "b.B", "lam"],
        ["pi.Chân 17 · 3,3 V", "a.VCC", "cam"], ["pi.Chân 17 · 3,3 V", "b.VCC", "cam"], ["pi.Chân 20 · GND", "a.GND", "den"], ["pi.Chân 20 · GND", "b.GND", "den"]] },
    i2c: { w: 700, h: 300, parts: [PI(30, 250, ["Chân 1 · 3,3 V", "Chân 3 · SDA", "Chân 5 · SCL", "Chân 14 · GND"]),
      { id: "mpu", x: 500, y: 20, w: 170, h: 120, k: "mod", ten: "MPU6050", phu: "địa chỉ 0x68", pins: { l: ["VCC", "GND", "SCL", "SDA"] } },
      { id: "ina", x: 500, y: 165, w: 170, h: 120, k: "mod", ten: "INA219", phu: "địa chỉ 0x40", pins: { l: ["VCC", "GND", "SCL", "SDA"] } }],
      wires: [["pi.Chân 1 · 3,3 V", "mpu.VCC", "cam"], ["pi.Chân 1 · 3,3 V", "ina.VCC", "cam"], ["pi.Chân 14 · GND", "mpu.GND", "den"], ["pi.Chân 14 · GND", "ina.GND", "den"],
        ["pi.Chân 5 · SCL", "mpu.SCL", "vang"], ["pi.Chân 5 · SCL", "ina.SCL", "vang"], ["pi.Chân 3 · SDA", "mpu.SDA", "xanh"], ["pi.Chân 3 · SDA", "ina.SDA", "xanh"]] },
    sonar: { w: 700, h: 340, parts: [PI(20, 300, ["Chân 4 · 5V", "Chân 18 · GPIO24", "Chân 12 · GPIO18", "Chân 40 · GPIO21", "Chân 39 · GND"]),
      { id: "s", x: 500, y: 15, w: 180, h: 130, k: "mod", icon: "sonar", ten: "HC-SR04", pins: { l: ["VCC", "Trig", "Echo", "GND"] } },
      { id: "r1", x: 300, y: 165, w: 110, h: 55, k: "res", icon: "res", ten: "R1 1 kΩ", pins: { l: ["1"], r: ["2"] } },
      { id: "r2", x: 300, y: 245, w: 110, h: 55, k: "res", icon: "res", ten: "R2 2 kΩ", pins: { l: ["1"], r: ["2"] } },
      { id: "bp", x: 500, y: 215, w: 180, h: 105, k: "sw", ten: "Công tắc cản trước", phu: "chạm là đóng", pins: { l: ["C", "NO"] } }],
      wires: [["pi.Chân 4 · 5V", "s.VCC", "cam"], ["pi.Chân 18 · GPIO24", "s.Trig", "xanh"], ["s.Echo", "r1.2", "tim", "Echo 5 V"], ["r1.1", "pi.Chân 12 · GPIO18", "tim", "3,3 V"], ["r1.1", "r2.1", "tim"], ["r2.2", "s.GND", "den"], ["pi.Chân 39 · GND", "s.GND", "den"],
        ["pi.Chân 40 · GPIO21", "bp.C", "hong"], ["bp.NO", "s.GND", "den"]],
      notes: [[210, 330, "R1–R2 hạ Echo 5 V xuống 3,3 V để không hỏng chân Pi.", C.tim]] },
    lidar: { w: 700, h: 300, parts: [PI(30, 250, ["Chân 4 · 5V", "Chân 10 · GPIO15 (RXD)", "Chân 6 · GND"]),
      { id: "l", x: 470, y: 30, w: 210, h: 240, k: "lidar", icon: "lidar", ten: "Lidar LD06", phu: "360°, 12 m, 10 Hz", pins: { l: ["P5V", "Tx", "GND", "PWM"] } }],
      wires: [["pi.Chân 4 · 5V", "l.P5V", "cam"], ["l.Tx", "pi.Chân 10 · GPIO15 (RXD)", "lam", "230400 baud"], ["pi.Chân 6 · GND", "l.GND", "den"], ["l.PWM", "l.GND", "den"]],
      notes: [[20, 292, "PWM nối GND: lidar tự giữ tốc độ quay 10 vòng/s. Lidar chỉ gửi dữ liệu nên chỉ cần 1 dây Tx.", C.xam]] },
    uwb: { w: 700, h: 360, parts: [PI(20, 320, ["Chân 17 · 3,3 V", "Chân 19 · GPIO10 MOSI", "Chân 21 · GPIO9 MISO", "Chân 23 · GPIO11 SCK", "Chân 24 · GPIO8 CS", "Chân 26 · GPIO7 IRQ", "Chân 7 · GPIO4 RST", "Chân 25 · GND"]),
      { id: "u", x: 480, y: 30, w: 200, h: 300, k: "uwb", ten: "UWB DWM3000", phu: "đo khoảng cách ±5–10 cm", pins: { l: ["VCC", "MOSI", "MISO", "SCK", "CS", "IRQ", "RST", "GND"] } }],
      wires: [["pi.Chân 17 · 3,3 V", "u.VCC", "cam"], ["pi.Chân 19 · GPIO10 MOSI", "u.MOSI", "xanh"], ["pi.Chân 21 · GPIO9 MISO", "u.MISO", "lam"], ["pi.Chân 23 · GPIO11 SCK", "u.SCK", "vang"], ["pi.Chân 24 · GPIO8 CS", "u.CS", "tim"],
        ["pi.Chân 26 · GPIO7 IRQ", "u.IRQ", "hong"], ["pi.Chân 7 · GPIO4 RST", "u.RST", "xam"], ["pi.Chân 25 · GND", "u.GND", "den"]] },
    cam: { w: 700, h: 230, parts: [{ id: "pi", x: 20, y: 30, w: 220, h: 170, k: "pi", ten: "Raspberry Pi 4", phu: "cổng CSI (giữa HDMI và jack 3,5 mm)", pins: { r: ["CSI"] } },
      { id: "c", x: 480, y: 30, w: 200, h: 170, k: "cam", icon: "cam", ten: "Camera Module v2", phu: "góc ngang 62°", pins: { l: ["Cáp dẹt"] } }],
      wires: [["pi.CSI", "c.Cáp dẹt", "#9AA3AF", "cáp dẹt 15 chân"]],
      notes: [[20, 222, "Kéo lẫy cổng CSI lên, cắm cáp: mặt chân kim loại hướng về phía cổng HDMI, ấn lẫy xuống.", C.xam]] },
  };

  /* bản đồ 40 chân: chân nào dùng cho việc gì */
  const DUNG = { 1: ["3,3 V", "cam"], 2: ["5V vào", "do"], 3: ["SDA", "xanh"], 4: ["5V ra", "do"], 5: ["SCL", "vang"], 6: ["GND", "den"], 7: ["UWB RST", "xam"], 9: ["GND", "den"], 10: ["Lidar Tx", "lam"],
    11: ["Enc TT A", "lam"], 12: ["Echo", "tim"], 13: ["Enc TT B", "lam"], 14: ["GND", "den"], 15: ["Enc TP A", "lam"], 16: ["Enc TP B", "lam"], 17: ["3,3 V", "cam"], 18: ["Trig", "xanh"],
    19: ["UWB MOSI", "xanh"], 20: ["GND", "den"], 21: ["UWB MISO", "lam"], 22: ["STBY", "xam"], 23: ["UWB SCK", "vang"], 24: ["UWB CS", "tim"], 25: ["GND", "den"], 26: ["UWB IRQ", "hong"],
    29: ["Trái IN1", "xanh"], 31: ["Trái IN2", "ngoc"], 32: ["Trái PWM", "tim"], 33: ["Phải PWM", "tim"], 34: ["GND", "den"], 36: ["Phải IN1", "xanh"], 37: ["Phải IN2", "ngoc"], 39: ["GND", "den"], 40: ["Cản", "hong"] };
  function header(host) {
    const W = 640, H = 20 * 26 + 40, svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "dia wide fig", role: "img" });
    el("rect", { width: W, height: H, fill: "#fff" }, svg);
    el("rect", { x: 270, y: 14, width: 100, height: 20 * 26 + 8, rx: 6, fill: "#1F7A3A" }, svg);
    tx(svg, 320, H - 4, "Chân 1 (vuông) nằm ở đầu gần khe thẻ nhớ, xa cổng USB", { "text-anchor": "middle", "font-size": 10, fill: C.xam });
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
