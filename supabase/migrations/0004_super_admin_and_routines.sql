-- Super Admin capabilities: routines, system settings, staff salaries, marksheet remarks, and extra audit coverage.

-- ---------------------------------------------------------------- routines (Super Admin creates/edits; others read)
create table if not exists routines (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references academic_sessions(id),
  kind text not null check (kind in ('class','exam')),
  class_id uuid not null references classes(id),
  section_id uuid references sections(id),
  exam_id uuid references exams(id),
  day_of_week text check (day_of_week is null or day_of_week in ('sat','sun','mon','tue','wed','thu','fri')),
  exam_date date,
  period_no int not null default 1 check (period_no >= 1),
  start_time text not null,
  end_time text not null,
  subject_id uuid references subjects(id),
  subject_name text,
  teacher_id uuid references teachers(id),
  room text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid
);
create index if not exists routines_session_class_idx on routines (session_id, kind, class_id, section_id);
create index if not exists routines_teacher_idx on routines (teacher_id);

-- ---------------------------------------------------------------- system_settings (Super Admin only writes; admins/server read)
create table if not exists system_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- ---------------------------------------------------------------- salary_payments (Admin/Super Admin manages; teacher reads own)
create table if not exists salary_payments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid references teachers(id),
  staff_name text not null,
  designation text,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  basic_amount numeric(10,2) not null default 0 check (basic_amount >= 0),
  bonus numeric(10,2) not null default 0 check (bonus >= 0),
  deduction numeric(10,2) not null default 0 check (deduction >= 0),
  net_amount numeric(10,2) not null default 0 check (net_amount >= 0),
  method text not null default 'cash' check (method in ('cash','bkash','nagad','bank')),
  paid_on date,
  status text not null default 'pending' check (status in ('pending','paid')),
  note text,
  ledger_entry_id uuid references ledger_entries(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid
);
create index if not exists salary_payments_month_idx on salary_payments (month desc, status);
create index if not exists salary_payments_teacher_idx on salary_payments (teacher_id);

-- ---------------------------------------------------------------- results enhancements (remarks & Play/Nursery comments)
alter table results add column if not exists remarks text;
alter table results add column if not exists comment_level text;

-- ---------------------------------------------------------------- triggers (updated_at & audit)
do $$
declare t text;
begin
  foreach t in array array['routines','system_settings','salary_payments']
  loop
    execute format('drop trigger if exists set_updated_at_%1$s on %1$s', t);
    execute format('create trigger set_updated_at_%1$s before update on %1$s for each row execute function set_updated_at()', t);
  end loop;

  foreach t in array array['routines','system_settings','salary_payments','classes','sections','subjects','grade_scales','grade_scale_items','fee_structures','admission_cycles']
  loop
    execute format('drop trigger if exists audit_%1$s on %1$s', t);
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s for each row execute function write_audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- RLS
alter table routines enable row level security;
alter table system_settings enable row level security;
alter table salary_payments enable row level security;

-- routines: everyone sees published routines; admins see all; ONLY super admin writes.
create policy routines_read on routines for select
  using (is_published or is_admin());
create policy routines_super_write on routines for all to authenticated
  using (is_super_admin()) with check (is_super_admin());

-- system_settings: admins read; ONLY super admin writes.
create policy sys_settings_read on system_settings for select to authenticated
  using (is_admin());
create policy sys_settings_super_write on system_settings for all to authenticated
  using (is_super_admin()) with check (is_super_admin());

-- salary_payments: admins manage all; teachers read their own.
create policy salary_read on salary_payments for select to authenticated
  using (
    is_admin()
    or exists (select 1 from teachers t where t.id = teacher_id and t.profile_id = (select auth.uid()))
  );
create policy salary_admin_write on salary_payments for all to authenticated
  using (is_admin()) with check (is_admin());

-- default system config row
insert into system_settings (key, value) values (
  'config',
  '{
    "schoolNameBn": "তারাগঞ্জ শিশু নিকেতন",
    "schoolNameEn": "Taragonj Shishu Niketon",
    "eiin": "131028",
    "addressBn": "তারাগঞ্জ উপজেলা, রংপুর",
    "addressEn": "Taragonj Upazila, Rangpur",
    "phones": ["01925491403", "01309131028"],
    "email": "shishuniketontaragonj@gmail.com",
    "copyright": "তারাগঞ্জ শিশু নিকেতন। সর্বস্বত্ব সংরক্ষিত।",
    "requireResultVerification": false,
    "withholdResultOnFeeDue": false,
    "defaultPassPercent": 33,
    "defaultAllowDecimal": false,
    "defaultFourthSubject": true,
    "tieBreakerOrder": "marks_gpa_roll",
    "headSignatureLabel": "প্রধান শিক্ষক",
    "classTeacherSignatureLabel": "শ্রেণি শিক্ষক"
  }'::jsonb
) on conflict (key) do nothing;
