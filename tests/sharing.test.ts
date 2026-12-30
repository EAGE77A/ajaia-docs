import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH } from "@/app/api/documents/[id]/route";
import { POST as SHARE } from "@/app/api/documents/[id]/share/route";

const DOC_ID = "01900000-0000-7000-8000-000000000001";

// In-memory stand-in for the database, so the real route handlers can run without one.
const store = vi.hoisted(() => ({
  users: [
    { id: "a", name: "Alice", email: "alice@ajaia.test" },
    { id: "b", name: "Bob", email: "bob@ajaia.test" },
  ],
  doc: { id: "", title: "Plan", content: "", ownerId: "a" },
  shares: [] as { documentId: string; userId: string }[],
  deleted: false,
}));

vi.mock("@/lib/prisma", () => {
  const documents = {
    where: ({ id }: { id: string }) => {
      const found = () => !store.deleted && id === store.doc.id;
      const query = {
        include: () => query,
        first: async () => (found() ? { ...store.doc, shares: [...store.shares] } : null),
        updateFirst: async (data: object) => Object.assign(store.doc, data),
        deleteFirst: async () => {
          store.deleted = true;
        },
      };
      return query;
    },
  };
  const User = {
    where: ({ email }: { email: string }) => ({
      first: async () => store.users.find((u) => u.email === email) ?? null,
    }),
  };
  const DocumentShare = {
    create: async (share: { documentId: string; userId: string }) => {
      store.shares.push(share);
    },
  };
  return { db: { orm: { public: { User, Document: documents, DocumentShare } } } };
});

type Handler = typeof GET;

async function call(handler: Handler, user: string, method: string, body?: object) {
  const request = new Request("http://test.local", {
    method,
    headers: { "x-user-email": `${user}@ajaia.test` },
    body: body && JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve({ id: DOC_ID }) });
  return response.status;
}

beforeEach(() => {
  store.doc = { id: DOC_ID, title: "Plan", content: "", ownerId: "a" };
  store.shares = [];
  store.deleted = false;
});

describe("document access control", () => {
  it("hides a document from a user it is not shared with", async () => {
    expect(await call(GET, "bob", "GET")).toBe(404);
    expect(await call(PATCH, "bob", "PATCH", { content: "hacked" })).toBe(404);
    expect(await call(DELETE, "bob", "DELETE")).toBe(404);
    expect(store.doc.content).toBe("");
    expect(store.deleted).toBe(false);
  });

  it("rejects an unknown user", async () => {
    expect(await call(GET, "mallory", "GET")).toBe(401);
  });

  it("lets a shared user read and edit, but not delete or share", async () => {
    expect(await call(SHARE, "alice", "POST", { email: "bob@ajaia.test" })).toBe(201);

    expect(await call(GET, "bob", "GET")).toBe(200);
    expect(await call(PATCH, "bob", "PATCH", { content: "<p>Hi</p>" })).toBe(200);
    expect(store.doc.content).toBe("<p>Hi</p>");

    expect(await call(DELETE, "bob", "DELETE")).toBe(403);
    expect(await call(SHARE, "bob", "POST", { email: "alice@ajaia.test" })).toBe(403);
    expect(store.deleted).toBe(false);
  });

  it("lets the owner delete", async () => {
    expect(await call(DELETE, "alice", "DELETE")).toBe(204);
    expect(store.deleted).toBe(true);
  });
});
