# RimWorld Together on VPS

เซิร์ฟเวอร์ **RimWorld Together สำหรับ RimWorld 1.6** พร้อม Dashboard สำหรับดูผู้เล่น สถิติย้อนหลัง จัดการเซฟ และตั้งค่าเกม ติดตั้งบน Ubuntu ด้วย Docker Compose

| ส่วนประกอบ | รุ่น / ค่าเริ่มต้น |
| --- | --- |
| RimWorld | 1.6 |
| RimWorld Together | **26.10.15.1** พร้อมแพตช์นโยบายการเล่นของเซิร์ฟเวอร์ |
| VPS | Ubuntu Server 22.04, Linux x86-64 |
| Game | TCP `25555` |
| Dashboard | `127.0.0.1:10005` เข้าผ่าน SSH tunnel หรือ reverse proxy |
| Database | PostgreSQL 16 ภายใน Docker network |

Together **26.10.15.1 เป็นรุ่นสุดท้ายสำหรับ RimWorld 1.6** รุ่นใหม่กว่านี้รองรับ 1.7 ให้ผู้เล่นใช้เกมและ Together client ที่ตรงกัน ดาวน์โหลดได้จาก [Official release](https://github.com/RimWorld-Together/Rimworld-Together/releases/tag/26.10.15.1)

[เริ่มติดตั้ง](#ติดตั้งบน-vps) · [เข้าสู่ Dashboard](#เข้าสู่-dashboard) · [ความสามารถ](#ความสามารถ) · [ดูแลระบบ](#ดูแลและอัปเดต) · [คู่มือ Operations](docs/operations.md)

## ความสามารถ

### Homepage สำหรับผู้เล่นทุกคน

- สถานะเซิร์ฟเวอร์ เวอร์ชัน IP/พอร์ต จำนวนผู้ลงทะเบียน เวลาเริ่มระบบและ heartbeat
- กล่อง **Players** มีจำนวนและรายชื่อผู้เล่นทั้งหมด ออนไลน์ และออฟไลน์ เลือกกรองรายชื่อได้
- แท็บ **Online history** ในกล่อง Players ดูกราฟย้อนหลัง 24 ชั่วโมง / 3 วัน / 7 วัน เส้นแบ่งรายชั่วโมงและตารางข้อมูลสำหรับอ่านค่าจริง ช่วงที่ไม่มีข้อมูลแสดงเป็นช่องว่าง
- กล่อง **World and server settings** มีขนาดคงที่และเลื่อนภายในได้
- **Game & DLC** แสดงก่อน **Server mods** พร้อมลิงก์ Steam Store; ม็อด Workshop มีปุ่มเปิด Steam และลิงก์หน้าทางการให้กด Subscribe
- หน้าเข้าสู่ระบบรองรับ **Remember me for 30 days** และ password manager ของเบราว์เซอร์

![Homepage แสดงรายชื่อและสถานะผู้เล่น โดยแยก Game & DLC ไว้ก่อน Server mods](docs/screenshots/homepage.png)

### หน้าสำหรับ Administrator

| หน้า | ใช้งาน |
| --- | --- |
| Server overview | สถานะ การตั้งค่า และม็อดที่เกมบันทึกไว้ |
| Worker | สุขภาพบริการ RAM/uptime กราฟย้อนหลัง และ Server log |
| Player accounts | บัญชีเว็บ ผู้เล่นในเกม เซฟย้อนหลัง ดาวน์โหลดเซฟ กู้คืนหรือลบผู้เล่นรายบุคคล |
| Config server | รหัสเข้าเกม Factory Reset และการตั้งค่าแยกหมวด |
| Server data | อ่านตารางข้อมูลเกมแบบแบ่งหน้า |

ผู้ใช้ทั่วไปเห็นเฉพาะ Homepage การตรวจสิทธิ์ทำทั้งฝั่งเว็บและ API กราฟบน Homepage เปิดเฉพาะจำนวนผู้เล่นรวม ส่วนข้อมูลทรัพยากรเครื่องและ log อยู่ในหน้า Administrator

Animation ใช้ลำดับ **กล่อง → component → ข้อความ** เล่นเมื่อเปิดหน้า ไม่เล่นซ้ำตอนดึงข้อมูลอัตโนมัติ และรองรับการตั้งค่าลดการเคลื่อนไหวของอุปกรณ์

## ติดตั้งบน VPS

แนะนำ RAM อย่างน้อย **4 GiB** และพื้นที่ว่างสำหรับเกม Docker images และ backup รันบน VPS หลังเข้า SSH:

```sh
sudo apt-get update
sudo apt-get install -y git
git clone https://github.com/EldoriaLizbel/Rimworld-Together-on-VPS.git
cd Rimworld-Together-on-VPS
sh deploy.sh
```

สคริปต์ติดตั้ง Docker Engine/Compose จากคลังทางการเมื่อยังขาด สร้างค่าตั้งและรหัสผ่านเริ่มต้น ตรวจ migration แล้วเริ่มบริการ หากต้องการเตรียมเครื่องโดยยังไม่ build ใช้ `sh deploy.sh --prepare`

ตัวติดตั้งตรวจ public IPv4 ผ่าน ipify หากใช้ NAT, Floating IP หรือ DNS ให้ระบุที่อยู่สำหรับผู้เล่นเอง:

```sh
RIMWORLD_PUBLIC_HOST=203.0.113.10 sh deploy.sh
```

แทน IP ตัวอย่างด้วยที่อยู่จริง และเปิด **TCP 25555** ใน firewall/security group ของผู้ให้บริการ ผู้เล่นคนแรกที่สร้างโลกสำเร็จจะส่งโลกและ modlist ให้เซิร์ฟเวอร์ ผู้เล่นคนต่อไปต้องใช้ข้อกำหนดเกม/DLC/ม็อดของโลกนั้น

## เข้าสู่ Dashboard

รันบนเครื่องของคุณ โดยแทนบัญชีและ IP ตัวอย่างด้วยข้อมูล SSH จริง:

```sh
ssh -N -L 10005:127.0.0.1:10005 ubuntu@203.0.113.10
```

เปิด [localhost:10005](http://127.0.0.1:10005)

- บัญชีแอดมินเริ่มต้นคือ **`rimworldtogether`** ดูรหัสผ่านของการติดตั้งนั้นจาก `RIMWORLD_ADMIN_PASSWORD` ใน `.rwt-deploy/postgres.env` บน VPS
- เมื่อผู้เล่นล็อกอินเข้าเกมสำเร็จ ระบบสร้างบัญชีเว็บชื่อเดียวกัน พร้อมรหัสเริ่มต้น `password` และสิทธิ์ผู้ใช้ทั่วไป หากมีบัญชีอยู่แล้วจะคงรหัสและสิทธิ์เดิม
- ผู้ดูแลเปลี่ยนรหัสบัญชีเว็บได้จาก **Player accounts** รหัสเข้าเกมตั้งแยกใน **Config server → Game access password**
- เลือก **Remember me for 30 days** เพื่อคงการเข้าสู่ระบบบนอุปกรณ์นั้น หากไม่เลือก session ฝั่งเซิร์ฟเวอร์มีอายุสูงสุด 8 ชั่วโมง Cookie เป็นแบบ session ของเบราว์เซอร์
- การ Sign out หรือเปลี่ยนรหัสผ่านจะยกเลิก session ที่เกี่ยวข้อง ระบบเก็บเฉพาะ hash ของรหัสผ่านและ session token; การบันทึกรหัสเพื่อกรอกอัตโนมัติให้ใช้ password manager ของเบราว์เซอร์

![หน้าเข้าสู่ระบบพร้อมตัวเลือก Remember me for 30 days](docs/screenshots/sign-in.png)

ต้องการเปิด Dashboard ผ่าน public IP หรือ HTTPS อ่าน [คู่มือ Operations](docs/operations.md) ค่า bind และ proxy ตั้งได้ผ่านไฟล์ deployment ของเครื่องนั้น

## เซฟและการตั้งค่าเกม

**Player accounts → In-game players → Save history** เก็บเซฟที่ตรวจจับได้ล่าสุด **6 รุ่นต่อผู้เล่น** ดาวน์โหลดเป็น `.rws` หรือ archive ของเซิร์ฟเวอร์ และเลือกกู้คืนเฉพาะผู้เล่นได้ การกู้คืน/ลบข้อมูลผู้เล่นจะรีสตาร์ตเกมช่วงสั้น ๆ และต้องยืนยันก่อนทำงาน

Config server ใช้ **Save changes** เพื่อพักค่าที่แก้ แล้วใช้ **Restart game server** เพื่อนำค่ามาใช้ หมวดการตั้งค่ารักษาค่าร่างไว้ระหว่างสลับแท็บ

ค่าเริ่มต้นของโลกใหม่และหลัง Factory Reset:

| การกระทำ | ค่าเริ่มต้น |
| --- | --- |
| สร้าง Sites / ฐานผลิตทรัพยากร | ปิด |
| ส่ง raid ไปยังผู้เล่นอื่น | ปิด |
| ส่ง event ไปยังผู้เล่นอื่นด้วย silver | ปิด |
| สร้างถนน | เปิด |

ค่าปิดเหล่านี้มีผลถึง **Admin ในเกม** ด้วย การอัปโหลด event catalog สำหรับสร้างโลกยังทำงาน และไม่ปิดเหตุการณ์จาก storyteller ของ RimWorld ผู้ดูแลเปลี่ยนนโยบายได้ใน Config server; ค่าที่เลือกจะคงอยู่ในการรีสตาร์ตปกติ

### Factory Reset

ปุ่มนี้เริ่มโลกใหม่หลังยืนยันด้วย **`RESET WORLD`** โดยหยุดเกม สำรอง `Assets`, `Configs`, `Logs` และ `Backups` แบบส่วนตัว แล้วล้างโลก seed เซฟ ผู้เล่นในเกม modlist และประวัติข้อมูลเกม ก่อนเริ่มให้ผู้สร้างโลกคนแรกตั้งโลกใหม่

บัญชีเว็บและการตั้งค่า Docker/network ยังอยู่ ไฟล์เกมก่อนรีเซ็ตอยู่ใต้ game data mount ใน `.factory-resets/<operation-id>/` หากสำรองไม่สำเร็จ ระบบจะหยุดการรีเซ็ต

## ดูแลและอัปเดต

รันจากโฟลเดอร์ repository บน VPS:

```sh
# ตรวจสถานะและการเชื่อมต่อภายในระบบ
sh scripts/release-status.sh
sh scripts/smoke-test.sh

# ดู log เกม
docker compose --env-file .rwt-deploy/compose.env logs -f rimworld

# สำรองฐานข้อมูล หรือทั้งเกมพร้อมฐานข้อมูล
sh scripts/backup.sh --scope db
sh scripts/backup.sh --scope full --maintenance

# อัปเดตเว็บและ API จากซอร์ส โดยไม่เปลี่ยน game container
git pull --ff-only
python3 scripts/ops.py bootstrap --scope app

# ดูแผนอัปเดตจาก published release โดยใช้ SHA เต็ม 40 ตัว
sh scripts/deploy-release.sh --version <SHA40> --scope web --dry-run
```

ใช้ `--scope web` สำหรับเว็บ, `--scope app` สำหรับเว็บกับ API และ `--scope all --maintenance` เมื่อจำเป็นต้องอัปเดตทั้งระบบ การเปลี่ยน game image และ full backup ต้องมีช่วง maintenance ระบบตรวจสุขภาพหลัง deploy และเก็บข้อมูล release/backup สำหรับกู้คืน

ไฟล์เฉพาะเครื่องอยู่ใน **`.rwt-deploy/`** ซึ่งไม่ส่งขึ้น Git ได้แก่ environment/credentials, game data, backups และ release state อย่าลบ game mount หรือ PostgreSQL volume เพื่อแก้ปัญหาการเข้าสู่ระบบ

## พัฒนาและตรวจสอบ

```sh
cd frontend_1
npm ci
npm run lint
npm test
npm run build
```

ฝั่ง Python ใช้ `pytest` และ `ruff` ตาม [Quality gate](.github/workflows/ci.yml) การทดสอบที่ใช้ Docker สร้าง project/volume แยกจาก production ส่วน native packet policy tests ทำงานระหว่าง build game image

GitHub Actions ตรวจคุณภาพเมื่อ push `main` และเผยแพร่ images/manifest เมื่อผ่าน การ deploy จาก GitHub เป็น workflow แบบ manual ดู [คู่มือ GitHub Actions](docs/github-actions.md)

## เอกสารและโครงการต้นทาง

- [Operations: ติดตั้ง สำรอง กู้คืน และ deploy](docs/operations.md)
- [Homepage และเซฟรายผู้เล่น](docs/homepage-player-saves.md)
- [บัญชีอัตโนมัติและนโยบายการเล่น](docs/ui-accounts-interactions.md)
- [เวอร์ชัน Together และ animation](docs/version-and-motion.md)
- [รายละเอียดสแตกและตัวแปร](RTenv.txt)
- [RimWorld Together — โครงการทางการ](https://github.com/RimWorld-Together/Rimworld-Together)
- [ที่มาและแพตช์ native server](apps/api/native/README.md) · [Upstream license](apps/api/native/LICENSE)

ภาพหน้าเว็บใน README ใช้ข้อมูลตัวอย่างสำหรับสาธิต เครดิตภาพเกมเป็นของ RimWorld Together contributors ตามที่ระบุในหน้าเข้าสู่ระบบ
