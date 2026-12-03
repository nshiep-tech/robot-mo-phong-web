/* =====================================================================
 * TAB "THỰC TẾ" – xe 4 bánh địa hình 10 × 20 cm: mô hình 3D tháo lắp (đã hiệu đính so với bản gốc)
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 * Chỉ dựng cảnh 3D khi mở tab (không làm nặng trang). Dùng three.js trong web/vendor/.
 * ===================================================================== */
(function () {
  "use strict";
  let built = false;
  window.ThucTe = { open() { if (!built && window.THREE) { built = true; try { build(); } catch (e) { const w = document.getElementById("ttWrap"); if (w) w.innerHTML = "<p style='padding:16px;font-size:13px'>Trình duyệt không mở được WebGL: " + e.message + "</p>"; } } } };
  window.addEventListener("load", () => window.ThucTe.open());

  function build() {
    const cv = document.getElementById("ttCv"), wrap = document.getElementById("ttWrap"), info = document.getElementById("ttInfo");
    const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0xF2F5F9);
    const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 300); cam.position.set(24, 18, 28);
    const oc = new THREE.OrbitControls(cam, cv); oc.target.set(0, 3, 0); oc.enableDamping = true;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa7b5, 0.9));
    const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(15, 30, 20); scene.add(dl);
    scene.add(new THREE.GridHelper(60, 30, 0xb5c0cc, 0xd5dce5));
    const fit = () => { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    new ResizeObserver(fit).observe(wrap); fit();

    const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2 });
    const box = (g, w, h, l, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), M(c)); m.position.set(x, y, z); g.add(m); return m; };
    const cyl = (g, r, len, c, ax, x = 0, y = 0, z = 0) => { const ge = new THREE.CylinderGeometry(r, r, len, 20); if (ax === "x") ge.rotateZ(Math.PI / 2); if (ax === "z") ge.rotateX(Math.PI / 2); const m = new THREE.Mesh(ge, M(c)); m.position.set(x, y, z); g.add(m); return m; };
    const parts = [], by = {};
    const add = (id, name, txt, g, pos, ex, aY = 0.6) => { g.position.set(...pos); g.userData = { id, name, txt, pos, ex, aY, det: false }; g.traverse(m => { if (m !== g) m.userData.root = g; }); scene.add(g); parts.push(g); by[id] = g; };
    let g;
    g = new THREE.Group(); box(g, 9, 0.3, 17.6, 0x4a505a);
    add("plate", "Tấm khung chính", "Nhôm/mica 9 × 17,6 cm dày 3 mm, cao 4,5 cm so với đất. 4 động cơ bắt bên dưới, bo mạch bắt trên cột M3. Đối xứng qua trục dọc.", g, [0, 4.5, 0], [0, 0, 0]);
    g = new THREE.Group(); box(g, 5.6, 0.25, 12, 0x7a828e);
    add("skid", "Tấm trượt bụng", "Bo cong hai đầu, che pin và dây. Khoảng sáng gầm thực tế ≈ 1,6 cm.", g, [0, 1.75, 0], [0, -5, 0]);
    g = new THREE.Group(); box(g, 5.6, 1.9, 6.6, 0x1e2d4a); for (const x of [-1.85, 0, 1.85]) cyl(g, 0.9, 6.5, 0xd9a441, "z", x, 0, 0);
    add("bat", "Pin 3 × 18650 (3S, 11,1 V)", "ĐÃ SỬA: 3S thay 2S. Cell xả ≥ 10 A, BMS 3S ≥ 10 A, cầu chì 7,5 A. Đúng điện áp động cơ 12 V và đủ chênh áp cho mạch hạ áp kể cả khi pin gần cạn.", g, [0, 3, 0], [0, -3.5, 0], 1.1);
    g = new THREE.Group(); box(g, 5.6, 0.2, 8.5, 0x1f7a3a); box(g, 1.5, 0.25, 1.5, 0xc0c0c0, 0, 0.2, 0.5);
    box(g, 1.4, 1.4, 1.8, 0xbfc4cc, -1.7, 0.8, -3.4); box(g, 1.4, 1.4, 1.8, 0xbfc4cc, 0, 0.8, -3.4); box(g, 1.6, 1.4, 2.1, 0xbfc4cc, 1.9, 0.8, -3.2); box(g, 0.5, 0.9, 5.1, 0x1a1a1a, -2.4, 0.55, 0.2);
    add("pi", "Raspberry Pi 4", "Chạy mã pi/ không cần sửa (điều khiển theo từng BÊN). Cấp 5,1 V qua chân 5V từ mạch hạ áp.", g, [0, 5.1, -0.2], [0, 9, 0], 0.9);
    for (const [id, n, x] of [["tbL", "TB6612 trái", -2.2], ["tbR", "TB6612 phải", 2.2]]) {
      g = new THREE.Group(); box(g, 2, 0.2, 2, 0xc8202a); box(g, 0.8, 0.3, 0.8, 0x111111, 0, 0.25, 0);
      add(id, n + " (2 kênh)", "VM = 11,1 V, VCC = 3,3 V. Hai kênh A, B chạy 2 động cơ cùng bên và NỐI CHUNG tín hiệu (AIN1=BIN1, AIN2=BIN2, PWMA=PWMB). 1,2 A liên tục/kênh – giới hạn PWM 80 %, dừng khi encoder báo kẹt.", g, [x, 4.8, 6.5], [x * 2.2, 6, 3], 0.4);
    }
    g = new THREE.Group(); box(g, 2, 0.15, 1.6, 0x2a52be); box(g, 0.6, 0.2, 0.6, 0x111111, 0, 0.2, 0);
    add("mpu", "MPU6050 (IMU)", "I²C 0x68 (SDA GPIO2, SCL GPIO3), 3,3 V. Đặt gần tâm xe, xa động cơ.", g, [0, 4.8, 5], [0, 4.5, 2], 0.4);
    g = new THREE.Group(); box(g, 2.2, 0.15, 2.2, 0x2a52be); box(g, 1, 0.5, 0.8, 0x3b3b3b, 0, 0.3, 0.3);
    add("ina", "INA219 (đo điện áp pin)", "ĐÃ SỬA: chỉ nằm trên NHÁNH cấp cho mạch hạ áp → Pi (< 2 A). Bản gốc đặt nối tiếp cả dòng động cơ → vượt giới hạn ~3,2 A của module. Điện áp đo được vẫn là điện áp pin → tính % pin.", g, [2.1, 4.8, -6.7], [5, 5, -4], 0.4);
    g = new THREE.Group(); box(g, 2.6, 0.2, 5.0, 0x1a5fb4); cyl(g, 0.7, 0.9, 0x222222, "y", 0, 0.55, 1.0); box(g, 1.2, 0.9, 1.2, 0x888888, 0, 0.5, -1.4);
    add("buck", "Hạ áp XL4015 5 A → 5,1 V", "ĐÃ SỬA: thay LM2596 (thực tế ~2 A, sụt áp ~1,5 V) bằng XL4015 5 A. Chỉnh 5,1 V bằng đồng hồ trước khi cắm Pi.", g, [-1.6, 4.9, -6.5], [-4, 5, -4], 0.7);
    g = new THREE.Group(); box(g, 1.6, 0.8, 1.2, 0x222222); box(g, 0.5, 0.7, 0.5, 0xdd2222, 0, 0.6, 0);
    add("sw", "Công tắc + cầu chì 7,5 A", "Cắt dây + của pin, đặt ở đuôi xe. Cầu chì bảo vệ khi chập hoặc 4 động cơ cùng kẹt.", g, [0, 5, -8.3], [0, 6, -5], 0.8);
    g = new THREE.Group(); box(g, 4.5, 2, 0.2, 0x2a52be); cyl(g, 0.8, 1.1, 0xc0c4cc, "z", -1.2, 0, 0.6); cyl(g, 0.8, 1.1, 0xc0c4cc, "z", 1.2, 0, 0.6);
    add("son", "HC-SR04 (siêu âm)", "5 V. Trig GPIO24, Echo GPIO18 qua chia áp 1 kΩ + 2 kΩ (5 V → 3,3 V). GPIO14/15 để dành cho lidar.", g, [0, 4.9, 9.4], [0, 3, 8], 0.2);
    g = new THREE.Group(); box(g, 6, 0.25, 7, 0x8FB4E3); for (const [x, z] of [[-2.5, -3], [2.5, -3], [-2.5, 3], [2.5, 3]]) cyl(g, 0.15, 3, 0xC9A227, "y", x, -1.5, z);
    add("deck", "Tầng trên (cột 30 mm)", "Tấm mica 6 × 7 cm trên 4 cột đồng 30 mm, nằm trên Pi. Mang lidar và UWB – không vật gì cao hơn mặt quét lidar.", g, [0, 8.6, -0.5], [0, 6, 0]);
    g = new THREE.Group(); box(g, 3.8, 1.6, 3.8, 0x2B2F36); cyl(g, 1.7, 1.6, 0x444B57, "y", 0, 1.6, 0); cyl(g, 0.5, 0.4, 0x111111, "y", 0, 2.5, 0);
    add("lidar", "Lidar LD06", "Khớp lidar 2D trong mô phỏng (60 tia, 6 m – LD06 quét 360°, 12 m, 10 vòng/s). 5 V, Tx → GPIO15 (RXD, chân 10), PWM nối GND. Dùng định vị (so khớp bản đồ) và vẽ bản đồ chung của bầy.", g, [0, 9.6, 0.4], [0, 12, 0], 2.6);
    g = new THREE.Group(); box(g, 2, 0.15, 2.6, 0x4B2A86); box(g, 1.2, 0.5, 1.2, 0xC0C0C0, 0, 0.3, -0.4);
    add("uwb", "UWB DWM3000", "Khớp UWB trong mô phỏng (đo khoảng cách tới mốc và xe đứng yên, ~5 cm). 3,3 V, SPI0: MOSI 10, MISO 9, SCK 11, CS 8, IRQ 7, RST 4.", g, [0, 8.85, -3.1], [0, 10, -5], 0.5);
    g = new THREE.Group(); box(g, 0.5, 3.6, 0.5, 0x22262E, 0, 0, 0); box(g, 2.5, 2.4, 0.4, 0x14532D, 0, 1.8, 0.3); cyl(g, 0.45, 0.5, 0x111111, "z", 0, 1.8, 0.7);
    add("cam", "Camera Module v2", "Khớp camera + YOLO trong mô phỏng (góc nhìn 62°, tầm 3 m). Cáp dẹt vào cổng CSI. Đặt ở mũi, thấp hơn mặt quét lidar.", g, [0, 6.6, 7.6], [0, 6, 6], 2.4);
    g = new THREE.Group(); box(g, 9.4, 1.2, 0.4, 0xE0559A); box(g, 1, 0.8, 0.8, 0x333333, 0, 0, -0.6);
    add("bump", "Cản trước (công tắc chạm)", "Khớp cản trước trong mô phỏng. Công tắc hành trình: C → GPIO21 (chân 40), NO → GND.", g, [0, 3.2, 10.4], [0, 0, 6], 0.4);
    const zs = 5.8, xw = 6.5;   // trục bánh ±5,8 cm (chiều dài cơ sở 11,6 cm); tâm bánh ±6,5 cm → vết bánh 13 cm = wheel_base mô phỏng
    for (const [k, s, z] of [["FL", -1, zs], ["RL", -1, -zs], ["FR", 1, zs], ["RR", 1, -zs]]) {   // 4 góc đối xứng hoàn toàn
      g = new THREE.Group(); box(g, 1.2, 1.0, 1.2, 0xc9a227, s * 1.2, 0, 0); cyl(g, 0.6, 1.6, 0x9aa3ad, "x", -s * 0.2, 0, 0); cyl(g, 0.65, 0.4, 0x222222, "x", -s * 1.2, 0, 0); cyl(g, 0.15, 1.8, 0xdddddd, "x", s * 2.6, 0, 0);
      box(g, 1.6, 0.6, 1.6, 0x9aa3ad, s * 1.2, 0.8, 0);   // gá N20 bắt dưới tấm khung
      add("m" + k, "Động cơ N20 12 V 1:150 + encoder " + k, (k[0] === "F" ? "M1/M2 vào TB6612 của bên đó; encoder (3,3 V, GND, A, B) về GPIO." : "M1/M2 vào TB6612 của bên đó; encoder để trống – mô phỏng chỉ dùng encoder 2 bánh trước.") + " Dài ~3,7 cm nên 2 động cơ đối đầu vừa trong thân, 4 bánh thẳng hàng đối xứng.", g, [s * 2.2, 3.25, z], [s * 3, 0, 0], 1);
      g = new THREE.Group(); cyl(g, 2.75, 2, 0x222222, "x"); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, l = box(g, 2, 0.5, 0.8, 0x3a3a3a, 0, 3.0 * Math.cos(a), 3.0 * Math.sin(a)); l.rotation.x = a; } cyl(g, 1, 2.1, 0xb0b6bf, "x");
      add("w" + k, "Bánh " + k + " Ø 6,5 cm", "Bằng bánh mô phỏng (wheel_radius 3,25 cm). Cao su gai, rộng 2 cm, lỗ trục 3 mm chữ D (trục N20). Vượt gờ ≈ 2 cm.", g, [s * xw, 3.25, z], [s * 5, 0, 0], 3.2);
    }
    const W = [["bat", "sw", 0xdd2222], ["sw", "tbL", 0xdd2222], ["sw", "tbR", 0xdd2222], ["sw", "ina", 0xdd2222], ["ina", "buck", 0xdd2222], ["buck", "pi", 0xff8800],
      ["pi", "tbL", 0x22aa22], ["pi", "tbR", 0x22aa22], ["pi", "mpu", 0xe0b800], ["pi", "ina", 0xe0b800], ["pi", "son", 0x999999],
      ["tbL", "mFL", 0x222222], ["tbL", "mRL", 0x222222], ["tbR", "mFR", 0x222222], ["tbR", "mRR", 0x222222],
      ["mFL", "pi", 0x2266ff], ["mFR", "pi", 0x2266ff], ["pi", "lidar", 0x2266ff], ["pi", "uwb", 0x7A3EC8], ["pi", "cam", 0x9AA3AF], ["pi", "bump", 0xE0559A]];
    const wg = new THREE.Group(); scene.add(wg); let wiresOn = true;
    const pt = id => { const p = by[id]; return new THREE.Vector3(p.position.x, p.position.y + p.userData.aY, p.position.z); };
    const wires = () => { while (wg.children.length) { const o = wg.children.pop(); o.geometry.dispose(); }
      W.forEach(([a, b, c], i) => { const A = pt(a), B = pt(b), lift = 2.2 + (i % 4) * 0.5;
        const cu = new THREE.CatmullRomCurve3([A, A.clone().add(new THREE.Vector3(0, lift, 0)), B.clone().add(new THREE.Vector3(0, lift, 0)), B]);
        wg.add(new THREE.Mesh(new THREE.TubeGeometry(cu, 24, 0.07, 5), new THREE.MeshBasicMaterial({ color: c }))); }); wg.visible = wiresOn; };
    const ex = document.getElementById("ttEx");
    const apply = () => { const t = +ex.value; parts.forEach(p => { const u = p.userData, k = Math.max(t, u.det ? 1 : 0); p.position.set(u.pos[0] + u.ex[0] * k, u.pos[1] + u.ex[1] * k, u.pos[2] + u.ex[2] * k); }); wires(); };
    const glow = (p, v) => p.traverse(m => { if (m.material) m.material.emissive.setHex(v ? 0x333366 : 0); });
    ex.oninput = apply; apply();
    document.getElementById("ttWire").onclick = () => { wiresOn = !wiresOn; wg.visible = wiresOn; };
    document.getElementById("ttReset").onclick = () => { parts.forEach(p => { p.userData.det = false; glow(p, 0); }); ex.value = 0; apply(); };
    document.getElementById("ttTop").onclick = () => { cam.position.set(0, 45, 0.1); oc.target.set(0, 3, 0); };
    const rc = new THREE.Raycaster(), mp = new THREE.Vector2(); let dn = null;
    cv.addEventListener("pointerdown", e => dn = [e.clientX, e.clientY]);
    cv.addEventListener("pointerup", e => { if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 5) return;
      const r = cv.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); rc.setFromCamera(mp, cam);
      const h = rc.intersectObjects(parts, true).find(x => x.object.userData.root); if (!h) return;
      const p = h.object.userData.root, u = p.userData; u.det = !u.det; glow(p, u.det); apply();
      info.innerHTML = `<b>${u.name}</b><br>${u.txt}${u.det ? "<br><small>Đã tách riêng – chạm lần nữa để lắp lại.</small>" : ""}`; });
    (function loop() { requestAnimationFrame(loop); if (wrap.offsetParent) { oc.update(); R.render(scene, cam); } })();
  }
})();
