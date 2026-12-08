"""So sánh 4WD (4 N20) vs 2WD + bánh tự lựa (2 N20) – cùng bộ bài thử. NGUYỄN SỸ HIỆP – ICTU."""
import json, kiem_thu as K
def lenh2(d,v,w):
    wl=(v-w*K.VET/2)/K.R_BANH; wr=(v+w*K.VET/2)/K.R_BANH; d.ctrl[:]=[wl,wr]
kq={}
for ten,xml,f in [("4WD","xe4wd.xml",K.lenh),("2WD_caster","xe2wd.xml",lenh2)]:
    K.XML=K.os.path.join(K.HERE,xml); K.lenh=f; kq[ten]={}
    for mu in (0.5,0.8,1.0):
        m,d=K.tai(ma_sat=mu); r={}
        for n,g in [("thang",K.bt_thang),("tang_toc",K.bt_tang_toc),("quay",K.bt_quay),("phanh",K.bt_phanh),("hanh_lang",K.bt_hanh_lang)]:
            r[n],L=g(m,d)
        if mu==0.8: K.anh(m,d,f"hanh_lang_{ten}.png",L)
        kq[ten][str(mu)]=r
json.dump(kq,open(K.os.path.join(K.OUT,"so_sanh.json"),"w"),ensure_ascii=False,indent=1,default=float)
print(json.dumps({k:v["0.8"] for k,v in kq.items()},ensure_ascii=False,default=float))
