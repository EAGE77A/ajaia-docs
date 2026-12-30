import { ApiError, handle, readJson, requireDocument, requireUser } from "@/lib/api";
import { db } from "@/lib/prisma";
import { shareSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const POST = handle(async (request, { params }: Context) => {
  const user = await requireUser(request);
  const { doc } = await requireDocument((await params).id, user.id, "share");
  const { email } = await readJson(request, shareSchema);

  const target = await db.orm.public.User.where({ email }).first();
  if (!target) throw new ApiError(404, "No user with that email");
  if (target.id === doc.ownerId) throw new ApiError(400, "You already own this document");
  if (doc.shares.some((s) => s.userId === target.id)) {
    throw new ApiError(409, "Already shared with that user");
  }

  await db.orm.public.DocumentShare.create({ documentId: doc.id, userId: target.id });
  return Response.json({ name: target.name, email: target.email }, { status: 201 });
});
