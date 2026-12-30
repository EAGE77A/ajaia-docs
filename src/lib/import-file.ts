import { Marked } from "marked";
import { ApiError } from "./api";

const MAX_BYTES = 1_000_000;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Raw HTML inside Markdown is shown as text, never stored as markup.
const markdown = new Marked({
  renderer: { html: ({ text }) => escapeHtml(text) },
});

const textToHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .filter((block) => block.trim())
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");

export async function importFile(file: File) {
  const match = /^(.*)\.(txt|md)$/i.exec(file.name);
  if (!match) throw new ApiError(415, "Only .txt and .md files are supported");
  if (file.size > MAX_BYTES) throw new ApiError(413, "File must be 1 MB or smaller");

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new ApiError(415, "File must be UTF-8 text");
  }
  text = text.replace(/\r\n?/g, "\n");

  const isMarkdown = match[2].toLowerCase() === "md";
  return {
    title: match[1].trim().slice(0, 200) || "Untitled document",
    content: isMarkdown ? await markdown.parse(text) : textToHtml(text),
  };
}
