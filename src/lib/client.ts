// Browser helpers for calling the API as the active seeded user.
export const USERS = [
  { name: "Alice", email: "alice@ajaia.test" },
  { name: "Bob", email: "bob@ajaia.test" },
];

export type Person = { name: string; email: string };
export type Summary = { id: string; title: string; updatedAt: string; owner: Person };
export type Doc = Summary & {
  content: string;
  role: "owner" | "shared";
  shares: { user: Person }[];
};

export async function api<T>(email: string, url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("x-user-email", email);
  if (typeof init.body === "string") headers.set("content-type", "application/json");

  const response = await fetch(url, { ...init, headers, cache: "no-store" });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "Request failed");
  return body as T;
}

// Saves run one at a time, so an older save can never overwrite a newer one.
let queue: Promise<unknown> = Promise.resolve();

export function enqueueSave<T>(task: () => Promise<T>) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

export const savesSettled = () => queue;
