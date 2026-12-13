/* honhat-cay.js – CÂY HÀNH VI của mỗi con kiến (chỉ ĐỌC trạng thái, không đổi hành vi). – NGUYỄN SỸ HIỆP, ICTU
   Bộ não Hợp nhất xét luật theo thứ tự ưu tiên cố định; module này vẽ thứ tự đó thành cây và tô sáng nhánh
   mỗi xe đang chạy, để người xem hiểu "kiến đang nghĩ gì". Cùng thứ tự được ghi trong xe4wd/cay_hanh_vi.json
   (dùng cho xe thật và tài liệu). Nhánh trên thắng nhánh dưới. */
(function (root) {
  "use strict";
  const CAY = [   // đúng thứ tự trong mã: thoatTick (lái tay → chặn chưa nhận lệnh → pin) rồi tới kẹt, nhiệm vụ
    { ma: "hong",   ten: "Hỏng / tắt nguồn",               lop: "①", dk: c => c.loi && (c.loi.honghan || c.loi.pitreo || c.loi.hetpin) },
    { ma: "tay",    ten: "Người lái tay",                   lop: "⑥", dk: c => !!c.cheTay },
    { ma: "chuanh", ten: "Chưa nhận lệnh (ngoài sóng)",     lop: "⑤", dk: c => /chưa nhận/i.test(c.trangThai || "") },
    { ma: "pin",    ten: "Pin yếu → về tổ sạc",             lop: "④", dk: c => !!c.xePin || /sạc|pin yếu/i.test(c.trangThai || "") },
    { ma: "ket",    ten: "Phản xạ / thoát kẹt",             lop: "②", dk: c => !!c.ket || /kẹt|thoát|lùi/i.test(c.trangThai || "") },
    { ma: "veto",   ten: "Lạc tổ + nhiều tin → mang tin về", lop: "⑤", dk: c => !!(c.kpT && c.kpT.veTo) },
    { ma: "daugia", ten: "Làm việc thắng đấu giá",          lop: "⑤", dk: (c, hn) => !!(hn.ngangHang && hn.nh && hn.nh.viec.some(v => !v.xong && v.ai === c.i)) },
    { ma: "kp",     ten: "Trinh thám / khám phá biên",      lop: "④", dk: (c, hn) => !!(hn.kp && !hn.kp.xong) },
    { ma: "tuan",   ten: "Tuần tra (mùi + luật ong)",       lop: "④", dk: (c, hn) => !!hn.tuanTra },
    { ma: "dich",   ten: "Đi tới đích được giao",           lop: "④", dk: c => !!c.path },
    { ma: "cho",    ten: "Rảnh – chờ lệnh",                 lop: "–", dk: () => true },
  ];
  function nhanh(hn, c) { for (const n of CAY) { try { if (n.dk(c, hn)) return n.ma; } catch (e) {} } return "cho"; }
  root.CayHanhVi = {
    CAY, nhanh,
    ve(el, hn) {
      if (!el || !hn) return; const theo = {}; for (const c of hn.xe) (theo[nhanh(hn, c)] = theo[nhanh(hn, c)] || []).push(c);
      el.innerHTML = `<div class="cay-goc">❓ Ưu tiên – xét từ trên xuống, nhánh đầu tiên đúng thì chạy</div>` + CAY.map((n, i) => { const ds = theo[n.ma] || [];
        return `<div class="cay-nut${ds.length ? " on" : ""}"><span class="cay-so">${i + 1}</span><span class="cay-ten">${n.ten}<small> lớp ${n.lop}</small></span><span class="cay-xe">${ds.map(c => `<b style="color:${c.mau}">${c.ten}</b>`).join(" ")}</span></div>`; }).join("");
    },
    CSS: `.cay-goc{font-size:12px;color:#5b6578;margin:2px 0 6px}.cay-nut{display:flex;align-items:center;gap:8px;padding:5px 8px;border:1px solid #e3e7ee;border-radius:10px;margin:3px 0 3px 14px;position:relative;background:#fff;font-size:13px}
      .cay-nut:before{content:"";position:absolute;left:-10px;top:50%;width:10px;border-top:1px solid #c9d0db}.cay-nut.on{border-color:#8B1A1A;background:#fbf1f1}
      .cay-so{width:20px;height:20px;border-radius:50%;background:#eef1f5;font-size:11px;display:flex;align-items:center;justify-content:center;flex:none}.cay-nut.on .cay-so{background:#8B1A1A;color:#fff}
      .cay-ten{flex:1}.cay-ten small{color:#8a94a6;margin-left:4px}.cay-xe b{margin-left:4px}`
  };
})(typeof window !== "undefined" ? window : globalThis);
