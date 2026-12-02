import { NextResponse } from "next/server";
import { CreateCaseFormSchema } from "@inquest/contracts";
import { depositConfig } from "@/config/instantiation";
import { DrizzleCaseRepository } from "@/db/repository";

const MAX_EXHIBIT_BYTES = 10 * 1024 * 1024;

export async function GET() {
  const repo = new DrizzleCaseRepository();
  const items = await repo.listDocket(depositConfig.caseType);
  return NextResponse.json(items);
}

export async function POST(request: Request) {
  const form = await request.formData();
  const field = (name: string) => String(form.get(name) ?? "");
  const files = form
    .getAll("files")
    .filter((entry): entry is File => entry instanceof File);
  const excerpts = form.getAll("excerpts").map(String);

  const parsed = CreateCaseFormSchema.safeParse({
    title: field("title"),
    claimantName: field("claimantName"),
    claimantEmail: field("claimantEmail"),
    respondentName: field("respondentName"),
    respondentEmail: field("respondentEmail"),
    promise: field("promise"),
    actual: field("actual"),
    exhibits: files.map((file, i) => ({
      filename: file.name,
      mimeType: file.type === "" ? "application/octet-stream" : file.type,
      excerpt: excerpts[i] ?? "",
    })),
  });

  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!errors[key]) errors[key] = issue.message;
    }
    return NextResponse.json({ errors }, { status: 400 });
  }

  for (const file of files) {
    if (file.size > MAX_EXHIBIT_BYTES) {
      return NextResponse.json(
        { errors: { "exhibits": "Each exhibit must be 10 MB or smaller." } },
        { status: 400 },
      );
    }
  }

  const repo = new DrizzleCaseRepository();
  const caseRecord = await repo.createCase({
    type: depositConfig.caseType,
    title: parsed.data.title,
    claimantName: parsed.data.claimantName,
    claimantEmail: parsed.data.claimantEmail,
    respondentName: parsed.data.respondentName,
    respondentEmail: parsed.data.respondentEmail,
    promise: parsed.data.promise,
    actual: parsed.data.actual,
  });

  for (const [i, file] of files.entries()) {
    const exhibitInput = parsed.data.exhibits[i];
    if (!exhibitInput) continue;
    const content = Buffer.from(await file.arrayBuffer());
    await repo.addExhibit({
      caseId: caseRecord.id,
      label: exhibitInput.filename,
      filename: exhibitInput.filename,
      mimeType: exhibitInput.mimeType,
      excerpt: exhibitInput.excerpt,
      content,
    });
  }

  return NextResponse.json({ id: caseRecord.id }, { status: 201 });
}
