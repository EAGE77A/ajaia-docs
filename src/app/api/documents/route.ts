import { ApiError, handle, readJson, requireUser } from "@/lib/api";
import { importFile } from "@/lib/import-file";
import { db } from "@/lib/prisma";
import { createSchema } from "@/lib/validation";

const summaries = () =>
  db.orm.public.Document.select("id", "title", "ownerId", "createdAt", "updatedAt")
    .include("owner", (o) => o.select("name", "email"))
    .orderBy((d) => d.updatedAt.desc());

export const GET = handle(async (request) => {
  const user = await requireUser(request);
  const [owned, shared] = await Promise.all([
    summaries().where({ ownerId: user.id }).all(),
    summaries()
      .where((d) => d.shares.some((s) => s.userId.eq(user.id)))
      .all(),
  ]);
  return Response.json({ owned, shared });
});

// JSON body creates a blank document. multipart/form-data with "file" imports one.
export const POST = handle(async (request) => {
  const user = await requireUser(request);
  let data: { title: string; content: string };

  if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new ApiError(400, "No file uploaded");
    data = await importFile(file);
  } else {
    const body = await readJson(request, createSchema);
    data = { title: body.title ?? "Untitled document", content: "" };
  }

  const doc = await db.orm.public.Document.create({ ...data, ownerId: user.id });
  return Response.json(doc, { status: 201 });
});
