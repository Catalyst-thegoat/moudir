const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3021;
const JWT_SECRET = 'moudir-secret-key-2024';

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database
const db = new Database(path.join(__dirname, 'moudir.db'));

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'employee',
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    department TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    date DATE NOT NULL,
    check_in TIME,
    check_out TIME,
    status TEXT DEFAULT 'present',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
  
  CREATE TABLE IF NOT EXISTS leaves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    type TEXT,
    reason TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
  
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

// Seed default admin
const adminExists = db.prepare('SELECT COUNT(*) as count FROM users WHERE username = ?').get('admin');
if (!adminExists.count) {
  const bcrypt = require('bcryptjs');
  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare('INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)').run('admin', hash, 'admin', 'المدير العام');
  console.log('✓ Default admin created: admin / admin123');
}

// ============== AUTH ROUTES ==============

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  const bcrypt = require('bcryptjs');
  
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  }
  
  const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
  
  res.json({
    success: true,
    token,
    user: { id: user.id, name: user.name, role: user.role }
  });
});

app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    res.json({ user: decoded });
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

// ============== EMPLOYEE ROUTES ==============

app.get('/api/employees', (req, res) => {
  const employees = db.prepare('SELECT id, name, email, phone, department, created_at FROM users WHERE role = "employee" ORDER BY name').all();
  res.json(employees);
});

app.post('/api/employees', (req, res) => {
  const bcrypt = require('bcryptjs');
  const { username, password, name, email, phone, department } = req.body;
  const hash = bcrypt.hashSync(password || 'password123', 10);
  
  try {
    const result = db.prepare('INSERT INTO users (username, password, role, name, email, phone, department) VALUES (?, ?, ?, ?, ?, ?, ?)').run(username, hash, 'employee', name, email, phone, department);
    res.json({ success: true, id: result.lastInsertRowid });
  } catch (e) {
    res.status(400).json({ error: 'اسم المستخدم موجود بالفعل' });
  }
});

app.put('/api/employees/:id', (req, res) => {
  const { name, email, phone, department } = req.body;
  db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, department = ? WHERE id = ?').run(name, email, phone, department, req.params.id);
  res.json({ success: true });
});

app.delete('/api/employees/:id', (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ============== ATTENDANCE ROUTES ==============

app.get('/api/attendance', (req, res) => {
  const { date, user_id, month } = req.query;
  
  let query = `
    SELECT a.*, u.name as employee_name, u.department 
    FROM attendance a 
    LEFT JOIN users u ON a.user_id = u.id 
    WHERE 1=1
  `;
  const params = [];
  
  if (date) {
    query += ' AND a.date = ?';
    params.push(date);
  }
  if (user_id) {
    query += ' AND a.user_id = ?';
    params.push(user_id);
  }
  if (month) {
    query += " AND strftime('%Y-%m', a.date) = ?";
    params.push(month);
  }
  
  query += ' ORDER BY a.date DESC, a.check_in DESC';
  
  const attendance = db.prepare(query).all(...params);
  res.json(attendance);
});

app.post('/api/attendance/check-in', (req, res) => {
  const { user_id } = req.body;
  const today = new Date().toISOString().split('T')[0];
  const now = new Date().toTimeString().split(' ')[0].substring(0, 5);
  
  // Check if already checked in today
  const existing = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(user_id, today);
  
  if (existing) {
    if (existing.check_in) {
      return res.status(400).json({ error: 'تم تسجيل الحضور بالفعل اليوم' });
    }
    db.prepare('UPDATE attendance SET check_in = ?, status = "present" WHERE id = ?').run(now, existing.id);
    return res.json({ success: true, message: 'تم تسجيل الحضور' });
  }
  
  db.prepare('INSERT INTO attendance (user_id, date, check_in, status) VALUES (?, ?, ?, "present")').run(user_id, today, now);
  res.json({ success: true, message: 'تم تسجيل الحضور بنجاح' });
});

app.post('/api/attendance/check-out', (req, res) => {
  const { user_id } = req.body;
  const today = new Date().toISOString().split('T')[0];
  const now = new Date().toTimeString().split(' ')[0].substring(0, 5);
  
  const record = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(user_id, today);
  
  if (!record) {
    return res.status(400).json({ error: 'لم يتم تسجيل الحضور صباحاً' });
  }
  
  if (record.check_out) {
    return res.status(400).json({ error: 'تم تسجيل الانصراف بالفعل' });
  }
  
  db.prepare('UPDATE attendance SET check_out = ? WHERE id = ?').run(now, record.id);
  res.json({ success: true, message: 'تم تسجيل الانصراف' });
});

app.post('/api/attendance/manual', (req, res) => {
  const { user_id, date, check_in, check_out, status, notes } = req.body;
  
  // Check existing record
  const existing = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(user_id, date);
  
  if (existing) {
    db.prepare('UPDATE attendance SET check_in = ?, check_out = ?, status = ?, notes = ? WHERE id = ?').run(check_in, check_out, status, notes, existing.id);
  } else {
    db.prepare('INSERT INTO attendance (user_id, date, check_in, check_out, status, notes) VALUES (?, ?, ?, ?, ?, ?)').run(user_id, date, check_in, check_out, status, notes);
  }
  
  res.json({ success: true });
});

// ============== LEAVES ROUTES ==============

app.get('/api/leaves', (req, res) => {
  const { user_id, status } = req.query;
  let query = `
    SELECT l.*, u.name as employee_name 
    FROM leaves l 
    LEFT JOIN users u ON l.user_id = u.id 
    WHERE 1=1
  `;
  const params = [];
  
  if (user_id) {
    query += ' AND l.user_id = ?';
    params.push(user_id);
  }
  if (status) {
    query += ' AND l.status = ?';
    params.push(status);
  }
  
  query += ' ORDER BY l.created_at DESC';
  
  const leaves = db.prepare(query).all(...params);
  res.json(leaves);
});

app.post('/api/leaves', (req, res) => {
  const { user_id, start_date, end_date, type, reason } = req.body;
  
  db.prepare('INSERT INTO leaves (user_id, start_date, end_date, type, reason) VALUES (?, ?, ?, ?, ?)').run(user_id, start_date, end_date, type, reason);
  res.json({ success: true });
});

app.put('/api/leaves/:id', (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE leaves SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

// ============== REPORTS ROUTES ==============

app.get('/api/reports/monthly', (req, res) => {
  const { month, user_id } = req.query;
  
  let query = `
    SELECT 
      u.id,
      u.name,
      u.department,
      COUNT(a.id) as total_days,
      SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present_days,
      SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absent_days,
      SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) as late_days
    FROM users u
    LEFT JOIN attendance a ON u.id = a.user_id AND strftime('%Y-%m', a.date) = ?
    WHERE u.role = 'employee'
  `;
  const params = [month];
  
  if (user_id) {
    query += ' AND u.id = ?';
    params.push(user_id);
  }
  
  query += ' GROUP BY u.id ORDER BY u.name';
  
  const report = db.prepare(query).all(...params);
  res.json(report);
});

app.get('/api/reports/summary', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const month = today.substring(0, 7);
  
  const stats = {
    total_employees: db.prepare('SELECT COUNT(*) as count FROM users WHERE role = "employee"').get().count,
    present_today: db.prepare("SELECT COUNT(*) as count FROM attendance WHERE date = ? AND status = 'present'").get(today).count,
    on_leave: db.prepare("SELECT COUNT(*) as count FROM leaves WHERE status = 'approved' AND start_date <= ? AND end_date >= ?").get(today, today).count,
    pending_leaves: db.prepare("SELECT COUNT(*) as count FROM leaves WHERE status = 'pending'").get().count,
    monthly_attendance: db.prepare("SELECT COUNT(*) as count FROM attendance WHERE strftime('%Y-%m', date) = ?").get(month).count
  };
  
  res.json(stats);
});

// ============== SETTINGS ROUTES ==============

app.get('/api/settings', (req, res) => {
  const settings = {
    company_name: db.prepare("SELECT value FROM settings WHERE key = 'company_name'").get()?.value || '',
    work_start_time: db.prepare("SELECT value FROM settings WHERE key = 'work_start_time'").get()?.value || '09:00',
    work_end_time: db.prepare("SELECT value FROM settings WHERE key = 'work_end_time'").get()?.value || '18:00',
    late_threshold: db.prepare("SELECT value FROM settings WHERE key = 'late_threshold'").get()?.value || '09:15'
  };
  res.json(settings);
});

app.post('/api/settings', (req, res) => {
  for (const [key, value] of Object.entries(req.body)) {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
  }
  res.json({ success: true });
});

// ============== HEALTH CHECK ==============

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Moudir - نظام إدارة الحضور running on port ${PORT}`);
  console.log(`👥 Employee Attendance Management System`);
});
