import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt, matplotlib.patches as P
from PIL import Image
plt.rcParams["font.family"]="DejaVu Sans"
DR="#8B1A1A"; NV="#0B2545"; RD="#E3121B"
f=plt.figure(figsize=(16,10),dpi=110,facecolor="white")
f.text(.5,.965,"XE BẦY ĐÀN SmartEdge-4WD — THÔNG SỐ KỸ THUẬT TỐI ƯU CHI PHÍ / HIỆU QUẢ",ha="center",fontsize=19,weight="bold",color=DR)
f.text(.5,.935,"TS. NGUYỄN SỸ HIỆP — Trường ĐH Công nghệ Thông tin & Truyền thông (ICTU), ĐH Thái Nguyên",ha="center",fontsize=11.5,color=NV)
# hình chiếu bằng
a=f.add_axes([.02,.36,.40,.54]); a.set_aspect("equal"); a.axis("off"); a.set_xlim(-14,14); a.set_ylim(-13,13)
a.add_patch(P.FancyBboxPatch((-8.8,-6),17.6,12,boxstyle="round,pad=0.3",fc="#F3E9E9",ec=DR,lw=2))
for y in (8,-8):
    for x in (4.5,-4.5): a.add_patch(P.Rectangle((x-3.25,y-1),6.5,2,fc="#333",ec="k"))

a.add_patch(P.Circle((0,0),1.9,fc="#DDE6F2",ec=NV,lw=1.5)); a.text(0,0,"LD06",ha="center",va="center",fontsize=8,color=NV)
for x,y,t in [(4.5,2.5,"Pi 5"),(4.5,-2.5,"Hailo"),(-3.5,2.5,"ESP32-S3"),(-3.5,-2.5,"Pin 3S"),(7.5,0,"ToF")]:
    a.add_patch(P.Rectangle((x-1.6,y-0.9),3.2,1.8,fc="white",ec=NV)); a.text(x,y,t,ha="center",va="center",fontsize=7.5)
a.annotate("",(-8.8,-10),(8.8,-10),arrowprops=dict(arrowstyle="<->",color=DR)); a.text(0,-11.4,"Thân 17,6 cm",ha="center",color=DR)
a.annotate("",(12,-8),(12,8),arrowprops=dict(arrowstyle="<->",color=DR)); a.text(12.4,0,"Vết bánh\n16 cm",color=DR,fontsize=9,va="center")
a.annotate("",(-4.5,10.3),(4.5,10.3),arrowprops=dict(arrowstyle="<->",color=DR)); a.text(0,10.8,"Trục 9 cm · 4 bánh Ø6,5 cm",ha="center",fontsize=9,color=DR)
a.text(0,12,"Hình chiếu bằng (phía trước →)",ha="center",fontsize=11,weight="bold",color=RD)
# bảng linh kiện
rows=[("Khối","Linh kiện chọn (có sẵn VN/Ali)","Thông số chính","Giá ~ (k₫)"),
("Bộ não AI","Raspberry Pi 5 4GB + AI HAT+ (Hailo-8L)","13 TOPS, YOLO ~30 fps","3.900"),
("Điều khiển động cơ","ESP32-S3 + 2× TB6612FNG","PID 1 kHz, 4 encoder (PCNT)","310"),
("Động cơ","4× N20 12V 1:150 + encoder","200 rpm, ≥2 kg·cm kẹt","4×120"),
("Lidar 2D","LDRobot LD06","360°, 12 m, 10 Hz, UART","650"),
("Cảm biến gần","VL53L1X ToF ×2","4 m, chống va kính/ghế","2×90"),
("IMU","BNO085 (fusion sẵn)","yaw trôi <0,5°/phút","350"),
("Liên lạc bầy","Heltec WiFi LoRa 32 V3 (SX1262)","920–923 MHz, 1–3 km, xuyên tường","480"),
("Nguồn","3S 18650 + BMS 3S + XL4015 5V5A","11,1 V 2600 mAh ≈ 60–90 phút","450"),
("Cơ khí","Đế nhôm/mica 3 mm + 4 bánh cao su","17,6×12 cm, 0,7 kg, tải +1 kg","220"),
("TỔNG / 1 xe","","","≈ 7.100")]
t=f.add_axes([.44,.36,.55,.55]); t.axis("off")
tb=t.table(cellText=rows[1:],colLabels=rows[0],loc="upper center",colWidths=[.17,.38,.30,.11],cellLoc="left")
tb.auto_set_font_size(False); tb.set_fontsize(9.2); tb.scale(1,1.85)
for (r,c),cl in tb.get_celld().items():
    cl.set_edgecolor("#CCC")
    if r==0: cl.set_facecolor(NV); cl.get_text().set_color("white"); cl.get_text().set_weight("bold")
    elif r==len(rows)-1: cl.set_facecolor("#F3E9E9"); cl.get_text().set_weight("bold"); cl.get_text().set_color(DR)
# kết quả mô phỏng
b=f.add_axes([.04,.05,.42,.26])
lab=["Quay 90° bằng IMU\n(s)","Trôi tâm khi quay\n(cm)","Qua hành lang+cửa\n(s)"]
v4=[2.5,0.7,10.9]; v2=[1.6,0.5,10.9]; import numpy as np; x=np.arange(3)
b.bar(x-.18,v4,.36,color="#9AA8BC",label="4WD ban đầu (vết 13 / trục 11,6)"); b.bar(x+.18,v2,.36,color=DR,label="4WD tối ưu (vết 16 / trục 9) – CHỌN")
for i in range(3): b.text(i-.18,v4[i]+1,v4[i],ha="center",fontsize=9); b.text(i+.18,v2[i]+1,v2[i],ha="center",fontsize=9,color=DR)
b.set_xticks(x); b.set_xticklabels(lab,fontsize=9); b.legend(fontsize=9); b.spines[["top","right"]].set_visible(False)
b.set_ylim(0,13.5); b.set_title("Kiểm thử MuJoCo (sàn ma sát 1,0 – khó quay nhất)",color=RD,weight="bold",fontsize=11)
f.text(.50,.29,"VÌ SAO CHỌN CẤU HÌNH NÀY",color=RD,weight="bold",fontsize=12)
for i,s in enumerate(["• Vết bánh/trục = 1,78 → bánh ít trượt ngang, quay 90° nhanh gấp ~1,6 lần bản cũ",
"• Vòng kín PID + IMU: trôi tâm <1 cm (tốt hơn hẳn xe 3 bánh: ~12 cm)",
"• Chở thêm 1 kg vẫn quay 90° trong 1,8 s, không va chạm khi qua cửa 0,5 m",
"• N20 1:150 mô-men ≥2 kg·cm: đủ tải; không cần động cơ to hơn trên sàn phẳng",
"• Loại bánh mecanum: con lăn chịu tải kém, kém trên sàn gồ ghề, đắt hơn",
"• Rộng ngoài 18 cm: vẫn lọt cửa 50 cm, 2 xe tránh nhau được trong hành lang 60 cm"]):
    f.text(.50,.25-i*.035,s,fontsize=10.5,color="#222")
f.savefig("ketqua/thong_so_xe_toi_uu.png",facecolor="white"); print("ok")
