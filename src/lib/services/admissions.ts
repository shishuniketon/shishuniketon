import { createSingleStudent } from "./setup";
import { must, ServiceError, type Db } from "./util";

export type ApplicationStatus = "submitted" | "under_review" | "test" | "selected" | "waitlisted" | "rejected" | "confirmed";

export async function createAdmissionCycle(
  db: Db,
  a: {
    sessionId: string;
    name: string;
    opensOn: string;
    closesOn: string;
    fee: number;
    rules?: string;
    seats: { classId: string; seats: number }[];
    createdBy?: string;
  },
) {
  if (a.closesOn < a.opensOn) throw new ServiceError("শেষ তারিখ শুরুর তারিখের আগে হতে পারবে না।");
  const c = must(
    await db
      .from("admission_cycles")
      .insert({
        session_id: a.sessionId,
        name: a.name.trim(),
        opens_on: a.opensOn,
        closes_on: a.closesOn,
        fee: a.fee,
        rules: a.rules?.trim() || null,
        is_active: true,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  if (a.seats.length > 0) {
    const validSeats = a.seats.filter((s) => s.seats >= 0);
    if (validSeats.length) {
      await db.from("admission_seats").insert(validSeats.map((s) => ({ cycle_id: c.id, class_id: s.classId, seats: s.seats })));
    }
  }
  return c.id as string;
}

export async function toggleAdmissionCycle(db: Db, cycleId: string, isActive: boolean, updatedBy?: string) {
  must(await db.from("admission_cycles").update({ is_active: isActive, updated_by: updatedBy ?? null }).eq("id", cycleId).select("id").single());
}

export async function submitAdmissionApplication(
  db: Db,
  a: {
    cycleId: string;
    classId: string;
    studentName: string;
    studentNameBn?: string;
    dateOfBirth?: string;
    gender?: string;
    birthRegNo?: string;
    fatherName?: string;
    motherName?: string;
    fatherOccupation?: string;
    motherOccupation?: string;
    phone: string;
    whatsapp?: string;
    email?: string;
    address?: string;
    previousSchool?: string;
    photoPath?: string;
    birthCertPath?: string;
  },
) {
  const cycle = must(await db.from("admission_cycles").select("id, opens_on, closes_on, is_active").eq("id", a.cycleId).single());
  if (!cycle.is_active) throw new ServiceError("এই ভর্তি সেশনটি বর্তমানে বন্ধ আছে।");

  const year = new Date().getFullYear();
  const countRes = await db.from("admission_applications").select("id", { count: "exact", head: true });
  const seq = (countRes.count ?? 0) + 1;
  const applicationNo = `TSN-${year}-${String(seq).padStart(4, "0")}`;

  let isDuplicate = false;
  const br = a.birthRegNo?.trim();
  if (br) {
    const { data: dupApp } = await db
      .from("admission_applications")
      .select("id")
      .eq("cycle_id", a.cycleId)
      .eq("birth_reg_no", br)
      .limit(1);
    const { data: dupStu } = await db.from("students").select("id").eq("birth_reg_no", br).limit(1);
    isDuplicate = (dupApp?.length ?? 0) > 0 || (dupStu?.length ?? 0) > 0;
  }

  const app = must(
    await db
      .from("admission_applications")
      .insert({
        cycle_id: a.cycleId,
        application_no: applicationNo,
        class_id: a.classId,
        student_name: a.studentName.trim(),
        student_name_bn: a.studentNameBn?.trim() || null,
        date_of_birth: a.dateOfBirth || null,
        gender: a.gender?.trim() || null,
        birth_reg_no: br || null,
        father_name: a.fatherName?.trim() || null,
        mother_name: a.motherName?.trim() || null,
        father_occupation: a.fatherOccupation?.trim() || null,
        mother_occupation: a.motherOccupation?.trim() || null,
        phone: a.phone.trim(),
        whatsapp: a.whatsapp?.trim() || a.phone.trim(),
        email: a.email?.trim() || null,
        address: a.address?.trim() || null,
        previous_school: a.previousSchool?.trim() || null,
        status: "submitted",
        is_duplicate: isDuplicate,
      })
      .select("id, application_no, status_token")
      .single(),
  );

  const docs: { application_id: string; kind: string; file_path: string }[] = [];
  if (a.photoPath) docs.push({ application_id: app.id, kind: "photo", file_path: a.photoPath });
  if (a.birthCertPath) docs.push({ application_id: app.id, kind: "birth_certificate", file_path: a.birthCertPath });
  if (docs.length) await db.from("admission_documents").insert(docs);

  if (a.email?.trim()) {
    await db.from("email_queue").insert({
      to_email: a.email.trim(),
      subject: `ভর্তি আবেদন গৃহীত হয়েছে (${app.application_no}) — তারাগঞ্জ শিশু নিকেতন`,
      body_html: `<p>আসসালামু আলাইকুম,</p><p><strong>${a.studentNameBn || a.studentName}</strong>-এর অনলাইন ভর্তি আবেদন সফলভাবে জমা হয়েছে।</p><p>আবেদন নম্বর: <strong>${app.application_no}</strong></p><p>বিদ্যালয়ের ভর্তি পৃষ্ঠায় এই নম্বর দিয়ে আপনার আবেদনের অবস্থা দেখতে পারবেন।</p>`,
    });
  }

  return { id: app.id as string, applicationNo: app.application_no as string, statusToken: app.status_token as string, isDuplicate };
}

export async function lookupAdmissionStatus(db: Db, query: string) {
  const q = query.trim();
  if (!q) return null;
  const { data } = await db
    .from("admission_applications")
    .select("application_no, student_name, student_name_bn, status, created_at, classes ( name, name_bn ), admission_cycles ( name )")
    .or(`application_no.eq.${q},status_token.eq.${q}`)
    .limit(1)
    .maybeSingle();
  return data;
}

export async function updateApplicationStatus(db: Db, a: { applicationId: string; status: Exclude<ApplicationStatus, "confirmed">; updatedBy?: string }) {
  const app = must(
    await db
      .from("admission_applications")
      .update({ status: a.status, updated_by: a.updatedBy ?? null })
      .eq("id", a.applicationId)
      .select("id, application_no, student_name, student_name_bn, email")
      .single(),
  );
  if (app.email) {
    const label: Record<string, string> = {
      submitted: "জমা হয়েছে",
      under_review: "যাচাই চলছে",
      test: "ভর্তি পরীক্ষার জন্য নির্ধারিত",
      selected: "নির্বাচিত হয়েছে",
      waitlisted: "অপেক্ষমাণ তালিকা",
      rejected: "অননুমোদিত",
    };
    await db.from("email_queue").insert({
      to_email: app.email,
      subject: `ভর্তি আবেদনের আপডেট (${app.application_no})`,
      body_html: `<p><strong>${app.student_name_bn || app.student_name}</strong> (আবেদন নং ${app.application_no})-এর বর্তমান অবস্থা: <strong>${label[a.status] ?? a.status}</strong>।</p>`,
    });
  }
}

/** Confirms admission: enrolls the student in the target section with next available roll & activates guardian login. */
export async function confirmAdmissionApplication(
  db: Db,
  a: { applicationId: string; sectionId: string; createGuardianAccount?: boolean; actorId?: string },
) {
  const app = must(
    await db
      .from("admission_applications")
      .select("*, admission_cycles ( session_id )")
      .eq("id", a.applicationId)
      .single(),
  ) as unknown as {
    id: string;
    application_no: string;
    status: string;
    student_id: string | null;
    class_id: string;
    student_name: string;
    student_name_bn: string | null;
    date_of_birth: string | null;
    gender: string | null;
    birth_reg_no: string | null;
    father_name: string | null;
    mother_name: string | null;
    father_occupation: string | null;
    mother_occupation: string | null;
    previous_school: string | null;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    address: string | null;
    admission_cycles: { session_id: string };
  };

  if (app.status === "confirmed" || app.student_id) throw new ServiceError("এই আবেদনটি ইতিমধ্যেই ভর্তি হিসেবে চূড়ান্ত করা হয়েছে।");
  const sessionId = app.admission_cycles.session_id;

  const { data: maxRoll } = await db
    .from("enrollments")
    .select("roll")
    .eq("session_id", sessionId)
    .eq("section_id", a.sectionId)
    .order("roll", { ascending: false })
    .limit(1);
  const nextRoll = maxRoll?.[0]?.roll ? Number(maxRoll[0].roll) + 1 : 1;

  const created = await createSingleStudent(db, {
    sessionId,
    sectionId: a.sectionId,
    roll: nextRoll,
    name: app.student_name,
    nameBn: app.student_name_bn ?? undefined,
    father: app.father_name ?? undefined,
    fatherOccupation: app.father_occupation ?? undefined,
    mother: app.mother_name ?? undefined,
    motherOccupation: app.mother_occupation ?? undefined,
    dateOfBirth: app.date_of_birth ?? undefined,
    gender: app.gender ?? undefined,
    birthRegNo: app.birth_reg_no ?? undefined,
    address: app.address ?? undefined,
    previousSchool: app.previous_school ?? undefined,
    guardianName: app.father_name || app.mother_name || "অভিভাবক",
    phone: app.phone ?? undefined,
    whatsapp: app.whatsapp ?? undefined,
    email: app.email ?? undefined,
    createStudentLogin: true,
    createGuardianLogin: a.createGuardianAccount !== false,
    createdBy: a.actorId,
  });

  must(
    await db
      .from("admission_applications")
      .update({ status: "confirmed", student_id: created.studentId, updated_by: a.actorId ?? null })
      .eq("id", a.applicationId)
      .select("id")
      .single(),
  );

  return {
    studentId: created.studentId,
    studentCode: created.studentCode,
    studentName: created.studentName,
    className: created.className,
    sectionName: created.sectionName,
    sessionName: created.sessionName,
    roll: nextRoll,
    studentLogin: created.studentLogin,
    guardianLogin: created.guardianLogin,
    loginInfo: created.guardianLogin?.password
      ? { loginId: created.guardianLogin.loginId, password: created.guardianLogin.password }
      : null,
    linkedExistingGuardian: !!created.guardian?.linkedExisting,
    guardianName: created.guardian?.guardianName,
  };
}
