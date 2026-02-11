# 👥 Moudir - نظام إدارة الحضور والانصراف

**نظام متكامل لإدارة الحضور والانصراف للموظفين**

---

## 🇲🇦 مميزات النظام

- ✅ **تسجيل الحضور والانصراف** - تلقائي ويدوي
- ✅ **إدارة الموظفون** - إضافة وتعديل وحذف
- ✅ **طلبات الإجازة** - تقديم واعتماد ورفض
- ✅ **التقارير الشهرية** - إحصائيات الغياب والحضور
- ✅ **واجهة عربية** - دعم كامل للغة العربية
- ✅ **نظام مصادقة** - تسجيل دخول آمن

---

## 🚀 التشغيل

```bash
cd moudir
npm install
npm start
```

افتح: http://localhost:3021

**تسجيل الدخول الافتراضي:** `admin` / `admin123`

---

## 🛠️ التقنيات

- **Backend:** Node.js + Express
- **Database:** SQLite (better-sqlite3)
- **Auth:** JWT + bcryptjs
- **Frontend:** Vanilla JS + Bootstrap 5

---

## 📁 الهيكل

```
moudir/
├── server.js           # الخادم الرئيسي + Routes
├── public/
│   └── index.html    # واجهة المستخدم
├── package.json
└── moudir.db        # قاعدة البيانات
```

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | تسجيل الدخول |
| GET | `/api/employees` | قائمة الموظين |
| POST | `/api/employees` | إضافة موظف |
| GET | `/api/attendance` | سجل الحضور |
| POST | `/api/attendance/check-in` | تسجيل حضور |
| POST | `/api/attendance/check-out` | تسجيل انصراف |
| GET | `/api/leaves` | الإجازات |
| POST | `/api/leaves` | طلب إجازة |
| GET | `/api/reports/monthly` | تقرير شهري |

---

## 🏢 للمؤسسات المغربية

- **واجهة عربية كاملة** (RTL)
- **دعم التوقيت المغربي**
- **تصدير التقارير**

---

## 📄 رخصة

MIT
