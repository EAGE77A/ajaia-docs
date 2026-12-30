import { z } from "zod";

const title = z
  .string()
  .trim()
  .min(1, "Title is required")
  .max(200, "Title is too long");

export const createSchema = z.object({ title: title.optional() });

export const updateSchema = z
  .object({
    title: title.optional(),
    content: z.string().max(2_000_000, "Document is too large").optional(),
  })
  .refine((v) => v.title !== undefined || v.content !== undefined, "Nothing to update");

export const shareSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
});
