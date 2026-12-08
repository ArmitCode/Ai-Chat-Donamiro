"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, Plus, Send, Paperclip, Sparkles, Loader2, Clock3, X, FileText } from "lucide-react";

type Conversation = { id: string; title: string; model: string | null; message_count: number; updated_at: string };
type Message = { id: string; sequence: number; role: string; content: string; created_at: string };
type Attachment = { id: string; message_id: string | null; file_name: string; mime_type: string; size_bytes: number };

export default function ChatWorkspace({ conversationId }: { conversationId?: string }) {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch('/api/conversations', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'خطا در دریافت تاریخچه');
      setConversations(body.conversations ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'خطای دریافت تاریخچه'); }
  }, []);

  const loadConversation = useCallback(async (id: string) => {
    setLoading(true); setError("");
    try {
      const toolResponsePromise = fetch(`/api/conversations/${id}/tools`, { cache: 'no-store' });
      const allMessages: Message[] = [];
      let allAttachments: Attachment[] = [];
      let cursor: number | null = null;
      for (let page = 0; page < 100; page++) {
        const query = cursor === null ? '' : `?after=${cursor}`;
        const messageResponse = await fetch(`/api/conversations/${id}/messages${query}`, { cache: 'no-store' });
        const messageBody = await messageResponse.json();
        if (!messageResponse.ok) throw new Error(messageBody.error || 'خطا در بازیابی مکالمه');
        const batch = (messageBody.messages ?? []) as Message[];
        allMessages.push(...batch);
        if (page === 0) allAttachments = messageBody.attachments ?? [];
        if (batch.length < 200) break;
        cursor = batch[batch.length - 1].sequence;
      }
      setMessages(allMessages);
      setAttachments(allAttachments);
      // Tool results remain separately stored and are not injected into the visible transcript.
      const toolResponse = await toolResponsePromise;
      if (!toolResponse.ok) console.warn('Tool history could not be loaded');
    } catch (e) { setError(e instanceof Error ? e.message : 'خطای بازیابی مکالمه'); setMessages([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadHistory(); }, [loadHistory]);
  useEffect(() => { if (conversationId) void loadConversation(conversationId); else { setMessages([]); setAttachments([]); } }, [conversationId, loadConversation]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const newConversation = async () => {
    setError("");
    try {
      const response = await fetch('/api/conversations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'ساخت مکالمه ناموفق بود');
      await loadHistory();
      router.push(`/chat/${body.conversation.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'خطا در ساخت مکالمه'); }
  };

  const sendMessage = async () => {
    if ((!input.trim() && files.length === 0) || sending) return;
    setError("");
    setSending(true);
    try {
      let id = conversationId;
      if (!id) {
        const create = await fetch('/api/conversations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
        const created = await create.json();
        if (!create.ok) throw new Error(created.error || 'ساخت مکالمه ناموفق بود');
        id = created.conversation.id;
        router.replace(`/chat/${id}`);
      }
      const response = await fetch(`/api/conversations/${id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'user', content: input.trim() }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'ذخیره پیام ناموفق بود');
      const message = body.message as Message;
      setMessages(current => [...current, message]);
      setInput("");
      for (const file of files) {
        const form = new FormData(); form.append('file', file); form.append('message_id', message.id);
        const upload = await fetch(`/api/conversations/${id}/attachments`, { method: 'POST', body: form });
        const uploaded = await upload.json();
        if (!upload.ok) throw new Error(uploaded.error || `آپلود ${file.name} ناموفق بود`);
        setAttachments(current => [...current, { ...uploaded.attachment, message_id: message.id }]);
      }
      setFiles([]);
      await loadHistory();
      // The repository does not yet include an AI/MCP execution engine. This stage persists the prompt safely.
    } catch (e) { setError(e instanceof Error ? e.message : 'ارسال پیام ناموفق بود'); }
    finally { setSending(false); }
  };

  const currentTitle = conversations.find(item => item.id === conversationId)?.title;
  const formatDate = (value: string) => new Date(value).toLocaleString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-72 shrink-0 flex-col border-l border-black/[0.05] bg-white/70 md:flex">
        <div className="flex items-center justify-between border-b border-black/[0.04] px-4 py-4">
          <div><h2 className="text-sm font-semibold text-zinc-900">تاریخچه گفتگوها</h2><p className="mt-0.5 text-[11px] text-zinc-400">ذخیره‌شده در دیتابیس</p></div>
          <button onClick={newConversation} className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white hover:bg-zinc-700" title="گفتگوی جدید"><Plus className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {conversations.length === 0 && <p className="px-3 py-8 text-center text-xs text-zinc-400">هنوز گفتگویی ثبت نشده است</p>}
          {conversations.map(item => <button key={item.id} onClick={() => router.push(`/chat/${item.id}`)} className={`w-full rounded-xl px-3 py-3 text-right transition ${item.id === conversationId ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'}`}>
            <div className="flex items-start gap-2"><MessageSquare className={`mt-0.5 h-4 w-4 shrink-0 ${item.id === conversationId ? 'text-zinc-300' : 'text-zinc-400'}`} /><span className="min-w-0 flex-1 truncate text-xs font-medium">{item.title}</span></div>
            <div className={`mt-2 flex items-center justify-between text-[10px] ${item.id === conversationId ? 'text-zinc-400' : 'text-zinc-400'}`}><span>{item.message_count} پیام</span><span>{formatDate(item.updated_at)}</span></div>
          </button>)}
        </div>
        <div className="border-t border-black/[0.04] p-3 text-[10px] leading-5 text-zinc-400">تاریخچه روی سرور ذخیره می‌شود؛ بستن مرورگر باعث حذف آن نمی‌شود.</div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-black/[0.04] bg-white/80 px-4 py-4 backdrop-blur-md md:px-6">
          <div className="min-w-0"><h1 className="truncate text-base font-semibold text-zinc-900">{currentTitle || (conversationId ? 'گفتگو' : 'چت جدید')}</h1><p className="text-xs text-zinc-400">{conversationId ? 'مکالمه پایدار · بازیابی‌شده از دیتابیس' : 'یک مکالمه جدید ایجاد کنید'}</p></div>
          <div className="flex items-center gap-2"><button onClick={newConversation} className="pill"><Plus className="h-3.5 w-3.5" /> گفتگوی جدید</button><span className="hidden rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] text-emerald-700 sm:inline-flex">Persistent storage</span></div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto max-w-3xl space-y-4">
            {loading && <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-zinc-400" /></div>}
            {!loading && messages.length === 0 && <div className="card mx-auto mt-10 max-w-lg p-8 text-center"><div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100"><Sparkles className="h-6 w-6 text-zinc-500" /></div><h2 className="mb-2 text-lg font-semibold text-zinc-900">شروع یک گفتگوی جدید</h2><p className="mb-6 text-sm leading-relaxed text-zinc-500">پیام‌ها و فایل‌های این گفتگو در دیتابیس ذخیره می‌شوند. بعداً می‌توانید از تاریخچه آن را ادامه دهید.</p><div className="flex flex-wrap justify-center gap-2"><span className="pill">مدل‌های رایگان</span><span className="pill">OpenRouter</span><span className="pill">MCP Tools</span></div></div>}
            {messages.map(message => <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-start' : 'justify-end'}`}><div className={`max-w-[90%] rounded-2xl px-4 py-3 md:max-w-[82%] ${message.role === 'user' ? 'rounded-tr-md bg-zinc-900 text-white' : 'rounded-tl-md border border-zinc-100 bg-white text-zinc-800 shadow-sm'}`}><p className="whitespace-pre-wrap text-sm leading-7" dir="auto">{message.content}</p><div className={`mt-2 flex items-center gap-1 text-[10px] ${message.role === 'user' ? 'text-zinc-400' : 'text-zinc-400'}`}><Clock3 className="h-3 w-3" />{formatDate(message.created_at)}</div>{attachments.filter(a => a.message_id === message.id).map(a => <a key={a.id} href={`/api/conversations/${conversationId}/attachments/${a.id}`} className="mt-2 flex items-center gap-2 rounded-lg bg-white/10 px-2 py-1.5 text-xs underline-offset-2 hover:underline"><FileText className="h-3.5 w-3.5" />{a.file_name}</a>)}</div></div>)}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="border-t border-black/[0.04] bg-white/90 px-4 py-4 backdrop-blur-md md:px-8"><div className="mx-auto max-w-3xl">
          {error && <div className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700"><span>{error}</span><button onClick={() => setError('')}><X className="h-4 w-4" /></button></div>}
          {files.length > 0 && <div className="mb-2 flex flex-wrap gap-2">{files.map((file, index) => <span key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs text-zinc-600"><FileText className="h-3.5 w-3.5" />{file.name}<button onClick={() => setFiles(current => current.filter((_, i) => i !== index))}><X className="h-3 w-3" /></button></span>)}</div>}
          <div className="card flex items-end gap-3 p-3 shadow-sm">
            <input ref={fileInput} type="file" multiple className="hidden" onChange={e => setFiles(current => [...current, ...Array.from(e.target.files ?? [])])} />
            <button type="button" onClick={() => fileInput.current?.click()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700" title="پیوست فایل"><Paperclip className="h-5 w-5" strokeWidth={1.75} /></button>
            <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} placeholder="پیام خود را بنویسید... (فارسی یا انگلیسی)" rows={1} className="bidi-auto max-h-40 min-h-[40px] flex-1 resize-y bg-transparent py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none" dir="auto" />
            <button type="button" onClick={() => void sendMessage()} disabled={(!input.trim() && files.length === 0) || sending} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition enabled:hover:bg-zinc-800 disabled:opacity-40">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" strokeWidth={2} />}</button>
          </div><p className="mt-2 text-center text-[11px] text-zinc-400">ذخیره پیام و فایل در دیتابیس · فایل حداکثر ۵۰ مگابایت</p>
        </div></div>
      </section>
    </div>
  );
}
