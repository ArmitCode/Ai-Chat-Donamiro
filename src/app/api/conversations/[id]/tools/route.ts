import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

type Params = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const { data, error } = await getSupabaseAdmin().from('tool_calls').select('*,tool_results(*)').eq('conversation_id', id).order('created_at', { ascending: true });
    if (error) throw error;
    return NextResponse.json({ toolCalls: data ?? [] });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}
export async function POST(request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const body = await request.json();
    if (typeof body.tool_name !== 'string' || !body.tool_name.trim()) return NextResponse.json({ error: 'tool_name is required' }, { status: 400 });
    const db = getSupabaseAdmin();
    const { data: call, error } = await db.from('tool_calls').insert({ conversation_id: id, message_id: body.message_id ?? null, server_name: body.server_name ?? null, tool_name: body.tool_name, arguments: body.arguments ?? {}, status: body.status ?? 'queued', external_call_id: body.external_call_id ?? null, started_at: body.started_at ?? null }).select().single();
    if (error) throw error;
    if (body.result !== undefined) {
      const serialized = JSON.stringify(body.result);
      const { error: resultError } = await db.from('tool_results').insert({ tool_call_id: call.id, conversation_id: id, result: body.result, text_excerpt: typeof body.text_excerpt === 'string' ? body.text_excerpt.slice(0, 12000) : serialized.slice(0, 12000), is_error: Boolean(body.is_error), byte_size: Buffer.byteLength(serialized) });
      if (resultError) throw resultError;
    }
    return NextResponse.json({ toolCall: call }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}


export async function PATCH(request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const body = await request.json();
    if (typeof body.tool_call_id !== 'string') return NextResponse.json({ error: 'tool_call_id is required' }, { status: 400 });
    const allowed = ['queued', 'running', 'succeeded', 'failed', 'cancelled', 'unknown'];
    const db = getSupabaseAdmin();
    const updates: Record<string, unknown> = {};
    if (allowed.includes(body.status)) updates.status = body.status;
    if (body.started_at) updates.started_at = body.started_at;
    if (body.finished_at) updates.finished_at = body.finished_at;
    const { data: call, error } = await db.from('tool_calls').update(updates).eq('id', body.tool_call_id).eq('conversation_id', id).select().maybeSingle();
    if (error) throw error;
    if (!call) return NextResponse.json({ error: 'Tool call not found' }, { status: 404 });
    if (body.result !== undefined) {
      const serialized = JSON.stringify(body.result);
      const { error: resultError } = await db.from('tool_results').insert({ tool_call_id: call.id, conversation_id: id, result: body.result, text_excerpt: typeof body.text_excerpt === 'string' ? body.text_excerpt.slice(0, 12000) : serialized.slice(0, 12000), is_error: Boolean(body.is_error), byte_size: Buffer.byteLength(serialized) });
      if (resultError) throw resultError;
    }
    return NextResponse.json({ toolCall: call });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Tool update failed' }, { status: 503 }); }
}
