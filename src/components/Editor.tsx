"use client";

import { EditorContent, useEditor, useEditorState, type Editor as TiptapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit"; // includes Underline
import { useCallback, useEffect, useRef, useState } from "react";
import { api, enqueueSave, type Doc } from "@/lib/client";

type Props = {
  doc: Doc;
  email: string;
  onSaved: () => void;
  onError: (message: string) => void;
};

type Patch = { title?: string; content?: string };
type Status = "Saved" | "Unsaved changes" | "Saving…" | "Save failed";

export default function Editor({ doc, email, onSaved, onError }: Props) {
  const [title, setTitle] = useState(doc.title);
  const [status, setStatus] = useState<Status>("Saved");
  const pending = useRef<Patch>({});
  const inFlight = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const patch = pending.current;
    if (Object.keys(patch).length === 0) return;
    pending.current = {};
    inFlight.current += 1;
    setStatus("Saving…");

    try {
      await enqueueSave(() =>
        api(email, `/api/documents/${doc.id}`, { method: "PATCH", body: JSON.stringify(patch) }),
      );
      inFlight.current -= 1;
      if (inFlight.current === 0 && Object.keys(pending.current).length === 0) setStatus("Saved");
      onSaved();
    } catch (error) {
      inFlight.current -= 1;
      pending.current = { ...patch, ...pending.current }; // keep for retry
      setStatus("Save failed");
      onError(`Could not save "${doc.title}": ${(error as Error).message}`);
    }
  }, [doc.id, doc.title, email, onSaved, onError]);

  // Keeps the latest save function reachable from timers and cleanup.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const queueChange = useCallback((patch: Patch) => {
    pending.current = { ...pending.current, ...patch };
    setStatus("Unsaved changes");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveRef.current(), 800);
  }, []);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (inFlight.current > 0 || Object.keys(pending.current).length > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      saveRef.current(); // flush when switching document or user
    };
  }, []);

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] } })],
    content: doc.content,
    immediatelyRender: false,
    editorProps: { attributes: { class: "doc-content", "aria-label": "Document body" } },
    onUpdate: ({ editor }) => queueChange({ content: editor.getHTML() }),
  });

  return (
    <div>
      <div className="flex items-center gap-3">
        <input
          value={title}
          maxLength={200}
          aria-label="Document title"
          onChange={(e) => {
            setTitle(e.target.value);
            if (e.target.value.trim()) queueChange({ title: e.target.value.trim() });
            else delete pending.current.title;
          }}
          onBlur={() => {
            if (!title.trim()) setTitle(doc.title);
          }}
          className="min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none"
        />
        <span role="status" className="text-sm text-slate-500">{status}</span>
        {status === "Save failed" && (
          <button onClick={() => save()} className="text-sm text-blue-600 underline">Retry</button>
        )}
      </div>
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="rounded-b-lg border border-t-0 border-slate-200 bg-white" />
    </div>
  );
}

function Toolbar({ editor }: { editor: TiptapEditor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      h1: editor.isActive("heading", { level: 1 }),
      h2: editor.isActive("heading", { level: 2 }),
      h3: editor.isActive("heading", { level: 3 }),
      bullet: editor.isActive("bulletList"),
      ordered: editor.isActive("orderedList"),
    }),
  });
  const chain = () => editor.chain().focus();

  const buttons = [
    { label: "B", name: "Bold", on: active.bold, run: () => chain().toggleBold().run(), style: "font-bold" },
    { label: "I", name: "Italic", on: active.italic, run: () => chain().toggleItalic().run(), style: "italic" },
    { label: "U", name: "Underline", on: active.underline, run: () => chain().toggleUnderline().run(), style: "underline" },
    { label: "H1", name: "Heading 1", on: active.h1, run: () => chain().toggleHeading({ level: 1 }).run() },
    { label: "H2", name: "Heading 2", on: active.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
    { label: "H3", name: "Heading 3", on: active.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
    { label: "• List", name: "Bulleted list", on: active.bullet, run: () => chain().toggleBulletList().run() },
    { label: "1. List", name: "Numbered list", on: active.ordered, run: () => chain().toggleOrderedList().run() },
  ];

  return (
    <div role="toolbar" aria-label="Formatting" className="mt-4 flex flex-wrap gap-1 rounded-t-lg border border-slate-200 bg-slate-100 p-2">
      {buttons.map((b) => (
        <button
          key={b.name}
          type="button"
          title={b.name}
          aria-label={b.name}
          aria-pressed={b.on}
          onMouseDown={(e) => e.preventDefault()}
          onClick={b.run}
          className={`min-w-9 rounded px-2 py-1 text-sm ${b.style ?? ""} ${b.on ? "bg-slate-800 text-white" : "hover:bg-slate-200"}`}
        >
          {b.label}
        </button>
      ))}
    </div>
  );
}
