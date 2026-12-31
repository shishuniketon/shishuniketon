import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, bootDb, type TestDb } from "./pglite";

const U = {
  sa: "00000000-0000-0000-0000-00000000000a",
  admin: "00000000-0000-0000-0000-00000000000b",
  t1: "00000000-0000-0000-0000-0000000000c1",
  t2: "00000000-0000-0000-0000-0000000000c2",
  g1: "00000000-0000-0000-0000-0000000000d1",
  g2: "00000000-0000-0000-0000-0000000000d2",
  s1: "00000000-0000-0000-0000-0000000000e1",
};
const id = (n: number) => `10000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

let db: TestDb;
beforeAll(async () => {
  db = await bootDb();
  const roles: [string, string][] = [[U.sa, "super_admin"], [U.admin, "admin"], [U.t1, "teacher"], [U.t2, "teacher"], [U.g1, "guardian"], [U.g2, "guardian"], [U.s1, "student"]];
  for (const [u, r] of roles) {
    await db.exec(`insert into auth.users values ('${u}'); insert into profiles (id, role, full_name, must_change_password) values ('${u}', '${r}', '${r} ${u.slice(-2)}', false);`);
  }
  await db.exec(`
    insert into academic_sessions (id, name, is_current) values ('${id(1)}', '2026', true);
    insert into classes (id, name) values ('${id(2)}', 'Class 3'), ('${id(3)}', 'Class 4');
    insert into sections (id, class_id, name) values ('${id(4)}', '${id(2)}', 'A'), ('${id(5)}', '${id(3)}', 'A');
    insert into subjects (id, class_id, name) values ('${id(6)}', '${id(2)}', 'Bangla'), ('${id(7)}', '${id(2)}', 'Math');
    insert into subject_components (id, subject_id, kind, default_full_marks) values ('${id(8)}', '${id(6)}', 'total', 100), ('${id(9)}', '${id(7)}', 'total', 100);
    insert into students (id, student_code, name, profile_id) values ('${id(10)}', 'S1', 'Child One', '${U.s1}'), ('${id(11)}', 'S2', 'Child Two', null);
    insert into guardians (id, name, profile_id) values ('${id(12)}', 'Guardian One', '${U.g1}'), ('${id(13)}', 'Guardian Two', '${U.g2}');
    insert into student_guardians values ('${id(10)}', '${id(12)}', 'father'), ('${id(11)}', '${id(13)}', 'father');
    insert into enrollments (id, student_id, session_id, class_id, section_id, roll) values
      ('${id(14)}', '${id(10)}', '${id(1)}', '${id(2)}', '${id(4)}', 1),
      ('${id(15)}', '${id(11)}', '${id(1)}', '${id(3)}', '${id(5)}', 1);
    insert into teachers (id, profile_id) values ('${id(16)}', '${U.t1}'), ('${id(17)}', '${U.t2}');
    insert into teacher_assignments (teacher_id, session_id, class_id, section_id, subject_id) values
      ('${id(16)}', '${id(1)}', '${id(2)}', '${id(4)}', '${id(6)}'),
      ('${id(17)}', '${id(1)}', '${id(3)}', '${id(5)}', null);
    insert into exams (id, session_id, name, exam_type, status) values ('${id(18)}', '${id(1)}', 'Half', 'Half-Yearly', 'mark_collection');
    insert into exam_subjects (id, exam_id, subject_id) values ('${id(19)}', '${id(18)}', '${id(6)}'), ('${id(20)}', '${id(18)}', '${id(7)}');
    insert into exam_components (exam_subject_id, component_id, full_marks) values ('${id(19)}', '${id(8)}', 100), ('${id(20)}', '${id(9)}', 100);
    insert into results (id, exam_id, enrollment_id, status, is_published) values ('${id(21)}', '${id(18)}', '${id(14)}', 'pass', false), ('${id(22)}', '${id(18)}', '${id(15)}', 'pass', true);
  `);
});
afterAll(async () => db.close());

describe("marks (migration 0001)", () => {
  it("teacher writes only their assigned subject", async () => {
    const ok = await as(db, U.t1, `insert into mark_entries (exam_id, enrollment_id, subject_id, component_id, marks) values ('${id(18)}', '${id(14)}', '${id(6)}', '${id(8)}', 50) returning id`);
    expect(ok).toHaveLength(1);
    await expect(as(db, U.t1, `insert into mark_entries (exam_id, enrollment_id, subject_id, component_id, marks) values ('${id(18)}', '${id(14)}', '${id(7)}', '${id(9)}', 50)`)).rejects.toThrow(/row-level security/);
  });
  it("database rejects marks above full marks", async () => {
    await expect(db.exec(`insert into mark_entries (exam_id, enrollment_id, subject_id, component_id, marks) values ('${id(18)}', '${id(14)}', '${id(7)}', '${id(9)}', 101)`)).rejects.toThrow(/exceed full marks/);
  });
  it("teacher cannot edit after the subject is submitted", async () => {
    await db.exec(`insert into subject_submissions (exam_id, class_id, section_id, subject_id, status) values ('${id(18)}', '${id(2)}', '${id(4)}', '${id(6)}', 'submitted')`);
    const r = await as(db, U.t1, `update mark_entries set marks = 99 where subject_id = '${id(6)}' returning id`);
    expect(r).toHaveLength(0);
  });
  it("students and guardians see nothing before publish", async () => {
    expect(await as(db, U.g1, "select id from results")).toHaveLength(0);
    expect(await as(db, U.s1, "select id from mark_entries")).toHaveLength(0);
  });
  it("guardian sees only their own child's published result", async () => {
    expect(await as(db, U.g2, "select id from results")).toHaveLength(1);
    expect(await as(db, U.g1, "select id from results")).toHaveLength(0);
    await db.exec(`update results set is_published = true where id = '${id(21)}'; update exams set status = 'published' where id = '${id(18)}'`);
    expect(await as(db, U.g1, "select id from results")).toHaveLength(1);
    expect((await as<{ id: string }>(db, U.g1, "select id from results"))[0].id).toBe(id(21));
    expect(await as(db, U.g1, "select id from mark_entries")).toHaveLength(1);
  });
  it("a teacher sees results only for their own class", async () => {
    expect(await as(db, U.t1, "select id from results")).toHaveLength(1);
    expect(await as(db, U.t2, "select id from results")).toHaveLength(1);
  });
  it("audit log records the change and only the super admin reads it", async () => {
    expect((await as(db, U.sa, "select id from audit_logs where table_name = 'mark_entries'")).length).toBeGreaterThan(0);
    expect(await as(db, U.admin, "select id from audit_logs")).toHaveLength(0);
    expect(await as(db, U.t1, "select id from audit_logs")).toHaveLength(0);
  });
});

describe("workflow and CMS (migration 0003)", () => {
  it("a teacher files a request only as themselves and sees only their own", async () => {
    const mine = await as(db, U.t1, `insert into change_requests (type, requester_id, payload) values ('leave', '${U.t1}', '{}') returning id`);
    expect(mine).toHaveLength(1);
    await expect(as(db, U.t1, `insert into change_requests (type, requester_id) values ('leave', '${U.t2}')`)).rejects.toThrow(/row-level security/);
    await expect(as(db, U.t1, `insert into change_requests (type, requester_id, status) values ('leave', '${U.t1}', 'approved')`)).rejects.toThrow(/row-level security/);
    expect(await as(db, U.t2, "select id from change_requests")).toHaveLength(0);
    expect(await as(db, U.admin, "select id from change_requests")).toHaveLength(1);
  });
  it("only an admin can decide a request", async () => {
    expect(await as(db, U.t1, "update change_requests set status = 'approved' returning id")).toHaveLength(0);
    expect(await as(db, U.admin, "update change_requests set status = 'approved', reviewer_id = null returning id")).toHaveLength(1);
  });
  it("users read and mark only their own notifications", async () => {
    await db.exec(`insert into notifications (user_id, kind, title) values ('${U.t1}', 'x', 'Hello'), ('${U.t2}', 'x', 'Other')`);
    expect(await as(db, U.t1, "select id from notifications")).toHaveLength(1);
    expect(await as(db, U.t1, "update notifications set is_read = true returning id")).toHaveLength(1);
    expect(await as(db, null, "select id from notifications")).toHaveLength(0);
  });
  it("the public sees only published content; admins see drafts", async () => {
    await db.exec(`insert into notices (title, status, published_at) values ('Public', 'published', now()), ('Draft', 'draft', null)`);
    expect(await as(db, null, "select title from notices")).toEqual([{ title: "Public" }]);
    expect(await as(db, U.admin, "select title from notices")).toHaveLength(2);
    await expect(as(db, U.t1, "insert into notices (title) values ('x')")).rejects.toThrow(/row-level security/);
    await expect(as(db, null, "insert into notices (title) values ('x')")).rejects.toThrow();
  });
  it("attendance: teacher marks own class only; guardian reads own child", async () => {
    expect(await as(db, U.t1, `insert into attendance (enrollment_id, on_date, status) values ('${id(14)}', '2026-07-01', 'absent') returning id`)).toHaveLength(1);
    await expect(as(db, U.t1, `insert into attendance (enrollment_id, on_date, status) values ('${id(15)}', '2026-07-01', 'absent')`)).rejects.toThrow(/row-level security/);
    expect(await as(db, U.g1, "select id from attendance")).toHaveLength(1);
    expect(await as(db, U.g2, "select id from attendance")).toHaveLength(0);
  });
  it("fees: guardians read their own invoices and payments, never write", async () => {
    await db.exec(`insert into fee_invoices (id, enrollment_id, title, amount) values ('${id(30)}', '${id(14)}', 'Jan tuition', 500), ('${id(31)}', '${id(15)}', 'Jan tuition', 500)`);
    expect(await as(db, U.g1, "select id from fee_invoices")).toHaveLength(1);
    await expect(as(db, U.g1, `insert into payments (invoice_id, receipt_no, amount) values ('${id(30)}', 'R1', 500)`)).rejects.toThrow(/row-level security/);
  });
  it("payments keep the invoice status in step", async () => {
    await as(db, U.admin, `insert into payments (invoice_id, receipt_no, amount) values ('${id(30)}', 'R1', 200)`);
    expect((await db.query<{ status: string }>(`select status from fee_invoices where id = '${id(30)}'`)).rows[0].status).toBe("partial");
    await as(db, U.admin, `insert into payments (invoice_id, receipt_no, amount) values ('${id(30)}', 'R2', 300)`);
    expect((await db.query<{ status: string }>(`select status from fee_invoices where id = '${id(30)}'`)).rows[0].status).toBe("paid");
    await expect(as(db, U.admin, `insert into payments (invoice_id, receipt_no, amount) values ('${id(30)}', 'R1', 1)`)).rejects.toThrow(/duplicate/);
  });
  it("applications and the email queue are closed to everyone but the server", async () => {
    await db.exec(`insert into email_queue (to_email, subject, body_html) values ('a@b.c', 's', 'b')`);
    expect(await as(db, U.admin, "select id from email_queue")).toHaveLength(0);
    expect(await as(db, null, "select id from admission_applications")).toHaveLength(0);
  });
  it("an admin cannot create another admin; only a super admin can", async () => {
    await expect(as(db, U.admin, `update profiles set role = 'admin' where id = '${U.t1}'`)).rejects.toThrow(/row-level security/);
    expect((await db.query<{ role: string }>(`select role from profiles where id = '${U.t1}'`)).rows[0].role).toBe("teacher");
  });
});

describe("super admin (migration 0004)", () => {
  it("routines: only super admin writes; admin and others read published", async () => {
    await expect(as(db, U.admin, `insert into routines (session_id, kind, class_id, day_of_week, period_no, start_time, end_time) values ('${id(1)}', 'class', '${id(2)}', 'sun', 1, '09:00', '09:45')`)).rejects.toThrow(/row-level security/);
    const ok = await as<{ id: string }>(db, U.sa, `insert into routines (session_id, kind, class_id, day_of_week, period_no, start_time, end_time, is_published) values ('${id(1)}', 'class', '${id(2)}', 'sun', 1, '09:00', '09:45', true) returning id`);
    expect(ok).toHaveLength(1);
    expect(await as(db, U.admin, "select id from routines")).toHaveLength(1);
    expect(await as(db, U.g1, "select id from routines")).toHaveLength(1);
    // Admin cannot update or delete super admin's routine
    expect(await as(db, U.admin, `update routines set room = '202' where id = '${ok[0].id}' returning id`)).toHaveLength(0);
    expect(await as(db, U.admin, `delete from routines where id = '${ok[0].id}' returning id`)).toHaveLength(0);
    expect((await as(db, U.sa, `select id from audit_logs where table_name = 'routines'`)).length).toBeGreaterThan(0);
  });
  it("system_settings: admin reads, only super admin writes", async () => {
    expect(await as(db, U.admin, "select key from system_settings")).toHaveLength(1);
    expect(await as(db, U.t1, "select key from system_settings")).toHaveLength(0);
    expect(await as(db, U.admin, `update system_settings set value = '{"x":1}' where key = 'config' returning key`)).toHaveLength(0);
    await expect(as(db, U.admin, `insert into system_settings (key, value) values ('hack', '{}')`)).rejects.toThrow(/row-level security/);
    const upd = await as(db, U.sa, `update system_settings set value = jsonb_set(value, '{eiin}', '"131028"') where key = 'config' returning key`);
    expect(upd).toHaveLength(1);
  });
  it("salary_payments: teachers read only their own; admins manage all", async () => {
    await as(db, U.admin, `insert into salary_payments (teacher_id, staff_name, month, basic_amount, net_amount, status) values ('${id(16)}', 'Teacher 1', '2026-11', 15000, 15000, 'paid'), ('${id(17)}', 'Teacher 2', '2026-11', 16000, 16000, 'pending')`);
    expect(await as(db, U.t1, "select id from salary_payments")).toHaveLength(1);
    expect(await as(db, U.admin, "select id from salary_payments")).toHaveLength(2);
    await expect(as(db, U.t1, `update salary_payments set basic_amount = 99999 where teacher_id = '${id(16)}' returning id`)).resolves.toHaveLength(0);
  });
});
