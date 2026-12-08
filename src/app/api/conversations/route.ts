import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { getWorkspaceId } from '@/lib/server/workspace';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const workspaceId = await getWorkspaceId();
    const { data, error } = await getSupabaseAdmin().from('conversations')
      .select('id,title,model,provider,status,message_count,last_message_at,created_at,updated_at')
      .eq('workspace_id', workspaceId).neq('status', 'deleted').order('updated_at', { ascending: false }).limit(100);
    if (error) throw error;
    return NextResponse.json({ conversations: data ?? [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const workspaceId = await getWorkspaceId();
    const body = await request.json().catch(() => ({}));
    const title = typeof body.title === 'string' ? body.title.slice(0, 180) : 'گفتگوی جدید';
    const { data, error } = await getSupabaseAdmin().from('conversations')
      .insert({ workspace_id: workspaceId, title, model: body.model ?? null, provider: body.provider ?? null })
      .select('id,title,model,provider,status,message_count,last_message_at,created_at,updated_at').single();
    if (error) throw error;
    return NextResponse.json({ conversation: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 503 });
  }
}
