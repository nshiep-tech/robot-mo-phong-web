import { createRequire } from "module"; const require = createRequire(import.meta.url);
import load from "../web/vendor/mujoco/mujoco.js"; import fs from "fs";
const W=new URL("../web/", import.meta.url).pathname; globalThis.RobotCore=require(W+"core.js"); const H=require(W+"house.js"),G=require(W+"luoi.js"),HN=require(W+"honhat.js");
globalThis.RobotHouse=H;globalThis.HopNhat=HN;globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};require(W+"honhat-mo-rong.js");require(W+"honhat-them.js");
const P=JSON.parse(fs.readFileSync(new URL("../mujoco/ketqua/huan_luyen.json", import.meta.url))).tham_so_hoc;const mj=await load(),xml=fs.readFileSync(new URL("../mujoco/xe4wd.xml", import.meta.url),"utf8");
const h=new HN(mj,H,G,xml,P).dung("nha5",4);
for (const c of ["r1 vào tủ lạnh rồi vào giường","R2 tới bếp, chờ 2 giây, tất cả về trạm","xe 2 đi tới tủ lạnh","robot số ba vào bếp","tu lanh o dau","cho R1 và R3 qua phòng ngủ","tat ca quay ve","rô bốt hai lại chỗ cái ghế bành","R4 tơi tu lanhh","đi kiếm tivi","đo thám nhà","canh gác","thôi","R2 về bếp","ve","xe 1 tới sôfa"]) console.log(c.padEnd(40),"→",h.lenhChu(c));
