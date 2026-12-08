import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess, estimateTokens } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

type Params = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const db = getSupabaseAdmin();
    const { data: summaries, error: summaryError } = await db.from('conversation_summaries')
      .select('summary,key_facts,decisions,open_tasks,through_sequence')
      .eq('conversation_id', id).order('through_sequence', { ascending: false }).limit(1);
    if (summaryError) throw summaryError;
    const summarizedThrough = summaries?.[0]?.through_sequence ?? 0;
    const [{ data: messages, error: messageError }, { data: recentTools, error: toolsError }] = await Promise.all([
      db.from('messages').select('id,sequence,role,content,model,created_at').eq('conversation_id', id).gt('sequence', summarizedThrough).order('sequence', { ascending: false }).limit(40),
      db.from('tool_calls').select('id,tool_name,server_name,status,created_at,tool_results(text_excerpt,is_error)').eq('conversation_id', id).order('created_at', { ascending: false }).limit(10),
    ]);
    if (messageError || toolsError) throw messageError || toolsError;
    const orderedMessages = (messages ?? []).reverse();
    const summary = summaries?.[0] ?? null;
    const payload = { summary, messages: orderedMessages, recentToolResults: recentTools ?? [] };
    const estimatedTokens = estimateTokens(JSON.stringify(payload));
    return NextResponse.json({ context: payload, estimatedTokens, thresholdTokens: 24000, compactionRecommended: estimatedTokens > 24000 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Context retrieval failed' }, { status: 503 }); }
}
