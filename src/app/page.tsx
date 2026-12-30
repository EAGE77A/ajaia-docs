"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Editor from "@/components/Editor";
import ShareDialog from "@/components/ShareDialog";
import { api, savesSettled, USERS, type Doc, type Summary } from "@/lib/client";

// The active user is remembered in this browser across refreshes.
const listeners = new Set<() => void>();
let currentEmail: string | null = null;

function readEmail() {
  if (currentEmail) return currentEmail;
  try {
    const stored = localStorage.getItem("active-user");
    currentEmail = USERS.find((u) => u.email === stored)?.email ?? USERS[0].email;
  } catch {
    currentEmail = USERS[0].email;
  }
  return currentEmail;
}

function switchUser(email: string) {
  currentEmail = email;
  try {
    localStorage.setItem("active-user", email);
  } catch {}
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export default function Home() {
  const email = useSyncExternalStore(subscribe, readEmail, () => null);
  if (!email) return null;

  return (
    <div className="mx-auto max-w-6xl p-4">
      <header className="flex items-center justify-between border-b border-slate-200 pb-3">
        <h1 className="text-xl font-bold">Ajaia Docs</h1>
        <label className="text-sm">
          Signed in as{" "}
          <select value={email} onChange={(e) => switchUser(e.target.value)} className="rounded border border-slate-300 bg-white p-1">
            {USERS.map((u) => (
              <option key={u.email} value={u.email}>{u.name}</option>
            ))}
          </select>
        </label>
      </header>
      {/* The key resets all document state when the user changes. */}
      <Workspace key={email} email={email} />
    </div>
  );
}

function Workspace({ email }: { email: string }) {
  const [lists, setLists] = useState<{ owned: Summary[]; shared: Summary[] } | null>(null);
  const [tab, setTab] = useState<"owned" | "shared">("owned");
  const [doc, setDoc] = useState<Doc | null>(null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    api<{ owned: Summary[]; shared: Summary[] }>(email, "/api/documents")
      .then(setLists)
      .catch((e: Error) => setError(e.message));
  }, [email]);

  useEffect(refresh, [refresh]);

  // Runs an action with a shared busy flag and error banner.
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function load(id: string) {
    await savesSettled(); // don't read a document that is still being saved
    setDoc(await api<Doc>(email, `/api/documents/${id}`));
  }

  const open = (id: string) => run(() => load(id));

  const create = (body: string | FormData) =>
    run(async () => {
      const created = await api<{ id: string }>(email, "/api/documents", { method: "POST", body });
      setTab("owned");
      await load(created.id);
      refresh();
    });

  function upload(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    create(form);
  }

  const remove = (target: Doc) =>
    run(async () => {
      if (!window.confirm(`Delete "${target.title}"?`)) return;
      setDoc(null); // unmounting flushes pending edits before the delete
      await savesSettled();
      await api(email, `/api/documents/${target.id}`, { method: "DELETE" });
      refresh();
    });

  return (
    <>
      {error && (
        <div role="alert" className="mt-3 flex justify-between rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss">✕</button>
        </div>
      )}
      <div className="mt-4 flex flex-col gap-6 md:flex-row">
        <aside className="md:w-64 md:shrink-0">
          <button disabled={busy} onClick={() => create("{}")} className="w-full rounded bg-blue-600 py-2 text-sm font-medium text-white disabled:opacity-50">
            New document
          </button>
          <label className="mt-2 block cursor-pointer rounded border border-slate-300 bg-white py-2 text-center text-sm focus-within:ring-2">
            Upload .txt or .md
            <input
              type="file"
              accept=".txt,.md"
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>

          <div className="mt-4 flex border-b border-slate-200 text-sm">
            {(["owned", "shared"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`flex-1 py-2 ${tab === t ? "border-b-2 border-blue-600 font-semibold" : "text-slate-500"}`}>
                {t === "owned" ? "Owned" : "Shared"} ({lists?.[t].length ?? 0})
              </button>
            ))}
          </div>

          <ul className="mt-2 space-y-1">
            {lists?.[tab].map((d) => (
              <li key={d.id}>
                <button onClick={() => open(d.id)} className={`w-full rounded p-2 text-left ${doc?.id === d.id ? "bg-blue-100" : "hover:bg-slate-100"}`}>
                  <span className="block truncate text-sm font-medium">{d.title}</span>
                  <span className="text-xs text-slate-500">
                    {tab === "owned" ? "Owned by you" : `Shared by ${d.owner.name}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {lists && lists[tab].length === 0 && (
            <p className="mt-3 text-sm text-slate-500">
              {tab === "owned" ? "No documents yet." : "Nothing shared with you yet."}
            </p>
          )}
        </aside>

        <main className="min-w-0 flex-1">
          {doc ? (
            <>
              <div className="mb-3 flex items-center gap-3 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${doc.role === "owner" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
                  {doc.role === "owner" ? "Owned" : `Shared by ${doc.owner.name}`}
                </span>
                {doc.role === "owner" && (
                  <>
                    <button onClick={() => setSharing(true)} className="ml-auto rounded border border-slate-300 bg-white px-3 py-1">Share</button>
                    <button disabled={busy} onClick={() => remove(doc)} className="text-red-600">Delete</button>
                  </>
                )}
              </div>
              <Editor key={doc.id} doc={doc} email={email} onSaved={refresh} onError={setError} />
              {sharing && (
                <ShareDialog
                  doc={doc}
                  email={email}
                  onClose={() => setSharing(false)}
                  onShared={() => {
                    setSharing(false);
                    // Only the share list changes; the open editor is left alone.
                    api<Doc>(email, `/api/documents/${doc.id}`)
                      .then((fresh) => setDoc(fresh))
                      .catch((e: Error) => setError(e.message));
                  }}
                />
              )}
            </>
          ) : (
            <p className="mt-10 text-center text-slate-500">Select or create a document to start writing.</p>
          )}
        </main>
      </div>
    </>
  );
}
