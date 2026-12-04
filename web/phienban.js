/* =====================================================================
 * CHỌN PHIÊN BẢN – xem lại trang ở các bản cũ mà không cần sửa mã
 * NGUYỄN SỸ HIỆP – Trường ĐH CNTT&TT (ICTU), ĐH Thái Nguyên
 *
 * - Lấy danh sách lần cập nhật thư mục web/ từ GitHub (kho công khai, không cần đăng nhập).
 * - Hiện 5 bản gần nhất + các bản đã ghim ★ (ghim lưu trong trình duyệt của người xem).
 * - Bấm một bản: mở đúng mã nguồn của lần cập nhật đó qua rawcdn.githack.com (tệp cố định theo mã commit).
 * - Đang xem bản cũ thì hiện dải báo màu cam + nút quay về bản mới nhất.
 * ===================================================================== */
(function () {
  "use strict";
  const REPO = "nshiep-tech/robot-mo-phong-web", LIVE = "https://nshiep-tech.github.io/robot-mo-phong-web/web/";
  const API = `https://api.github.com/repos/${REPO}/commits?path=web&per_page=15`;
  const CDN = sha => `https://rawcdn.githack.com/${REPO}/${sha}/web/index.html`;
  const KP = "rbd.pins", KC = "rbd.verCache";
  const $ = id => document.getElementById(id);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = iso => { const d = new Date(iso); return d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };
  const here = (location.pathname.match(/\/([0-9a-f]{7,40})\/web\//) || [])[1] || null;   // đang xem bản cũ qua githack

  const css = `.ver-btn{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 10px;border-radius:9px;border:1px solid #3A4458;background:transparent;color:#fff;font:600 12.5px 'Be Vietnam Pro',system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.ver-btn:hover{background:#1A2233}.ver-btn svg{width:15px;height:15px}
.ver-pop{position:fixed;z-index:9000;top:64px;right:12px;width:min(380px,calc(100vw - 24px));max-height:min(70vh,520px);overflow:auto;background:#fff;color:#0E1A2B;border:1px solid #DCE3EE;border-radius:12px;box-shadow:0 12px 32px rgba(11,37,69,.18);font:13px/1.4 'Be Vietnam Pro',system-ui,sans-serif}
.ver-pop h4{margin:0;padding:12px 14px 6px;font-size:14px;color:#0B2545}.ver-pop .sub{padding:0 14px 8px;color:#5A6B82;font-size:12px}
.ver-it{display:flex;gap:8px;align-items:flex-start;padding:9px 12px;border-top:1px solid #EEF2F8;cursor:pointer}.ver-it:hover{background:#F4F7FC}
.ver-it .st{border:0;background:none;font-size:17px;line-height:1;cursor:pointer;color:#B8C2D1;padding:2px}.ver-it .st.on{color:#E0A100}
.ver-it .tx{flex:1;min-width:0}.ver-it .m{font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ver-it .d{color:#5A6B82;font-size:11.5px;margin-top:2px}.ver-tag{display:inline-block;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:6px;margin-right:4px}
.t-new{background:#E7F1FF;color:#1F4FA8}.t-pin{background:#FFF4D6;color:#8A6400}.t-now{background:#E6F4EC;color:#1E7B4F}
.ver-foot{padding:10px 14px;border-top:1px solid #EEF2F8;display:flex;gap:8px;flex-wrap:wrap}.ver-foot a{color:#1F4FA8;font-weight:600;text-decoration:none}
.ver-old{position:fixed;left:50%;transform:translateX(-50%);bottom:84px;z-index:8000;background:#FFF4E5;border:1px solid #F0B86E;color:#7A4A00;border-radius:10px;padding:7px 12px;font:600 12.5px 'Be Vietnam Pro',system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.08);display:flex;gap:10px;align-items:center;max-width:calc(100vw - 16px)}
.ver-old a{color:#1F4FA8}
@media(max-width:820px){.ver-btn .t{display:none}.ver-btn{padding:0 8px}.ver-old{bottom:76px;font-size:11.5px}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  function list(items) {
    const pins = load(KP, []), pinSha = new Set(pins.map(p => p.sha));
    const recent = items.slice(0, 5), extra = pins.filter(p => !recent.some(r => r.sha === p.sha));
    const row = (c, isPin) => `<div class="ver-it" data-sha="${c.sha}"><button class="st ${pinSha.has(c.sha) ? "on" : ""}" data-pin="${c.sha}" title="${pinSha.has(c.sha) ? "Bỏ ghim" : "Ghim bản quan trọng"}" aria-label="Ghim">★</button><div class="tx"><div class="m">${here && c.sha.startsWith(here) ? '<span class="ver-tag t-now">đang xem</span>' : ""}${isPin ? '<span class="ver-tag t-pin">đã ghim</span>' : ""}${esc(c.msg)}</div><div class="d">${fmt(c.date)} · ${c.sha.slice(0, 7)}</div></div></div>`;
    return `<h4>Phiên bản của trang</h4><div class="sub">Bấm một bản để mở đúng giao diện lúc đó. ★ ghim bản ổn định để luôn thấy ở đây.</div>`
      + (extra.length ? extra.map(c => row(c, true)).join("") : "")
      + recent.map((c, i) => row(c, false).replace('<div class="m">', `<div class="m">${i === 0 ? '<span class="ver-tag t-new">mới nhất</span>' : ""}`)).join("")
      + `<div class="ver-foot"><a href="${LIVE}">↻ Bản đang chạy chính thức</a><a href="https://github.com/${REPO}/commits/main/web" target="_blank" rel="noopener">Toàn bộ lịch sử ↗</a></div>`;
  }
  async function fetchList() {
    const c = load(KC, null); if (c && Date.now() - c.t < 5 * 60e3) return c.items;
    try {
      const r = await fetch(API, { headers: { Accept: "application/vnd.github+json" } }); if (!r.ok) throw new Error(r.status);
      const items = (await r.json()).map(x => ({ sha: x.sha, msg: (x.commit.message || "").split("\n")[0], date: x.commit.committer.date }));
      save(KC, { t: Date.now(), items }); return items;
    } catch (e) { return c ? c.items : []; }
  }
  async function open(btn) {
    let pop = $("verPop"); if (pop) { pop.remove(); return; }
    pop = document.createElement("div"); pop.id = "verPop"; pop.className = "ver-pop"; pop.innerHTML = '<h4>Phiên bản của trang</h4><div class="sub">Đang tải danh sách…</div>';
    document.body.appendChild(pop);
    const items = await fetchList();
    if (!document.body.contains(pop)) return;
    pop.innerHTML = items.length ? list(items) : '<h4>Phiên bản của trang</h4><div class="sub">Không tải được danh sách (mất mạng hoặc GitHub giới hạn lượt). Các bản đã ghim:</div>' + list([]);
    pop.onclick = e => {
      const pin = e.target.closest("[data-pin]");
      if (pin) { e.stopPropagation(); const sha = pin.dataset.pin; let pins = load(KP, []);
        if (pins.some(p => p.sha === sha)) pins = pins.filter(p => p.sha !== sha);
        else { const c = items.find(x => x.sha === sha) || pins.find(x => x.sha === sha); if (c) pins.unshift(c); }
        save(KP, pins.slice(0, 12)); pop.innerHTML = list(items); return; }
      const it = e.target.closest(".ver-it"); if (!it) return;
      location.href = items[0] && it.dataset.sha === items[0].sha ? LIVE : CDN(it.dataset.sha);
    };
    const close = e => { if (!pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) { pop.remove(); document.removeEventListener("pointerdown", close, true); } };
    document.addEventListener("pointerdown", close, true);
  }
  function init() {
    const hdr = document.querySelector("header.top"); if (!hdr || $("verBtn")) return;
    const b = document.createElement("button"); b.id = "verBtn"; b.className = "ver-btn"; b.type = "button"; b.title = "Chọn phiên bản";
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg><span class="t">Phiên bản</span>';
    b.onclick = () => open(b); hdr.appendChild(b);
    if (here) {
      const bar = document.createElement("div"); bar.className = "ver-old";
      bar.innerHTML = `⏪ Đang xem phiên bản cũ (${here.slice(0, 7)}) <a href="${LIVE}">Về bản mới nhất</a>`; document.body.appendChild(bar);
    }
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
