import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool, query } from './db.js';

dotenv.config();
const app = express();
app.use(helmet());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(morgan('dev'));

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
}

function auth(requiredRole) {
  return (req, res, next) => {
    const hdr = req.headers.authorization || '';
    const token = hdr.startsWith('Bearer ') ? hdr.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'missing token' });
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.user = payload;
      if (requiredRole && payload.role !== requiredRole) return res.status(403).json({ error: 'forbidden' });
      next();
    } catch (e) {
      return res.status(401).json({ error: 'invalid token' });
    }
  };
}

// ---- Auth
const Register = z.object({ email: z.string().email(), name: z.string().min(2), password: z.string().min(6) });
app.post('/auth/register', async (req, res) => {
  const parsed = Register.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const { email, name, password } = parsed.data;
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await query('insert into users(email, name, password_hash) values($1,$2,$3) returning id, email, name, role', [email, name, hash]);
    const user = rows[0];
    res.json({ user, token: signToken(user) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

const Login = z.object({ email: z.string().email(), password: z.string() });
app.post('/auth/login', async (req, res) => {
  const parsed = Login.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);
  const { email, password } = parsed.data;
  const { rows } = await query('select * from users where email=$1', [email]);
  const user = rows[0];
  if (!user) return res.status(401).json({ error: 'invalid credentials' });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'invalid credentials' });
  res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role }, token: signToken(user) });
});

// ---- Categories
app.get('/categories', auth(), async (req, res) => {
  const { rows } = await query('select * from categories order by name');
  res.json(rows);
});
app.post('/categories', auth('admin'), async (req, res) => {
  const name = String(req.body.name||'').trim();
  if (!name) return res.status(400).json({ error: 'name required' });
  const { rows } = await query('insert into categories(name) values($1) returning *', [name]);
  res.json(rows[0]);
});

// ---- Courses
app.get('/courses', auth(), async (req, res) => {
  const { rows } = await query(`select c.*, cat.name as category_name
                                from courses c left join categories cat on cat.id=c.category_id
                                order by c.created_at desc`);
  res.json(rows);
});

app.post('/courses', auth('admin'), async (req, res) => {
  const body = req.body || {};
  const tags = Array.isArray(body.tags) ? body.tags : [];
  const { rows } = await query(
    `insert into courses(title, description, category_id, level, duration_hours, tags, created_by)
     values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [body.title, body.description||'', body.category_id||null, body.level||'Básico', body.duration_hours||1, tags, req.user.sub]
  );
  res.json(rows[0]);
});

// ---- Lessons
app.get('/courses/:id/lessons', auth(), async (req, res) => {
  const { rows } = await query('select * from lessons where course_id=$1 order by title', [req.params.id]);
  res.json(rows);
});

app.post('/courses/:id/lessons', auth('admin'), async (req, res) => {
  const b = req.body||{};
  const { rows } = await query(
    'insert into lessons(course_id, title, type, content) values($1,$2,$3,$4) returning *',
    [req.params.id, b.title, b.type||'texto', b.content||'']
  );
  res.json(rows[0]);
});

// ---- Quizzes
app.get('/lessons/:id/quiz', auth(), async (req, res) => {
  const { rows: qrows } = await query('select * from quizzes where lesson_id=$1', [req.params.id]);
  const quizzes = [];
  for (const q of qrows) {
    const { rows: opts } = await query('select id, option_text, is_correct from quiz_options where quiz_id=$1 order by id', [q.id]);
    quizzes.push({ ...q, options: opts });
  }
  res.json(quizzes);
});

app.post('/lessons/:id/quiz', auth('admin'), async (req, res) => {
  const b = req.body||{};
  const { rows } = await query('insert into quizzes(lesson_id, question) values($1,$2) returning *', [req.params.id, b.question]);
  const quiz = rows[0];
  const options = Array.isArray(b.options) ? b.options : [];
  for (const opt of options) {
    await query('insert into quiz_options(quiz_id, option_text, is_correct) values ($1,$2,$3)', [quiz.id, opt.text, !!opt.is_correct]);
  }
  res.json(quiz);
});

// ---- Attempts
app.post('/lessons/:id/attempt', auth(), async (req, res) => {
  const b = req.body||{};
  const { rows } = await query('insert into quiz_attempts(user_id, lesson_id, score, total) values ($1,$2,$3,$4) returning *', [req.user.sub, req.params.id, b.score, b.total]);
  res.json(rows[0]);
});

// ---- Progress
app.post('/progress', auth(), async (req, res) => {
  const b = req.body||{};
  await query('insert into progress(user_id, course_id, lesson_id, completed) values($1,$2,$3,$4) on conflict(user_id, lesson_id) do update set completed=excluded.completed', [req.user.sub, b.course_id, b.lesson_id, !!b.completed]);
  res.json({ ok: true });
});

app.get('/progress/:courseId', auth(), async (req, res) => {
  const { rows } = await query('select * from progress where user_id=$1 and course_id=$2', [req.user.sub, req.params.courseId]);
  res.json(rows);
});

const port = process.env.PORT || 4000;
app.get('/healthz', (_, res) => res.json({ ok: true }));
app.listen(port, () => console.log('API listening on http://localhost:'+port));
