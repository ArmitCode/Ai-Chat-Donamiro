import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess, estimateTokens } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

export const runtime = 'nodejs';
type Params = { params: Promise<{ id: string }> };
export async function POST(_request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'برای خلاصه‌سازی خودکار، OPENROUTER_API_KEY را در متغیرهای محیطی سرور تنظیم کنید.' }, { status: 409 });
    const db = getSupabaseAdmin();
    const { data: latestSummary, error: summaryError } = await db.from('conversation_summaries').select('through_sequence').eq('conversation_id', id).order('through_sequence', { ascending: false }).limit(1).maybeSingle();
    if (summaryError) throw summaryError;
    const { data: oldMessages, error } = await db.from('messages').select('id,sequence,role,content').eq('conversation_id', id).gt('sequence', latestSummary?.through_sequence ?? 0).order('sequence', { ascending: true }).limit(100);
    if (error) throw error;
    if (!oldMessages || oldMessages.length < 8) return NextResponse.json({ error: 'برای فشرده‌سازی حداقل ۸ پیام جدید لازم است.' }, { status: 409 });
    const keepFrom = Math.max(0, oldMessages.length - 8);
    const compactMessages = oldMessages.slice(0, keepFrom);
    if (!compactMessages.length) return NextResponse.json({ error: 'پیام قدیمی کافی برای فشرده‌سازی وجود ندارد.' }, { status: 409 });
    const { data: toolCalls, error: toolsError } = await db.from('tool_calls').select('message_id,tool_name,server_name,status,tool_results(text_excerpt,is_error)').eq('conversation_id', id).in('message_id', compactMessages.map(message => message.id).filter(Boolean)).limit(100);
    if (toolsError) throw toolsError;
    const boundedMessages = compactMessages.map(message => ({ ...message, content: String(message.content).slice(0, 8000) }));
    const sourceText = (boundedMessages.map(m => `${m.role.toUpperCase()}: ${m.content}`).join('\n\n') + '\n\nMCP TOOL OUTCOMES:\n' + (toolCalls ?? []).map(call => `${call.server_name ?? 'MCP'} / ${call.tool_name} [${call.status}]: ${(call.tool_results ?? []).map((r: { text_excerpt?: string; is_error?: boolean }) => `${r.is_error ? 'ERROR: ' : ''}${String(r.text_excerpt ?? '').slice(0, 4000)}`).join('\n')}`).join('\n')).slice(0, 120000);
    if (estimateTokens(sourceText) < 24000) return NextResponse.json({ error: 'هنوز به آستانه فشرده‌سازی ۲۴ هزار توکن نرسیده است.', estimatedTokens: estimateTokens(sourceText) }, { status: 409 });
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.COMPACTION_MODEL || 'openai/gpt-4o-mini', temperature: 0.1, messages: [
        { role: 'system', content: 'Summarize this conversation segment for future continuation. Preserve user goals, constraints, decisions, facts, unresolved tasks, names, exact technical identifiers, and tool outcomes. Do not invent. Write a compact but information-dense summary in the same language as the conversation.' },
        { role: 'user', content: sourceText },
      ] }),
    });
    const result = await response.json();
    if (!response.ok) return NextResponse.json({ error: result?.error?.message || 'Compaction provider failed' }, { status: 502 });
    const summary = result?.choices?.[0]?.message?.content;
    if (typeof summary !== 'string' || !summary.trim()) return NextResponse.json({ error: 'مدل خلاصه معتبری برنگرداند.' }, { status: 502 });
    const throughSequence = Number(compactMessages[compactMessages.length - 1].sequence);
    const { data: saved, error: saveError } = await db.from('conversation_summaries').insert({ conversation_id: id, from_sequence: Number(compactMessages[0].sequence), through_sequence: throughSequence, summary, model: process.env.COMPACTION_MODEL || 'openai/gpt-4o-mini' }).select().single();
    if (saveError) throw saveError;
    return NextResponse.json({ summary: saved, compactedMessages: compactMessages.length, originalsPreserved: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Compaction failed' }, { status: 503 }); }
}
