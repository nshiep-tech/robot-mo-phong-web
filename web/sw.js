/* Service worker cho ứng dụng điện thoại "Robot bầy" (NGUYỄN SỸ HIỆP – ICTU)
   - vendor/ (MuJoCo, three.js) và não đã học: lấy từ bộ nhớ đệm trước (nặng, ít đổi)
   - còn lại: lấy mạng trước, mất mạng thì dùng bản đã lưu → mở được khi chỉ có Wi-Fi của trạm, không Internet */
const BAN = "robot-bay-v34", NANG = "robot-bay-nang-v1";   // NANG: MuJoCo/não/three.js (~7 MB) – KHÔNG xoá khi đổi BAN, để iPhone không phải tải lại
const HEAVY = ["vendor/mujoco/mujoco.js", "vendor/mujoco/mujoco.wasm", "../mujoco/xe4wd.xml", "../mujoco/ketqua/huan_luyen.json", "vendor/three.min.js", "vendor/OrbitControls.js"];
const TRUOC = ["honhat.html", "honhat.js", "honhat-mo-rong.js", "honhat-manhinh.js", "honhat-dienthoai.js", "honhat-dt-lai.js", "honhat-ngang-hang.js", "honhat-mat-tin.js", "honhat-tram-chuyen.js", "honhat-cu.js", "khoa.js", "quantri.html", "honhat-them.js", "honhat-kichban.js", "honhat-bosung.js", "honhat-tim-ky.js", "honhat-cho-dung.js", "san-dep.js", "kyuc.js", "bando-them.js", "yolo-that.js", "models.js", "core.js", "house.js", "luoi.js", "kyuc.js", "dieuphoi.js", "khampha.js", "swarm.js", "app.webmanifest", "icons/app-192.png"];
self.addEventListener("install", e => { e.waitUntil(Promise.all([caches.open(BAN).then(c => c.addAll(TRUOC)).catch(() => {}),
  caches.open(NANG).then(c => Promise.all(HEAVY.map(u => c.match(u).then(r => r || c.add(u)).catch(() => {}))))])); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== BAN && x !== NANG).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const nang = /\/vendor\/|\/brains\/|huan_luyen\.json|xe4wd\.xml/.test(u.pathname);
  e.respondWith(nang
    ? caches.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) { const c = n.clone(); caches.open(NANG).then(b => b.put(e.request, c)); } return n; }))
    : fetch(e.request, { cache: "no-cache" }).then(n => { const c = n.clone(); caches.open(BAN).then(b => b.put(e.request, c)); return n; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: "window" }).then(w => w.length ? w[0].focus() : self.clients.openWindow("honhat.html?dt=1&app=1"))); });
