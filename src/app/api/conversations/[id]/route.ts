import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

type Params = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    const conversation = await assertConversationAccess(id, workspaceId);
    if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    return NextResponse.json({ conversation });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}
export async function PATCH(request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const body = await request.json();
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.title === 'string') updates.title = body.title.slice(0, 180);
    if (typeof body.model === 'string' || body.model === null) updates.model = body.model;
    if (typeof body.provider === 'string' || body.provider === null) updates.provider = body.provider;
    if (body.status === 'active' || body.status === 'archived') updates.status = body.status;
    const { data, error } = await getSupabaseAdmin().from('conversations').update(updates).eq('id', id).eq('workspace_id', workspaceId).select().single();
    if (error) throw error;
    return NextResponse.json({ conversation: data });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    const { error } = await getSupabaseAdmin().from('conversations').update({ status: 'deleted', updated_at: new Date().toISOString() }).eq('id', id).eq('workspace_id', workspaceId);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 }); }
}
