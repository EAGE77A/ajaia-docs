import { z } from "zod";
import { can, getRole, type Action } from "./access";
import { db } from "./prisma";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Simulated auth: the client names the active seeded user in a header.
// This is NOT secure and only stands in for real sessions in this demo.
export async function requireUser(request: Request) {
  const email = request.headers.get("x-user-email");
  const user = email ? await db.orm.public.User.where({ email }).first() : null;
  if (!user) throw new ApiError(401, "Unknown user");
  return user;
}

// Loads a document and enforces access. Strangers get 404, so ids are not confirmed.
export async function requireDocument(id: string, userId: string, action: Action) {
  const doc = z.uuid().safeParse(id).success
    ? await db.orm.public.Document.where({ id })
        .include("owner", (o) => o.select("name", "email"))
        .include("shares", (s) =>
          s.include("user", (u) => u.select("name", "email")),
        )
        .first()
    : null;

  const role = doc ? getRole(userId, doc) : "none";
  if (!doc || role === "none") throw new ApiError(404, "Document not found");
  if (!can(role, action)) {
    throw new ApiError(403, `Only the owner can ${action} this document`);
  }
  return { doc, role };
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>) {
  const body = await request.json().catch(() => {
    throw new ApiError(400, "Invalid JSON body");
  });
  return schema.parse(body);
}

export function handle<A extends unknown[]>(
  fn: (request: Request, ...args: A) => Promise<Response>,
) {
  return async (request: Request, ...args: A) => {
    try {
      return await fn(request, ...args);
    } catch (error) {
      if (error instanceof ApiError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      if (error instanceof z.ZodError) {
        return Response.json({ error: error.issues[0].message }, { status: 400 });
      }
      console.error(error);
      return Response.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}
