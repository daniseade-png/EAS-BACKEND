# EAS Academy — Backend Starter (Express + Postgres + JWT)

### 1) Requisitos
- Node 18+
- Postgres 14+
- Crear DB: `createdb eas_academy`
- Extensiones recomendadas: `CREATE EXTENSION IF NOT EXISTS pgcrypto;` para `gen_random_uuid()`

### 2) Configura variables
```bash
cp .env.example .env
# edita DATABASE_URL y JWT_SECRET
```

### 3) Instala y crea esquema
```bash
npm install
npm run db:init
```

### 4) Arranca el servidor
```bash
npm run dev
# API en http://localhost:4000
```

### 5) Rutas principales
- POST `/auth/register` { email, name, password }
- POST `/auth/login` { email, password }
- GET  `/categories` (Bearer token)
- POST `/categories` (admin)
- GET  `/courses` (listar)
- POST `/courses` (admin)
- GET  `/courses/:id/lessons`
- POST `/courses/:id/lessons` (admin)
- GET  `/lessons/:id/quiz`
- POST `/lessons/:id/quiz` (admin) cuerpo: { question, options:[{text, is_correct}] }
- POST `/lessons/:id/attempt` { score, total }
- POST `/progress` { course_id, lesson_id, completed }
- GET  `/progress/:courseId`

### 6) Conectar con el frontend
- Reemplaza llamadas a `localStorage` por `fetch` a la API.
- Tras login, guarda `token` y úsalo como `Authorization: Bearer <token>`.
- Crea adaptadores (ejemplo en la UI): `Admin.saveCourse` → POST `/courses`.

### 7) Producción
- Usa HTTPS detrás de Nginx/Traefik.
- Almacena archivos en S3/Cloud Storage; guarda solo URLs en `resources`.
- Activa backups y rotación de logs.
