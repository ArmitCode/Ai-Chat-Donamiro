import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

type Params = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const url = new URL(request.url);
    const after = url.searchParams.get('after');
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || 200)));
    let query = getSupabaseAdmin().from('messages').select('id,sequence,role,content,model,status,token_estimate,metadata,created_at').eq('conversation_id', id).order('sequence', { ascending: true }).limit(limit);
    if (after) query = query.gt('sequence', Number(after));
    const { data, error } = await query;
    if (error) throw error;
    const { data: attachments, error: attachmentError } = await getSupabaseAdmin().from('attachments').select('id,message_id,file_name,mime_type,size_bytes,created_at').eq('conversation_id', id);
    if (attachmentError) throw attachmentError;
    return NextResponse.json({ messages: data ?? [], attachments: attachments ?? [] });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    const conversation = await assertConversationAccess(id, workspaceId);
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const body = await request.json();
    const role = ['user', 'assistant', 'system', 'tool'].includes(body.role) ? body.role : null;
    if (!role || typeof body.content !== 'string' || body.content.length > 500_000) return NextResponse.json({ error: 'Invalid message payload' }, { status: 400 });
    const db = getSupabaseAdmin();
    const { data: message, error } = await db.from('messages').insert({ conversation_id: id, role, content: body.content, model: body.model ?? null, status: body.status ?? 'complete', token_estimate: Math.ceil(body.content.length / 3.6), metadata: body.metadata ?? {} }).select().single();
    if (error) throw error;
    const title = conversation.message_count === 0 && role === 'user' ? body.content.trim().slice(0, 72) || 'گفتگوی جدید' : conversation.title;
    const { error: updateError } = await db.from('conversations').update({ title, message_count: (conversation.message_count ?? 0) + 1, last_message_at: message.created_at, updated_at: message.created_at }).eq('id', id).eq('workspace_id', workspaceId);
    if (updateError) throw updateError;
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}
