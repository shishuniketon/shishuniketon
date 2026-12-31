import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_ROLES, fullySignedIn, getSession } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BUCKET = "school-media";
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!fullySignedIn(s) || !ADMIN_ROLES.includes(s.role)) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }
  const form = await req.formData();
  const file = form.get("file");
  const folder = String(form.get("folder") ?? "cms").replace(/[^a-z0-9_-]/gi, "");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "একটি ফাইল নির্বাচন করুন।" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "ফাইলের আকার ৫ MB-এর কম হতে হবে।" }, { status: 400 });
  }
  const ext = ALLOWED[file.type];
  if (!ext) {
    return NextResponse.json({ error: "শুধু PNG, JPG, WebP ছবি অথবা PDF ফাইল আপলোড করা যাবে।" }, { status: 400 });
  }

  const db = supabaseAdmin();
  const { data: bucket } = await db.storage.getBucket(BUCKET);
  if (!bucket) {
    const { error: be } = await db.storage.createBucket(BUCKET, { public: true, fileSizeLimit: MAX_BYTES });
    if (be && !/exists/i.test(be.message)) {
      return NextResponse.json({ error: be.message }, { status: 500 });
    }
  }

  const path = `${folder || "cms"}/${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
  const buf = Buffer.from(await file.arrayBuffer());
  const { error } = await db.storage.from(BUCKET).upload(path, buf, { contentType: file.type, upsert: false });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const { data: pub } = db.storage.from(BUCKET).getPublicUrl(path);
  return NextResponse.json({ url: pub.publicUrl, path });
}
