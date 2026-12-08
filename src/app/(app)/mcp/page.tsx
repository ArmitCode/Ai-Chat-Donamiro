"use client";

import { useEffect, useState } from "react";
import { Server, Plus, Loader2, CheckCircle2, XCircle, Wrench } from "lucide-react";

type McpServer = {
  id: string;
  name: string;
  url: string;
  transport: string;
  is_active: boolean;
};

type McpTool = { name: string; description?: string };

export default function McpPage() {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [tools, setTools] = useState<Record<string, McpTool[]>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadServers() {
    setLoading(true);
    try {
      const res = await fetch("/api/mcp");
      if (!res.ok) throw new Error("Failed to load servers");
      const data = await res.json();
      setServers(data.servers ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  async function addServer() {
    const name = prompt("نام سرور MCP:");
    if (!name) return;
    const url = prompt("آدرس URL سرور MCP (مثلاً https://example.com/mcp):");
    if (!url) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Connection failed");
      setTools((prev) => ({ ...prev, [data.server.id]: data.tools ?? [] }));
      await loadServers();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => { loadServers(); }, []);

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-black/[0.04] bg-white/80 px-6 py-5 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-zinc-900">سرورهای MCP</h1>
            <p className="mt-0.5 text-sm text-zinc-500">
              اتصال به سرورهای MCP و کشف ابزارها
            </p>
          </div>
          <button
            onClick={addServer}
            disabled={submitting}
            className="flex items-center gap-2 rounded-xl bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {submitting ? "در حال اتصال..." : "افزودن سرور"}
          </button>
        </div>
      </header>

      {error && (
        <div className="mx-6 mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-zinc-400">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : servers.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="card max-w-md p-8 text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100">
                <Server className="h-6 w-6 text-zinc-500" />
              </div>
              <h2 className="mb-2 text-lg font-semibold text-zinc-900">هنوز سروری اضافه نشده</h2>
              <p className="mb-6 text-sm leading-relaxed text-zinc-500">
                با دکمه «افزودن سرور» اولین اتصال MCP خود را بسازید.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {servers.map((server) => (
              <div key={server.id} className="card p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-zinc-900">{server.name}</h3>
                  {server.is_active ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <XCircle className="h-4 w-4 text-zinc-400" />
                  )}
                </div>
                <p className="mb-4 truncate text-xs text-zinc-500" dir="ltr">{server.url}</p>
                <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                  <Wrench className="h-3.5 w-3.5" />
                  {(tools[server.id]?.length ?? 0)} ابزار کشف شد
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
