import { handle, readJson, requireDocument, requireUser } from "@/lib/api";
import { db } from "@/lib/prisma";
import { updateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const GET = handle(async (request, { params }: Context) => {
  const user = await requireUser(request);
  const { doc, role } = await requireDocument((await params).id, user.id, "read");
  return Response.json({ ...doc, role });
});

export const PATCH = handle(async (request, { params }: Context) => {
  const user = await requireUser(request);
  const { doc } = await requireDocument((await params).id, user.id, "edit");
  const data = await readJson(request, updateSchema);
  const updated = await db.orm.public.Document.where({ id: doc.id }).updateFirst(data);
  return Response.json(updated);
});

export const DELETE = handle(async (request, { params }: Context) => {
  const user = await requireUser(request);
  const { doc } = await requireDocument((await params).id, user.id, "delete");
  await db.orm.public.Document.where({ id: doc.id }).deleteFirst();
  return new Response(null, { status: 204 });
});
