/* honhat-mat-tin.js – MẤT TIN NGẪU NHIÊN giữa các xe, và cách bầy chịu đựng (module riêng, cần honhat-ngang-hang.js).
   NGUYỄN SỸ HIỆP – ICTU, ĐH Thái Nguyên. Xe thật: mục MẤT TIN trong xe4wd/pi/bay.py. Ý tưởng phát trạng thái đều đặn: Swarm Autobots.
   • hn.nhMat (0..0,8): mỗi lần gửi 1 tin từ xe này sang xe kia có bấy nhiêu phần trăm bị mất, dù vẫn trong tầm sóng. 0 = như cũ.
   • hn.nhLap: true  → còn thiếu thì LAP giây sau phát lại (tối đa HAN giây); xe rẻ nhất không nhận thì xe kế tiếp tự nhận.
               false → cách cũ: mỗi tin chỉ gửi 1 lần, mất là mất.
   • Nhịp sống không phát lại: nhịp sau mới hơn nhịp trước.
   Chỉ áp cho TIN NHẮN (lệnh, giá, báo cáo, nhịp sống). Trộn bản đồ và mùi vẫn coi như không mất. */
(function (root) {
  "use strict";
  const HN = root.HopNhat; if (!HN || !HN.prototype.nhTick || HN.prototype.nhDemMat) return;
  const P = HN.prototype; let LAP = 0.25, HAN = 8;
  P.nhDemMat = function () { return this.nhDem || (this.nhDem = { gui: 0, mat: 0 }); };
  P.nhTruyen = function (a, b, m) {                       // true = b nghe được tin m do a phát
    const p = this.nhMat || 0, D = this.nhDemMat(), T = b.nhThu || (b.nhThu = new Map()), k = m.id * 64 + a.i, x = T.get(k), t = this.t;
    if (x !== undefined && (this.nhLap === false || m.loai === "nhip" || t - x.t < LAP || t - x.dau > HAN)) return false;
    D.gui++;
    if (Math.random() >= p) return true;
    D.mat++; T.set(k, { t, dau: x ? x.dau : t, p });
    if (!m.im) this.nh.hieu.push({ a: { x: a.x, y: a.y }, b, t, loai: m.loai, mat: true });
    if (T.size > 3000) for (const [q, v] of T) if (t - v.t > 60) T.delete(q);
    return false;
  };
  /* phản ứng của bầy với lệnh gần nhất: tới được mấy xe, mất bao lâu */
  P.nhPhanUng = function () {
    const m = [...(this.nh ? this.nh.tin : [])].reverse().find(m => m.loai === "lenh"); if (!m) return null;
    const S = this.xe.filter(c => this.nhSong(c)), co = S.filter(c => c.nhHop.has(m.id)), giu = this.nh.viec.filter(v => v.id === m.id && !v.xong).map(v => this.xe[v.ai].ten);
    return { id: m.id, txt: m.txt, kieu: m.kieu, toi: co.length, tong: S.length, cham: Math.max(0, ...co.map(c => c.nhHop.get(m.id) - m.t0)), thieu: S.filter(c => !c.nhHop.has(m.id)).map(c => c.ten), giu };
  };
  P.nhDatLap = (lap, han) => { LAP = lap ?? LAP; HAN = han ?? HAN; };
})(typeof window !== "undefined" ? window : globalThis);
