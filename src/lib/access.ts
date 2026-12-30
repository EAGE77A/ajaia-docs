export type Role = "owner" | "shared" | "none";
export type Action = "read" | "edit" | "delete" | "share";

export function getRole(
  userId: string,
  doc: { ownerId: string; shares: { userId: string }[] },
): Role {
  if (doc.ownerId === userId) return "owner";
  return doc.shares.some((s) => s.userId === userId) ? "shared" : "none";
}

// Owners can do everything. Shared users can read and edit only.
export function can(role: Role, action: Action): boolean {
  if (role === "owner") return true;
  if (role === "shared") return action === "read" || action === "edit";
  return false;
}
