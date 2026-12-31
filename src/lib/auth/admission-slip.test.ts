import { describe, expect, it } from "vitest";
import { admissionFormUrl, decodeAdmissionCreds, encodeAdmissionCreds } from "./admission-slip";

describe("admission slip credentials hash", () => {
  it("encodes and decodes student + guardian credentials cleanly without server query exposure", () => {
    const payload = { sl: "20260015", sp: "AbCd1234_", gl: "8801711000015", gp: "XyZ98765-", ga: false };
    const url = admissionFormUrl("stu-123", payload);
    expect(url).toContain("/staff/setup/students/stu-123/admission-form#creds=");
    expect(url).not.toContain("?creds=");

    const hash = url.slice(url.indexOf("#"));
    expect(decodeAdmissionCreds(hash)).toEqual(payload);
    expect(decodeAdmissionCreds(`#creds=${encodeAdmissionCreds({ sl: "20260001", ga: true })}`)).toEqual({ sl: "20260001", ga: true });
    expect(decodeAdmissionCreds("#other=1")).toBeNull();
  });
});
