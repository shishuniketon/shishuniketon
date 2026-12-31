-- Taragonj Shishu Niketon: core schema (identity, academic, exams, marks, results, audit)
-- Deny-by-default RLS. Academic records are deactivated, never deleted.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
create type user_role as enum ('super_admin','admin','teacher','student','guardian');
create type eval_type as enum ('gpa','marks','comment');
create type pass_mode as enum ('total','per_component');
create type exam_status as enum ('draft','mark_collection','review','approved','published');
create type mark_status as enum ('value','absent','missing_confirmed');
create type submission_status as enum ('draft','submitted','approved');
create type result_status as enum ('pass','fail','incomplete','withheld');
create type upload_status as enum ('received','rejected','needs_decision','confirmed','committed','cancelled');

-- ---------------------------------------------------------------- common triggers
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

-- ---------------------------------------------------------------- identity
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null,
  full_name text not null,
  full_name_bn text,
  phone text,
  email text,
  photo_path text,
  must_change_password boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create or replace function auth_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;
create or replace function is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth_role() = 'super_admin', false)
$$;
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth_role() in ('admin','super_admin'), false)
$$;

-- ---------------------------------------------------------------- academic
create table academic_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_current boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create unique index one_current_session on academic_sessions (is_current) where is_current;

create table classes (
  id uuid primary key default gen_random_uuid(),
  name text not null, name_bn text,
  display_order int not null default 0,
  eval_type eval_type not null default 'gpa',
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id),
  name text not null, name_bn text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (class_id, name)
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, name_bn text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id),
  group_id uuid references groups(id),
  name text not null, name_bn text,
  code text,
  is_optional boolean not null default false,
  display_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create index subjects_class_idx on subjects (class_id) where is_active;

create table subject_components (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id),
  kind text not null check (kind in ('mcq','cq','practical','viva','total')),
  default_full_marks numeric(6,2) not null check (default_full_marks > 0),
  display_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (subject_id, kind)
);

-- ---------------------------------------------------------------- people
create table students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references profiles(id),
  student_code text not null unique,
  name text not null, name_bn text,
  father_name text, mother_name text,
  date_of_birth date, gender text,
  birth_reg_no text,
  photo_path text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table guardians (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references profiles(id),
  name text not null,
  phone text, whatsapp text, email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table student_guardians (
  student_id uuid not null references students(id),
  guardian_id uuid not null references guardians(id),
  relation text,
  primary key (student_id, guardian_id)
);

create table teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references profiles(id),
  designation text, qualification text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  session_id uuid not null references academic_sessions(id),
  class_id uuid not null references classes(id),
  section_id uuid not null references sections(id),
  group_id uuid references groups(id),
  roll int not null check (roll > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (student_id, session_id),
  unique (session_id, class_id, section_id, roll)
);
create index enrollments_scs_idx on enrollments (class_id, section_id, session_id);

create table teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references teachers(id),
  session_id uuid not null references academic_sessions(id),
  class_id uuid not null references classes(id),
  section_id uuid references sections(id),      -- null = all sections
  subject_id uuid references subjects(id),      -- null = all subjects (full-class access)
  is_class_teacher boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create index teacher_assignments_idx on teacher_assignments (teacher_id, session_id);

-- RLS helpers
create or replace function teaches(p_class uuid, p_section uuid, p_subject uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from teacher_assignments ta
    join teachers t on t.id = ta.teacher_id
    where t.profile_id = auth.uid() and t.is_active
      and ta.class_id = p_class
      and (ta.section_id is null or ta.section_id = p_section)
      and (ta.subject_id is null or ta.subject_id = p_subject)
  )
$$;
create or replace function teaches_class(p_class uuid, p_section uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from teacher_assignments ta
    join teachers t on t.id = ta.teacher_id
    where t.profile_id = auth.uid() and t.is_active
      and ta.class_id = p_class
      and (ta.section_id is null or ta.section_id = p_section)
  )
$$;
create or replace function guardian_of(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from student_guardians sg
    join guardians g on g.id = sg.guardian_id
    where sg.student_id = p_student and g.profile_id = auth.uid()
  )
$$;
create or replace function is_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from students s where s.id = p_student and s.profile_id = auth.uid())
$$;

-- ---------------------------------------------------------------- exams
create table grade_scales (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create unique index one_default_scale on grade_scales (is_default) where is_default;

create table grade_scale_items (
  id uuid primary key default gen_random_uuid(),
  scale_id uuid not null references grade_scales(id) on delete cascade,
  min_percent numeric(5,2) not null check (min_percent between 0 and 100),
  grade text not null,
  gp numeric(3,2) not null,
  is_fail boolean not null default false,
  unique (scale_id, min_percent)
);

create table exams (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references academic_sessions(id),
  name text not null, name_bn text,
  exam_type text not null,
  start_date date, end_date date,
  scale_id uuid references grade_scales(id),
  default_pass_percent numeric(5,2) not null default 33 check (default_pass_percent between 0 and 100),
  pass_mode pass_mode not null default 'total',
  allow_decimal boolean not null default false,
  weight_percent numeric(5,2) check (weight_percent between 0 and 100),
  status exam_status not null default 'draft',
  template_version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table exam_classes (
  exam_id uuid not null references exams(id),
  class_id uuid not null references classes(id),
  primary key (exam_id, class_id)
);

create table exam_subjects (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams(id),
  subject_id uuid not null references subjects(id),
  pass_percent numeric(5,2) check (pass_percent between 0 and 100),   -- null = exam default
  pass_mode pass_mode,                                                 -- null = exam default
  unique (exam_id, subject_id)
);
create index exam_subjects_idx on exam_subjects (exam_id, subject_id);

create table exam_components (
  id uuid primary key default gen_random_uuid(),
  exam_subject_id uuid not null references exam_subjects(id),
  component_id uuid not null references subject_components(id),
  full_marks numeric(6,2) not null check (full_marks > 0),
  pass_percent numeric(5,2) check (pass_percent between 0 and 100),
  unique (exam_subject_id, component_id)
);

-- ---------------------------------------------------------------- marks
create table subject_submissions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams(id),
  class_id uuid not null references classes(id),
  section_id uuid not null references sections(id),
  subject_id uuid not null references subjects(id),
  status submission_status not null default 'draft',
  submitted_by uuid, submitted_at timestamptz,
  approved_by uuid, approved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (exam_id, section_id, subject_id)
);

create table mark_entries (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams(id),
  enrollment_id uuid not null references enrollments(id),
  subject_id uuid not null references subjects(id),
  component_id uuid not null references subject_components(id),
  marks numeric(6,2) check (marks >= 0),
  status mark_status not null default 'value',
  row_version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (exam_id, enrollment_id, subject_id, component_id),
  check ((status = 'value' and marks is not null) or (status <> 'value' and marks is null))
);
create index mark_entries_exam_subject_idx on mark_entries (exam_id, subject_id);
create index mark_entries_enrollment_idx on mark_entries (enrollment_id);

-- Enforce the upper bound (full marks) in the database too.
create or replace function check_mark_upper_bound() returns trigger language plpgsql as $$
declare v_full numeric;
begin
  if new.marks is null then return new; end if;
  select ec.full_marks into v_full
  from exam_components ec
  join exam_subjects es on es.id = ec.exam_subject_id
  where es.exam_id = new.exam_id and es.subject_id = new.subject_id and ec.component_id = new.component_id;
  if v_full is null then
    raise exception 'component is not part of this exam' using errcode = '23514';
  end if;
  if new.marks > v_full then
    raise exception 'marks % exceed full marks %', new.marks, v_full using errcode = '23514';
  end if;
  new.row_version := case when tg_op = 'UPDATE' then old.row_version + 1 else 1 end;
  return new;
end $$;
create trigger mark_entries_bound before insert or update on mark_entries
  for each row execute function check_mark_upper_bound();

create table mark_uploads (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams(id),
  class_id uuid not null references classes(id),
  section_id uuid references sections(id),
  template_version int not null,
  file_path text not null,
  idempotency_key text not null unique,
  status upload_status not null default 'received',
  row_count int not null default 0,
  error_count int not null default 0,
  uploaded_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table mark_upload_rows (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references mark_uploads(id) on delete cascade,
  enrollment_id uuid references enrollments(id),
  subject_id uuid references subjects(id),
  component_id uuid references subject_components(id),
  row_no int not null, col_no int not null,
  marks numeric(6,2),
  status mark_status,
  is_missing boolean not null default false,
  keep_missing boolean
);
create index mark_upload_rows_upload_idx on mark_upload_rows (upload_id);

create table mark_upload_issues (
  id uuid primary key default gen_random_uuid(),
  upload_id uuid not null references mark_uploads(id) on delete cascade,
  code text not null,
  severity text not null check (severity in ('error','warning')),
  row_no int, col_no int,
  message text not null
);
create index mark_upload_issues_upload_idx on mark_upload_issues (upload_id);

-- ---------------------------------------------------------------- results
create table results (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references exams(id),
  enrollment_id uuid not null references enrollments(id),
  total_marks numeric(8,2), full_marks numeric(8,2), percent numeric(7,4),
  gpa numeric(3,2), grade text,
  status result_status not null,
  class_position int, section_position int,
  calc_version int not null default 1,
  verify_token text unique default encode(gen_random_bytes(24), 'hex'),
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (exam_id, enrollment_id)
);
create index results_exam_idx on results (exam_id);

create table result_subjects (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references results(id) on delete cascade,
  subject_id uuid not null references subjects(id),
  total numeric(7,2), full_marks numeric(7,2), percent numeric(7,4),
  grade text, gp numeric(3,2),
  passed boolean, absent boolean not null default false, missing boolean not null default false,
  unique (result_id, subject_id)
);

create table result_versions (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references results(id),
  calc_version int not null,
  snapshot jsonb not null,
  superseded_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- audit
create table audit_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  table_name text not null,
  row_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb
);
create index audit_logs_table_idx on audit_logs (table_name, at desc);

create or replace function write_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb; v_id text;
begin
  if tg_op in ('UPDATE','DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then v_new := to_jsonb(new); end if;
  v_id := coalesce(v_new->>'id', v_old->>'id');
  insert into audit_logs(table_name, row_id, action, old_data, new_data)
  values (tg_table_name, v_id, tg_op, v_old, v_new);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['mark_entries','results','profiles','students','guardians','teachers',
    'enrollments','exams','exam_subjects','exam_components','subject_submissions','teacher_assignments']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s
                    for each row execute function write_audit()', t);
  end loop;
end $$;

-- updated_at triggers for every table that has the column
do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema='public' and column_name='updated_by'
  loop
    execute format('create trigger set_updated_at_%1$s before update on %1$s
                    for each row execute function set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname='public'
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- audit: super admin reads, nobody writes directly (triggers are security definer)
create policy audit_read on audit_logs for select using (is_super_admin());

-- profiles
create policy profiles_self_read on profiles for select using (id = auth.uid() or is_admin());
create policy profiles_admin_write on profiles for all using (is_admin()) with check (is_admin());
-- Only a super admin may create or change admin / super_admin accounts.
create policy profiles_no_admin_escalation on profiles as restrictive for all
  using (is_super_admin() or role not in ('admin','super_admin') or id = auth.uid())
  with check (is_super_admin() or role not in ('admin','super_admin'));

-- Setup tables: any signed-in staff may read; admins write.
do $$
declare t text;
begin
  foreach t in array array['academic_sessions','classes','sections','groups','subjects','subject_components',
    'grade_scales','grade_scale_items','exams','exam_classes','exam_subjects','exam_components']
  loop
    execute format('create policy %1$s_read on %1$s for select using (auth.uid() is not null)', t);
    execute format('create policy %1$s_write on %1$s for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- people
create policy students_read on students for select using (
  is_admin() or is_student(id) or guardian_of(id)
  or exists (select 1 from enrollments e where e.student_id = students.id and teaches_class(e.class_id, e.section_id))
);
create policy students_write on students for all using (is_admin()) with check (is_admin());

create policy guardians_read on guardians for select using (
  is_admin() or profile_id = auth.uid()
  or exists (select 1 from student_guardians sg join enrollments e on e.student_id = sg.student_id
             where sg.guardian_id = guardians.id and teaches_class(e.class_id, e.section_id))
);
create policy guardians_write on guardians for all using (is_admin()) with check (is_admin());

create policy sg_read on student_guardians for select using (is_admin() or guardian_of(student_id) or is_student(student_id));
create policy sg_write on student_guardians for all using (is_admin()) with check (is_admin());

create policy teachers_read on teachers for select using (is_admin() or profile_id = auth.uid());
create policy teachers_write on teachers for all using (is_admin()) with check (is_admin());

create policy enrollments_read on enrollments for select using (
  is_admin() or is_student(student_id) or guardian_of(student_id) or teaches_class(class_id, section_id)
);
create policy enrollments_write on enrollments for all using (is_admin()) with check (is_admin());

create policy ta_read on teacher_assignments for select using (
  is_admin() or exists (select 1 from teachers t where t.id = teacher_id and t.profile_id = auth.uid())
);
create policy ta_write on teacher_assignments for all using (is_admin()) with check (is_admin());

-- marks: teachers write only assigned subjects, only while the subject is still a draft.
create policy marks_read on mark_entries for select using (
  is_admin()
  or exists (select 1 from enrollments e where e.id = enrollment_id and teaches(e.class_id, e.section_id, subject_id))
  or exists (select 1 from enrollments e join exams x on x.id = mark_entries.exam_id
             where e.id = enrollment_id and x.status = 'published'
               and (is_student(e.student_id) or guardian_of(e.student_id)))
);
create policy marks_admin_write on mark_entries for all using (is_admin()) with check (is_admin());
create policy marks_teacher_write on mark_entries for all
  using (
    exists (select 1 from enrollments e where e.id = enrollment_id and teaches(e.class_id, e.section_id, subject_id)
            and not exists (select 1 from subject_submissions ss
                            where ss.exam_id = mark_entries.exam_id and ss.section_id = e.section_id
                              and ss.subject_id = mark_entries.subject_id and ss.status <> 'draft'))
  )
  with check (
    exists (select 1 from enrollments e where e.id = enrollment_id and teaches(e.class_id, e.section_id, subject_id)
            and not exists (select 1 from subject_submissions ss
                            where ss.exam_id = mark_entries.exam_id and ss.section_id = e.section_id
                              and ss.subject_id = mark_entries.subject_id and ss.status <> 'draft'))
  );

create policy submissions_read on subject_submissions for select using (
  is_admin() or teaches(class_id, section_id, subject_id)
);
create policy submissions_admin_write on subject_submissions for all using (is_admin()) with check (is_admin());
-- Teachers submit via a server function (service role); no direct teacher write policy.

create policy uploads_read on mark_uploads for select using (is_admin() or uploaded_by = auth.uid());
create policy upload_rows_read on mark_upload_rows for select using (
  exists (select 1 from mark_uploads u where u.id = upload_id and (is_admin() or u.uploaded_by = auth.uid()))
);
create policy upload_issues_read on mark_upload_issues for select using (
  exists (select 1 from mark_uploads u where u.id = upload_id and (is_admin() or u.uploaded_by = auth.uid()))
);
-- Uploads are written by server code only (service role bypasses RLS).

-- results: server writes only; readers see published results for their own child.
create policy results_read on results for select using (
  is_admin()
  or exists (select 1 from enrollments e where e.id = enrollment_id and teaches_class(e.class_id, e.section_id))
  or (is_published and exists (select 1 from enrollments e where e.id = enrollment_id
                               and (is_student(e.student_id) or guardian_of(e.student_id))))
);
create policy result_subjects_read on result_subjects for select using (
  exists (select 1 from results r where r.id = result_id)   -- inherits results RLS
);
create policy result_versions_read on result_versions for select using (is_admin());
