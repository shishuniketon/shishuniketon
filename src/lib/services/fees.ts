import { normalizeBdPhone, renderTemplate, whatsappLink } from "@/lib/messaging/whatsapp";
import { chunk, must, ServiceError, type Db } from "./util";

export async function createFeeStructure(
  db: Db,
  a: { classId: string; sessionId: string; kind: "admission" | "monthly" | "exam" | "session" | "misc"; name: string; amount: number; createdBy?: string },
) {
  if (a.amount < 0) throw new ServiceError("টাকার পরিমাণ ০ বা তার বেশি হতে হবে।");
  const r = must(
    await db
      .from("fee_structures")
      .insert({
        class_id: a.classId,
        session_id: a.sessionId,
        kind: a.kind,
        name: a.name.trim(),
        amount: a.amount,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  return r.id as string;
}

export async function toggleFeeStructure(db: Db, id: string, isActive: boolean, updatedBy?: string) {
  must(await db.from("fee_structures").update({ is_active: isActive, updated_by: updatedBy ?? null }).eq("id", id).select("id").single());
}

export async function addWaiver(
  db: Db,
  a: { studentId: string; sessionId: string; kind: "percent" | "amount"; value: number; reason?: string; createdBy?: string },
) {
  if (a.kind === "percent" && (a.value < 0 || a.value > 100)) throw new ServiceError("শতাংশ ০ থেকে ১০০-এর মধ্যে হতে হবে।");
  if (a.value < 0) throw new ServiceError("ছাড়ের পরিমাণ ০ বা তার বেশি হতে হবে।");
  const r = must(
    await db
      .from("waivers")
      .insert({
        student_id: a.studentId,
        session_id: a.sessionId,
        kind: a.kind,
        value: a.value,
        reason: a.reason?.trim() || null,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  return r.id as string;
}

/** Generates invoices for every active enrolled student of the fee structure's class, applying student waivers automatically. */
export async function generateClassInvoices(
  db: Db,
  a: { feeStructureId: string; period: string; dueOn?: string; createdBy?: string },
) {
  const fs = must(await db.from("fee_structures").select("id, class_id, session_id, name, amount").eq("id", a.feeStructureId).single());
  const enrollments = must(
    await db
      .from("enrollments")
      .select("id, student_id")
      .eq("session_id", fs.session_id)
      .eq("class_id", fs.class_id)
      .eq("is_active", true),
  ) as { id: string; student_id: string }[];
  if (enrollments.length === 0) throw new ServiceError("এই শ্রেণিতে কোনো সক্রিয় শিক্ষার্থী নেই।");

  const waivers = must(
    await db
      .from("waivers")
      .select("student_id, kind, value")
      .eq("session_id", fs.session_id)
      .in("student_id", enrollments.map((e) => e.student_id)),
  ) as { student_id: string; kind: "percent" | "amount"; value: number }[];
  const waiverByStu = new Map<string, { kind: "percent" | "amount"; value: number }>();
  for (const w of waivers) waiverByStu.set(w.student_id, w);

  const amount = Number(fs.amount);
  const period = a.period.trim();
  const title = period ? `${fs.name} (${period})` : fs.name;
  const rows = enrollments.map((e) => {
    const w = waiverByStu.get(e.student_id);
    const discount = !w ? 0 : w.kind === "percent" ? Math.round(((amount * Number(w.value)) / 100) * 100) / 100 : Math.min(amount, Number(w.value));
    return {
      enrollment_id: e.id,
      fee_structure_id: fs.id,
      title,
      period,
      amount,
      discount,
      due_on: a.dueOn || null,
      status: discount >= amount ? "paid" : "due",
      created_by: a.createdBy ?? null,
    };
  });

  let created = 0;
  for (const part of chunk(rows, 500)) {
    const { data, error } = await db
      .from("fee_invoices")
      .upsert(part, { onConflict: "enrollment_id,fee_structure_id,period", ignoreDuplicates: true })
      .select("id");
    if (error) throw new ServiceError(error.message);
    created += data?.length ?? 0;
  }
  return { created, totalStudents: enrollments.length };
}

/** Collects a fee payment, syncs invoice status (via trigger), and logs an income entry in the cashbook. */
export async function recordFeePayment(
  db: Db,
  a: { invoiceId: string; amount: number; method: "cash" | "bkash" | "nagad" | "bank"; paidOn?: string; receivedBy?: string },
) {
  if (!(a.amount > 0)) throw new ServiceError("জমার পরিমাণ ০-এর বেশি হতে হবে।");
  const inv = must(
    await db
      .from("fee_invoices")
      .select("id, title, amount, discount, status, enrollments ( students ( name, name_bn ) )")
      .eq("id", a.invoiceId)
      .single(),
  ) as unknown as { id: string; title: string; amount: number; discount: number; status: string; enrollments: { students: { name: string; name_bn: string | null } } };
  if (inv.status === "cancelled") throw new ServiceError("বাতিলকৃত বিলের টাকা নেওয়া যাবে না।");

  const paidRows = must(await db.from("payments").select("amount").eq("invoice_id", a.invoiceId)) as { amount: number }[];
  const alreadyPaid = paidRows.reduce((n, x) => n + Number(x.amount), 0);
  const netDue = Number(inv.amount) - Number(inv.discount);
  const remaining = Math.max(0, netDue - alreadyPaid);
  if (a.amount > remaining + 0.01) throw new ServiceError(`সর্বোচ্চ ${remaining} টাকা বকেয়া আছে।`);

  const year = new Date().getFullYear();
  const cnt = await db.from("payments").select("id", { count: "exact", head: true });
  const receiptNo = `RCP-${year}-${String((cnt.count ?? 0) + 1).padStart(5, "0")}`;
  const paidOn = a.paidOn || new Date().toISOString().slice(0, 10);

  const pay = must(
    await db
      .from("payments")
      .insert({
        invoice_id: a.invoiceId,
        receipt_no: receiptNo,
        amount: a.amount,
        method: a.method,
        paid_on: paidOn,
        received_by: a.receivedBy ?? null,
        created_by: a.receivedBy ?? null,
      })
      .select("id, receipt_no")
      .single(),
  );

  const stuName = inv.enrollments.students.name_bn || inv.enrollments.students.name;
  await db.from("ledger_entries").insert({
    on_date: paidOn,
    kind: "income",
    category: "শিক্ষার্থী ফি",
    description: `${stuName} — ${inv.title} (রসিদ ${pay.receipt_no})`,
    amount: a.amount,
    payment_id: pay.id,
    created_by: a.receivedBy ?? null,
  });

  return { paymentId: pay.id as string, receiptNo: pay.receipt_no as string };
}

export async function addLedgerEntry(
  db: Db,
  a: { onDate: string; kind: "income" | "expense"; category: string; description?: string; amount: number; createdBy?: string },
) {
  if (!(a.amount > 0)) throw new ServiceError("টাকার পরিমাণ ০-এর বেশি হতে হবে।");
  must(
    await db
      .from("ledger_entries")
      .insert({
        on_date: a.onDate,
        kind: a.kind,
        category: a.category.trim(),
        description: a.description?.trim() || null,
        amount: a.amount,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
}

export async function createSalarySheet(
  db: Db,
  a: { month: string; teacherId?: string | null; staffName: string; designation?: string; basic: number; bonus: number; deduction: number; note?: string; createdBy?: string },
) {
  const net = Math.max(0, a.basic + a.bonus - a.deduction);
  must(
    await db
      .from("salary_payments")
      .insert({
        teacher_id: a.teacherId || null,
        staff_name: a.staffName.trim(),
        designation: a.designation?.trim() || null,
        month: a.month,
        basic_amount: a.basic,
        bonus: a.bonus,
        deduction: a.deduction,
        net_amount: net,
        status: "pending",
        note: a.note?.trim() || null,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
}

export async function markSalaryPaid(
  db: Db,
  a: { salaryId: string; method: "cash" | "bkash" | "nagad" | "bank"; paidOn: string; actorId?: string },
) {
  const sal = must(await db.from("salary_payments").select("*").eq("id", a.salaryId).single()) as {
    id: string;
    staff_name: string;
    month: string;
    net_amount: number;
    status: string;
  };
  if (sal.status === "paid") throw new ServiceError("এই বেতন আগেই পরিশোধিত হিসেবে চিহ্নিত হয়েছে।");
  let ledgerId: string | null = null;
  if (Number(sal.net_amount) > 0) {
    const led = must(
      await db
        .from("ledger_entries")
        .insert({
          on_date: a.paidOn,
          kind: "expense",
          category: "শিক্ষক-কর্মচারী বেতন",
          description: `${sal.staff_name} (${sal.month})`,
          amount: sal.net_amount,
          created_by: a.actorId ?? null,
        })
        .select("id")
        .single(),
    );
    ledgerId = led.id;
  }
  must(
    await db
      .from("salary_payments")
      .update({
        status: "paid",
        method: a.method,
        paid_on: a.paidOn,
        ledger_entry_id: ledgerId,
        updated_by: a.actorId ?? null,
      })
      .eq("id", a.salaryId)
      .select("id")
      .single(),
  );
}

export const DEFAULT_FEE_DUE_TEMPLATE = "আসসালামু আলাইকুম। {student_name} এর {amount} টাকা ফি বকেয়া আছে। অনুগ্রহ করে পরিশোধ করুন।";

export function feeDueWhatsappLink(phone: string | null | undefined, template: string | null | undefined, vars: { studentName: string; amount: number }) {
  const p = normalizeBdPhone(phone);
  if (!p) return null;
  const text = renderTemplate(template || DEFAULT_FEE_DUE_TEMPLATE, { student_name: vars.studentName, amount: vars.amount });
  return whatsappLink(phone, text);
}
