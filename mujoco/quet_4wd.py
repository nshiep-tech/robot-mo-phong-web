import kiem_thu as K, mujoco, math, json, itertools
base=open("xe4wd.xml").read()
def mk(track,wb,tq):
    s=base; h=track/2; a=wb/2
    s=s.replace(" 0.058  0.065",f" {a} {h}").replace(" 0.058 -0.065",f" {a} -{h}").replace("-0.058  0.065",f"-{a} {h}").replace("-0.058 -0.065",f"-{a} -{h}")
    s=s.replace('kv="0.03"','kv="0.5"').replace('forcerange="-0.09 0.09"',f'forcerange="-{tq} {tq}"').replace('ctrlrange="-21 21"','ctrlrange="-40 40"')
    open("/tmp/q.xml","w").write(s); K.XML="/tmp/q.xml"; K.VET=track
def quay90(m,d):
    K.dat_xe(m,d,-0.5,-1.6); T=[None]; yp=[K.tu_the(d)[2]]; acc=[0]
    def f(d,t):
        y=K.tu_the(d)[2]; acc[0]+=math.atan2(math.sin(y-yp[0]),math.cos(y-yp[0])); yp[0]=y
        e=math.pi/2-acc[0]; K.lenh(d,0,max(-6,min(6,6*e)))
        if abs(e)<math.radians(3) and T[0] is None: T[0]=t
    L=K.chay(m,d,4,f); return T[0], 100*math.hypot(L[-1,1]-L[0,1],L[-1,2]-L[0,2])
R=[]
for track,wb,tq in itertools.product((0.13,0.16,0.19),(0.116,0.09),(0.09,0.2)):
    mk(track,wb,tq); r={"vet":track,"truc":wb,"Tm":tq}
    for mu in (0.5,1.0):
        m,d=K.tai(ma_sat=mu); t,dr=quay90(m,d); h,_=K.bt_hanh_lang(m,d)
        r[f"t90_{mu}"]=t and round(t,2); r[f"troi_{mu}"]=round(dr,1); r[f"hl_{mu}"]=float(h["thoi_gian_s"]) if h["ve_dich"] else "X"
    print(r,flush=True); R.append(r)
json.dump(R,open("ketqua/quet_4wd.json","w"),default=float)
