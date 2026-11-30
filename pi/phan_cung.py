"""LỚP PHẦN CỨNG (lớp 9): động cơ, encoder, siêu âm, MPU6050, pin.
Có bản GIẢ LẬP (chạy trên máy tính, không cần Pi) với cùng giao diện để thử chương trình trước.
NGUYỄN SỸ HIỆP – ICTU"""
import math, time, random
import cau_hinh as C


class PhanCungThat:
    def __init__(self):
        from gpiozero import Motor, RotaryEncoder, DigitalOutputDevice, DistanceSensor
        self.stby = DigitalOutputDevice(C.STBY, initial_value=True)
        self.trai = Motor(forward=C.AIN1, backward=C.AIN2, enable=C.PWMA, pwm=True)
        self.phai = Motor(forward=C.BIN1, backward=C.BIN2, enable=C.PWMB, pwm=True)
        self.enc_t = RotaryEncoder(*C.ENC_L, max_steps=0)
        self.enc_p = RotaryEncoder(*C.ENC_R, max_steps=0)
        self.sonar = DistanceSensor(echo=C.SONAR_ECHO, trigger=C.SONAR_TRIG, max_distance=C.SIEU_AM_TAM, queue_len=3)
        self.imu = MPU6050()
        self.ina = INA219.tim()

    def chay(self, pwm_trai, pwm_phai):
        """pwm trong [-1, 1]"""
        for m, p, dao in ((self.trai, pwm_trai, C.DAO_DONG_CO_TRAI), (self.phai, pwm_phai, C.DAO_DONG_CO_PHAI)):
            p = max(-C.PWM_TOI_DA, min(C.PWM_TOI_DA, -p if dao else p))
            m.value = p

    def xung(self):
        t, p = self.enc_t.steps, self.enc_p.steps
        return (-t if C.DAO_ENCODER_TRAI else t), (-p if C.DAO_ENCODER_PHAI else p)

    def sieu_am(self):
        try: return float(self.sonar.distance)   # m, tối đa SIEU_AM_TAM
        except Exception: return None

    def gyro_z(self):
        return self.imu.gyro_z()

    def pin(self):
        """(điện áp V, phần trăm) hoặc (None, None) nếu không có INA219"""
        if not self.ina: return None, None
        v = self.ina.dien_ap()
        return v, max(0.0, min(100.0, (v - C.PIN_CAN) / (C.PIN_DAY - C.PIN_CAN) * 100))

    def tat(self):
        self.chay(0, 0); self.stby.off()


class MPU6050:
    """Chỉ dùng con quay trục Z (tốc độ quay thân). Tự đo độ lệch 2 s đầu – lúc đó PHẢI để xe đứng yên."""
    def __init__(self):
        from smbus2 import SMBus
        self.bus = SMBus(C.I2C_BUS); self.bus.write_byte_data(C.MPU_ADDR, 0x6B, 0)   # đánh thức
        self.bus.write_byte_data(C.MPU_ADDR, 0x1B, 0x08)                               # ±500 °/s
        self.lech = 0.0; n = 0; t0 = time.time()
        while time.time() - t0 < 2.0: self.lech += self._doc(); n += 1; time.sleep(0.01)
        self.lech /= max(1, n)

    def _doc(self):
        h, l = self.bus.read_i2c_block_data(C.MPU_ADDR, 0x47, 2)
        v = (h << 8) | l; v = v - 65536 if v > 32767 else v
        return math.radians(v / 65.5)

    def gyro_z(self):
        try: return self._doc() - self.lech
        except OSError: return None


class INA219:
    @staticmethod
    def tim():
        try:
            from smbus2 import SMBus
            b = SMBus(C.I2C_BUS); b.read_word_data(C.INA219_ADDR, 0x02); o = INA219(); o.bus = b; return o
        except Exception:
            return None
    def dien_ap(self):
        r = self.bus.read_i2c_block_data(C.INA219_ADDR, 0x02, 2); v = (r[0] << 8) | r[1]
        return (v >> 3) * 0.004


class PhanCungGiaLap:
    """Xe ảo trong phòng 4 × 4 m có 1 thùng đồ – để thử chương trình trên máy tính (python3 robot.py --gia-lap)."""
    def __init__(self):
        self.x = self.y = self.yaw = 0.0; self.vt = self.vp = 0.0; self.xt = self.xp = 0.0; self.t = time.time()
        self.vat = [(1.2, 0.3, 0.2)]               # (x, y, bán kính)
        self.tuong = 2.0; self.pin_pt = 100.0

    def _cap_nhat(self):
        now = time.time(); dt = min(0.2, now - self.t); self.t = now
        v = (self.vt + self.vp) / 2; w = (self.vp - self.vt) / C.B_HIEU_DUNG
        self.x += v * math.cos(self.yaw) * dt; self.y += v * math.sin(self.yaw) * dt; self.yaw += w * dt
        self.xt += self.vt * dt * C.XUNG_MOI_MET_TRAI * random.uniform(0.97, 1.03); self.xp += self.vp * dt * C.XUNG_MOI_MET_PHAI * random.uniform(0.97, 1.03)
        self.pin_pt = max(0, self.pin_pt - (0.002 + abs(v) * 0.05) * dt * 100)
        self._w = w

    def chay(self, a, b):
        self._cap_nhat(); self.vt, self.vp = a * C.VMAX, b * C.VMAX

    def xung(self):
        self._cap_nhat(); return int(self.xt), int(self.xp)

    def sieu_am(self):
        self._cap_nhat(); best = C.SIEU_AM_TAM
        for k in range(1, 200):
            d = k * 0.01; px, py = self.x + d * math.cos(self.yaw), self.y + d * math.sin(self.yaw)
            if abs(px) > self.tuong or abs(py) > self.tuong or any(math.hypot(px - a, py - b) < r for a, b, r in self.vat): best = d; break
        return best

    def gyro_z(self): return getattr(self, "_w", 0.0) + random.gauss(0, 0.01)
    def pin(self): return C.PIN_CAN + (C.PIN_DAY - C.PIN_CAN) * self.pin_pt / 100, self.pin_pt
    def tat(self): self.vt = self.vp = 0
