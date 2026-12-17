const express = require('express');
const http = require('http');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const db = require('./db');

const SECRET = process.env.JWT_SECRET || require('crypto').randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) console.warn('JWT_SECRET not set: logins reset on restart.');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const verify = (token) => jwt.verify(token, SECRET);
const auth = (req, res, next) => {
  try {
    req.userId = verify((req.headers.authorization || '').replace('Bearer ', '')).id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again.' });
  }
};
const session = (id, email) => ({ email, token: jwt.sign({ id }, SECRET, { expiresIn: '7d' }) });

// Authentication
app.post('/api/register', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
    return res.status(400).json({ error: 'Enter a valid email and a password of 8+ characters.' });
  const hash = await bcrypt.hash(password, 10);
  try {
    const r = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)').run(email, hash);
    res.status(201).json(session(Number(r.lastInsertRowid), email));
  } catch {
    res.status(409).json({ error: 'That email is already registered.' });
  }
});

app.post('/api/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password)))
    return res.status(401).json({ error: 'Wrong email or password.' });
  res.json(session(user.id, user.email));
});

// Task CRUD (every query is scoped to the logged-in user)
const clean = (body) => {
  const title = String(body.title || '').trim().slice(0, 120);
  const description = String(body.description || '').trim().slice(0, 2000);
  const status = ['todo', 'doing', 'done'].includes(body.status) ? body.status : 'todo';
  const due = /^\d{4}-\d{2}-\d{2}$/.test(body.due) ? body.due : '';
  return title ? [title, description, status, due] : null;
};
const changed = (userId) => io.to(`user:${userId}`).emit('tasks:changed');

app.get('/api/tasks', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY id DESC').all(req.userId));
});

app.post('/api/tasks', auth, (req, res) => {
  const values = clean(req.body);
  if (!values) return res.status(400).json({ error: 'Title is required.' });
  const r = db.prepare('INSERT INTO tasks (title, description, status, due, user_id) VALUES (?, ?, ?, ?, ?)')
    .run(...values, req.userId);
  changed(req.userId);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.put('/api/tasks/:id', auth, (req, res) => {
  const values = clean(req.body);
  if (!values) return res.status(400).json({ error: 'Title is required.' });
  const r = db.prepare('UPDATE tasks SET title=?, description=?, status=?, due=? WHERE id=? AND user_id=?')
    .run(...values, Number(req.params.id), req.userId);
  if (!r.changes) return res.status(404).json({ error: 'Task not found.' });
  changed(req.userId);
  res.json({ ok: true });
});

app.delete('/api/tasks/:id', auth, (req, res) => {
  const r = db.prepare('DELETE FROM tasks WHERE id=? AND user_id=?').run(Number(req.params.id), req.userId);
  if (!r.changes) return res.status(404).json({ error: 'Task not found.' });
  changed(req.userId);
  res.status(204).end();
});

// Real-time updates
io.use((socket, next) => {
  try {
    socket.join(`user:${verify(socket.handshake.auth.token).id}`);
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
