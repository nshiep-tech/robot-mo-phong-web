/* xem3d.js của XE ĐỒNG HÀNH – bản riêng, cố ý KHÔNG dùng chung với robot bầy đàn để sửa bên này không ảnh hưởng bên kia. NGUYỄN SỸ HIỆP – ICTU
   await Xem3D({canvas, khung, tep, khiChon}) → {phan, tach(0..1), nhin(k), chon(ma), nhom(tên), mo(nhãn, 0..1)}   CAD: mm, Z lên, mũi xe −Y */
"use strict";
window.Xem3D = async function ({ canvas, khung, tep, khiChon }) {
  const [D, bin] = await Promise.all([fetch(tep + ".json").then(r => r.json()), fetch(tep + ".bin").then(r => r.arrayBuffer())]);
  const R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 2));
  const S = new THREE.Scene(); S.background = new THREE.Color(0xF7F5F0); const xe = new THREE.Group(); xe.rotation.x = -Math.PI / 2; S.add(xe);
  const cam = new THREE.PerspectiveCamera(30, 1, 1, 20000), oc = new THREE.OrbitControls(cam, canvas); oc.enableDamping = true;
  S.add(new THREE.HemisphereLight(0xffffff, 0xb9c3d0, 0.75)); for (const [x, y, z, m] of [[1, 2, 1.6, 0.5], [-1.5, 1, -1, 0.2]]) { const l = new THREE.DirectionalLight(0xffffff, m); l.position.set(x, y, z); S.add(l); }
  let vt = 0; const G = D.phan.map(p => { const g = new THREE.Group(); g.userData = p; xe.add(g);
    for (const m of p.manh) { const q = new Int16Array(bin, vt, m.so); vt += m.so * 2; const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(q, v => v * D.buoc), 3)); ge.computeVertexNormals();
      g.add(new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ color: m.mau, roughness: 0.55, metalness: 0.05, transparent: true }))); } return g; });
  const MO = {}, NAY = {}; for (const p of D.phan) if (p.dong) { MO[p.dong.label] = NAY[p.dong.label] = p.dong.from_mm < 0 ? 0.5 : 0; }
  const B = new THREE.Box3().setFromObject(xe), T = B.getCenter(new THREE.Vector3()), co = B.getSize(new THREE.Vector3()).length();
  const san = new THREE.Mesh(new THREE.CircleGeometry(co * 0.7, 64), new THREE.MeshBasicMaterial({ color: 0xEDE8DD })); san.rotation.x = -Math.PI / 2; san.position.y = B.min.y - 0.5; S.add(san);
  const HUONG = { goc: [0.8, 0.6, 1], truoc: [0, 0.12, 1], ngang: [1, 0.12, 0], tren: [0, 1, 0.01] }; let dich = 0, tach = 0, ma = null, ban = true, thay = true;
  const xa = () => co * 1.75 * (1 + 0.9 * dich) * Math.min(1.7, Math.max(1, 1.15 / cam.aspect));
  const nhin = k => { cam.position.copy(T).addScaledVector(new THREE.Vector3(...HUONG[k]).normalize(), xa()); oc.target.copy(T); oc.target.y += dich * co * 0.17; cam.position.y += dich * co * 0.17; ban = true; };
  const chon = k => { ma = k; for (const g of G) for (const m of g.children) { m.material.opacity = k && g.userData.ma !== k ? 0.12 : 1; m.material.depthWrite = !k || g.userData.ma === k; } ban = true; if (khiChon) khiChon(D.phan.find(p => p.ma === k) || null); };
  const vua = () => { const w = khung.clientWidth, h = khung.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); ban = true; }; vua(); new ResizeObserver(vua).observe(khung); nhin("goc");
  let xn = null; canvas.addEventListener("pointerdown", e => { xn = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", e => { if (!xn || Math.hypot(e.clientX - xn[0], e.clientY - xn[1]) > 6) return; const r = canvas.getBoundingClientRect(), tia = new THREE.Raycaster();
    tia.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const h = tia.intersectObjects(xe.children.filter(g => g.visible), true)[0], k = h && h.object.parent.userData.ma; chon(k === ma ? null : k || null); });
  (function ve() { requestAnimationFrame(ve); let doi = thay || Math.abs(dich - tach) > 1e-3; thay = false; tach += (dich - tach) * 0.18;
    for (const k in MO) if (Math.abs(MO[k] - NAY[k]) > 1e-3) { NAY[k] += (MO[k] - NAY[k]) * 0.15; doi = true; }
    if (doi) for (const g of G) { const p = g.userData, d = p.dong, m = d ? NAY[d.label] || 0 : 0; g.position.set(0, 0, 0); g.quaternion.identity();
      if (d && d.type === "slide") g.position.set(...d.axis).multiplyScalar(d.from_mm < 0 ? (2 * m - 1) * d.to_mm : m * d.to_mm);
      if (d && d.type === "rotate") { const c = new THREE.Vector3(...d.point); g.quaternion.setFromAxisAngle(new THREE.Vector3(...d.axis).normalize(), m * d.to_deg * Math.PI / 180); g.position.copy(c).sub(c.clone().applyQuaternion(g.quaternion)); }
      g.position.z += (p.tach_z || 0) * tach; }
    if (oc.update() || doi || ban) { ban = false; R.render(S, cam); } })();
  return { mo: (k, v) => { MO[k] = +v; ban = true; }, nhom: n => { for (const g of G) g.visible = g.userData.nhom === "gầm chung" || g.userData.nhom === n; ban = true; }, phan: D.phan, nhin, chon, tach: v => { const k = 1 + 0.9 * dich, y0 = dich; dich = +v; cam.position.sub(oc.target).multiplyScalar((1 + 0.9 * dich) / k); oc.target.y += (dich - y0) * co * 0.17; cam.position.add(oc.target); san.visible = dich < 0.05; ban = true; } };
};
