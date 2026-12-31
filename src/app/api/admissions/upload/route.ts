import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BUCKET = "admission-docs";
const MAX_BYTES = 3 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function POST(req: NextRequest) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`adm-upload:${ip}`, 15, 60_000)) {
    return NextResponse.json({ error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" }, { status: 429 });
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "একটি ফাইল দিন।" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "ফাইলের আকার ৩ MB-এর কম হতে হবে।" }, { status: 400 });
  }
  const ext = ALLOWED[file.type];
  if (!ext) {
    return NextResponse.json({ error: "শুধু ছবি (JPG, PNG, WebP) অথবা PDF ফাইল দেওয়া যাবে।" }, { status: 400 });
  }

  const db = supabaseAdmin();
  const { data: bucket } = await db.storage.getBucket(BUCKET);
  if (!bucket) {
    const { error: be } = await db.storage.createBucket(BUCKET, { public: false, fileSizeLimit: MAX_BYTES });
    if (be && !/exists/i.test(be.message)) {
      return NextResponse.json({ error: be.message }, { status: 500 });
    }
  }

  const path = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ path });
}
