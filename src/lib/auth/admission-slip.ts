export interface AdmissionCredentialsPayload {
  sl?: string; // student loginId
  sp?: string; // student temporary password (one-time)
  gl?: string; // guardian loginId
  gp?: string; // guardian temporary password (one-time)
  ga?: boolean; // guardian login already existed before this admission
}

export interface AdmissionReceipt {
  studentId: string;
  studentCode: string;
  studentName: string;
  className: string;
  sectionName: string;
  sessionName: string;
  roll: number;
  admissionUrl: string;
  studentLogin?: { loginId: string; password?: string; alreadyActive?: boolean };
  guardianLogin?: { loginId: string; password?: string; alreadyActive?: boolean; mergedWithExisting?: boolean; note?: string };
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeAdmissionCreds(payload: AdmissionCredentialsPayload): string {
  return toBase64Url(JSON.stringify(payload));
}

export function decodeAdmissionCreds(hash: string): AdmissionCredentialsPayload | null {
  const clean = hash.replace(/^#/, "");
  const m = /(?:^|&)creds=([^&]+)/.exec(clean);
  if (!m) return null;
  try {
    return JSON.parse(fromBase64Url(decodeURIComponent(m[1]))) as AdmissionCredentialsPayload;
  } catch {
    return null;
  }
}

export function admissionFormUrl(studentId: string, creds?: AdmissionCredentialsPayload): string {
  const base = `/staff/setup/students/${studentId}/admission-form`;
  if (!creds || (!creds.sp && !creds.gp && !creds.sl && !creds.gl)) return base;
  return `${base}#creds=${encodeURIComponent(encodeAdmissionCreds(creds))}`;
}
