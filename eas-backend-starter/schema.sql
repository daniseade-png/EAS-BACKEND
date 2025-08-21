-- Minimal schema for EAS Academy
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  role text not null default 'tech', -- 'tech' | 'admin'
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null
);

create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  category_id uuid references categories(id) on delete set null,
  level text default 'Básico',
  duration_hours int default 1,
  tags text[] default '{}',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  type text not null default 'texto', -- texto | enlace | archivo
  content text default ''
);

create table if not exists resources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid references lessons(id) on delete cascade,
  kind text not null, -- link | file
  label text,
  url text not null
);

create table if not exists quizzes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid references lessons(id) on delete cascade,
  question text not null
);

create table if not exists quiz_options (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid references quizzes(id) on delete cascade,
  option_text text not null,
  is_correct boolean not null default false
);

create table if not exists quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  lesson_id uuid references lessons(id) on delete cascade,
  score int not null,
  total int not null,
  created_at timestamptz not null default now()
);

create table if not exists progress (
  user_id uuid references users(id) on delete cascade,
  course_id uuid references courses(id) on delete cascade,
  lesson_id uuid references lessons(id) on delete cascade,
  completed boolean not null default false,
  primary key (user_id, lesson_id)
);

-- Convenience view for percent progress per course
create or replace view course_progress as
select p.user_id, l.course_id, 100.0 * sum(case when p.completed then 1 else 0 end)::float / nullif(count(*),0) as pct
from progress p
join lessons l on l.id = p.lesson_id
group by p.user_id, l.course_id;
