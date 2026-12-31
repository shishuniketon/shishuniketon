-- Complete student admission details (blood group, religion, nationality, permanent address, parents' phone/occupation, previous school/class, admission date).
-- Safe and idempotent to run multiple times in Supabase SQL Editor.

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
