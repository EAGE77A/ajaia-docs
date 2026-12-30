"use client";

import { useEffect, useRef, useState } from "react";
import { api, USERS, type Doc } from "@/lib/client";

type Props = { doc: Doc; email: string; onClose: () => void; onShared: () => void };

export default function ShareDialog({ doc, email, onClose, onShared }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sharedWith = doc.shares.map((s) => s.user);
  const candidates = USERS.filter(
    (u) => u.email !== doc.owner.email && !sharedWith.some((s) => s.email === u.email),
  );
  const [target, setTarget] = useState(candidates[0]?.email ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function grant() {
    setError("");
    try {
      await api(email, `/api/documents/${doc.id}/share`, {
        method: "POST",
        body: JSON.stringify({ email: target }),
      });
      onShared();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} className="m-auto w-full max-w-sm rounded-lg p-5 shadow-xl backdrop:bg-black/40">
      <h2 className="text-lg font-semibold">Share “{doc.title}”</h2>
      <p className="mt-3 text-sm text-slate-500">
        {sharedWith.length ? `Shared with ${sharedWith.map((u) => u.name).join(", ")}` : "Not shared yet"}
      </p>
      {candidates.length > 0 && (
        <div className="mt-3 flex gap-2">
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label="User to share with" className="min-w-0 flex-1 rounded border border-slate-300 p-2 text-sm">
            {candidates.map((u) => (
              <option key={u.email} value={u.email}>{u.name} ({u.email})</option>
            ))}
          </select>
          <button onClick={grant} className="rounded bg-blue-600 px-3 text-sm text-white">Grant access</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      <button onClick={() => dialog.current?.close()} className="mt-4 text-sm text-slate-600 underline">Close</button>
    </dialog>
  );
}
