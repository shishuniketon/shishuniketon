-- Remaining tables from the TRD: workflow, notifications, CMS, admission, attendance, fees, messaging.
-- Deny-by-default RLS. Public reads only see published content.

-- ---------------------------------------------------------------- workflow
create table change_requests (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('leave','mark_correction','profile_update','class_subject_change','other')),
  requester_id uuid not null references profiles(id),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  payload jsonb not null default '{}'::jsonb,
  reason text,
  reviewer_id uuid references profiles(id),
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create index change_requests_status_idx on change_requests (status, created_at desc);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  kind text not null,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, is_read, created_at desc);

-- ---------------------------------------------------------------- messaging
create table message_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  body text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table message_log (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('whatsapp','email')),
  template_key text,
  student_id uuid references students(id),
  guardian_id uuid references guardians(id),
  recipient text,
  body text not null,
  status text not null default 'prepared' check (status in ('prepared','sent','failed')),
  sent_by uuid references profiles(id),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index message_log_student_idx on message_log (student_id, created_at desc);

create table email_queue (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  subject text not null,
  body_html text not null,
  attachment_path text,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts int not null default 0,
  last_error text,
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_queue_due_idx on email_queue (status, send_after);

-- ---------------------------------------------------------------- CMS
create table site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table site_sections (
  id uuid primary key default gen_random_uuid(),
  page text not null default 'home',
  type text not null,
  position int not null default 0,
  content jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published')),
  is_visible boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table footer_items (
  id uuid primary key default gen_random_uuid(),
  grp text not null default 'links',
  label text not null,
  url text,
  position int not null default 0,
  status text not null default 'published' check (status in ('draft','published')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  body_html text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  category text not null default 'general',
  file_path text,
  is_ticker boolean not null default false,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create index notices_pub_idx on notices (status, published_at desc);

create table events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_on date not null,
  ends_on date,
  status text not null default 'draft' check (status in ('draft','published')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table gallery_items (
  id uuid primary key default gen_random_uuid(),
  album text,
  caption text,
  file_path text not null,
  position int not null default 0,
  status text not null default 'published' check (status in ('draft','published')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

-- ---------------------------------------------------------------- admission
create table admission_cycles (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references academic_sessions(id),
  name text not null,
  opens_on date not null,
  closes_on date not null,
  fee numeric(10,2) not null default 0,
  rules text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  check (closes_on >= opens_on)
);

create table admission_seats (
  cycle_id uuid not null references admission_cycles(id),
  class_id uuid not null references classes(id),
  seats int not null check (seats >= 0),
  primary key (cycle_id, class_id)
);

create table admission_applications (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references admission_cycles(id),
  application_no text not null unique,
  class_id uuid not null references classes(id),
  student_name text not null, student_name_bn text,
  date_of_birth date, gender text,
  birth_reg_no text,
  father_name text, mother_name text, father_occupation text, mother_occupation text,
  phone text, whatsapp text, email text, address text,
  previous_school text,
  status text not null default 'submitted' check (status in ('submitted','under_review','test','selected','waitlisted','rejected','confirmed')),
  is_duplicate boolean not null default false,
  student_id uuid references students(id),
  status_token text not null default encode(gen_random_bytes(12), 'hex'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);
create index admission_birth_idx on admission_applications (birth_reg_no);
create index admission_cycle_idx on admission_applications (cycle_id, status);

create table admission_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references admission_applications(id),
  kind text not null check (kind in ('photo','birth_certificate','previous_result','transfer_certificate','other')),
  file_path text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- attendance
create table attendance (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references enrollments(id),
  on_date date not null,
  status text not null check (status in ('present','absent','late','leave')),
  note text,
  marked_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (enrollment_id, on_date)
);
create index attendance_date_idx on attendance (on_date);

create table staff_attendance (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references teachers(id),
  on_date date not null,
  status text not null check (status in ('present','absent','late','leave')),
  note text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (teacher_id, on_date)
);

create table holidays (
  id uuid primary key default gen_random_uuid(),
  on_date date not null unique,
  title text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

-- ---------------------------------------------------------------- fees
create table fee_structures (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id),
  session_id uuid not null references academic_sessions(id),
  kind text not null check (kind in ('admission','monthly','exam','session','misc')),
  name text not null,
  amount numeric(10,2) not null check (amount >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table waivers (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id),
  session_id uuid not null references academic_sessions(id),
  kind text not null check (kind in ('percent','amount')),
  value numeric(10,2) not null check (value >= 0),
  reason text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table fee_invoices (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references enrollments(id),
  fee_structure_id uuid references fee_structures(id),
  title text not null,
  period text,
  amount numeric(10,2) not null check (amount >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),
  due_on date,
  status text not null default 'due' check (status in ('due','partial','paid','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid,
  unique (enrollment_id, fee_structure_id, period)
);
create index fee_invoices_status_idx on fee_invoices (status, due_on);

create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references fee_invoices(id),
  receipt_no text not null unique,
  amount numeric(10,2) not null check (amount > 0),
  method text not null default 'cash' check (method in ('cash','bkash','nagad','bank')),
  paid_on date not null default current_date,
  received_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

create table ledger_entries (
  id uuid primary key default gen_random_uuid(),
  on_date date not null default current_date,
  kind text not null check (kind in ('income','expense')),
  category text not null,
  description text,
  amount numeric(12,2) not null check (amount > 0),
  payment_id uuid references payments(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid, updated_by uuid
);

-- ---------------------------------------------------------------- triggers
do $$
declare t text;
begin
  for t in select table_name from information_schema.columns
           where table_schema='public' and column_name='updated_by'
             and table_name in ('change_requests','message_templates','site_sections','footer_items','pages','notices','events',
               'gallery_items','admission_cycles','admission_applications','attendance','staff_attendance','holidays',
               'fee_structures','waivers','fee_invoices','payments','ledger_entries')
  loop
    execute format('create trigger set_updated_at_%1$s before update on %1$s
                    for each row execute function set_updated_at()', t);
  end loop;
  foreach t in array array['change_requests','notices','pages','site_sections','site_settings','payments','fee_invoices',
    'waivers','ledger_entries','admission_applications']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s
                    for each row execute function write_audit()', t);
  end loop;
end $$;

-- A payment keeps its invoice status in step.
create or replace function sync_invoice_status() returns trigger language plpgsql security definer set search_path = public as $$
declare v_paid numeric; v_due numeric; v_id uuid;
begin
  v_id := coalesce(new.invoice_id, old.invoice_id);
  select coalesce(sum(amount),0) into v_paid from payments where invoice_id = v_id;
  select amount - discount into v_due from fee_invoices where id = v_id;
  update fee_invoices set status = case when v_paid >= v_due then 'paid' when v_paid > 0 then 'partial' else 'due' end
  where id = v_id and status <> 'cancelled';
  return null;
end $$;
create trigger payments_sync after insert or update or delete on payments for each row execute function sync_invoice_status();

-- ---------------------------------------------------------------- RLS
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname='public'
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- change requests: requester sees own, admins see and decide all
create policy cr_read on change_requests for select using (requester_id = auth.uid() or is_admin());
create policy cr_insert on change_requests for insert with check (requester_id = auth.uid() and status = 'pending');
create policy cr_admin on change_requests for update using (is_admin()) with check (is_admin());

create policy notif_read on notifications for select using (user_id = auth.uid());
create policy notif_mark on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy mt_read on message_templates for select using (auth.uid() is not null);
create policy mt_write on message_templates for all using (is_admin()) with check (is_admin());
create policy ml_read on message_log for select using (is_admin() or sent_by = auth.uid());
create policy ml_write on message_log for insert with check (auth.uid() is not null);
create policy ml_update on message_log for update using (is_admin() or sent_by = auth.uid());
-- email_queue: server only (no policies)

-- CMS: the public reads published content only; admins read and write everything
create policy ss_read on site_settings for select using (true);
create policy ss_write on site_settings for all using (is_admin()) with check (is_admin());
do $$
declare t text;
begin
  foreach t in array array['site_sections','footer_items','pages','notices','events','gallery_items']
  loop
    execute format('create policy %1$s_read on %1$s for select using (status = ''published'' or is_admin())', t);
    execute format('create policy %1$s_write on %1$s for all using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- admission: applicants are anonymous, so inserts and status checks go through server code (service role)
create policy ac_read on admission_cycles for select using (is_active or is_admin());
create policy ac_write on admission_cycles for all using (is_admin()) with check (is_admin());
create policy as_read on admission_seats for select using (true);
create policy as_write on admission_seats for all using (is_admin()) with check (is_admin());
create policy aa_admin on admission_applications for all using (is_admin()) with check (is_admin());
create policy ad_admin on admission_documents for all using (is_admin()) with check (is_admin());

-- attendance: teachers for their own class, guardians and students for their own record
create policy att_read on attendance for select using (
  is_admin()
  or exists (select 1 from enrollments e where e.id = enrollment_id
             and (teaches_class(e.class_id, e.section_id) or is_student(e.student_id) or guardian_of(e.student_id)))
);
create policy att_teacher_write on attendance for all
  using (is_admin() or exists (select 1 from enrollments e where e.id = enrollment_id and teaches_class(e.class_id, e.section_id)))
  with check (is_admin() or exists (select 1 from enrollments e where e.id = enrollment_id and teaches_class(e.class_id, e.section_id)));
create policy satt_admin on staff_attendance for all using (is_admin()) with check (is_admin());
create policy hol_read on holidays for select using (true);
create policy hol_write on holidays for all using (is_admin()) with check (is_admin());

-- fees: admin writes; students and guardians read their own
create policy fs_read on fee_structures for select using (auth.uid() is not null);
create policy fs_write on fee_structures for all using (is_admin()) with check (is_admin());
create policy wv_admin on waivers for all using (is_admin()) with check (is_admin());
create policy fi_read on fee_invoices for select using (
  is_admin() or exists (select 1 from enrollments e where e.id = enrollment_id and (is_student(e.student_id) or guardian_of(e.student_id)))
);
create policy fi_write on fee_invoices for all using (is_admin()) with check (is_admin());
create policy pay_read on payments for select using (
  is_admin() or exists (select 1 from fee_invoices i join enrollments e on e.id = i.enrollment_id
                        where i.id = invoice_id and (is_student(e.student_id) or guardian_of(e.student_id)))
);
create policy pay_write on payments for all using (is_admin()) with check (is_admin());
create policy led_admin on ledger_entries for all using (is_admin()) with check (is_admin());

-- default message templates
insert into message_templates (key, name, body) values
  ('result', 'ফলাফল', 'আসসালামু আলাইকুম। {student_name} (শ্রেণি {class}, রোল {roll}) এর {exam} এর ফলাফল প্রকাশিত হয়েছে। জিপিএ: {gpa}। বিস্তারিত: {link}'),
  ('absent', 'অনুপস্থিতি', 'আসসালামু আলাইকুম। আজ {student_name} (শ্রেণি {class}, রোল {roll}) বিদ্যালয়ে অনুপস্থিত ছিল।'),
  ('fee_due', 'বকেয়া ফি', 'আসসালামু আলাইকুম। {student_name} এর {amount} টাকা ফি বকেয়া আছে। অনুগ্রহ করে পরিশোধ করুন।'),
  ('notice', 'নোটিশ', 'বিদ্যালয়ের নোটিশ: {title}'),
  ('meeting', 'অভিভাবক সভা', 'আসসালামু আলাইকুম। {student_name} এর অভিভাবককে {date} তারিখে বিদ্যালয়ে উপস্থিত থাকার অনুরোধ করা হলো।')
on conflict (key) do nothing;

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

-- ---------------------------------------------------------------- Complete student admission fields (0005)
alter table students add column if not exists blood_group text;
alter table students add column if not exists religion text;
alter table students add column if not exists nationality text default 'বাংলাদেশি';
alter table students add column if not exists permanent_address text;
alter table students add column if not exists father_phone text;
alter table students add column if not exists father_occupation text;
alter table students add column if not exists mother_phone text;
alter table students add column if not exists mother_occupation text;
alter table students add column if not exists previous_school text;
alter table students add column if not exists previous_class text;
alter table students add column if not exists admission_date date default current_date;
alter table students add column if not exists admission_remarks text;

