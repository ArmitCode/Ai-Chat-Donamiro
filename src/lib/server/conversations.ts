import 'server-only';
import { getSupabaseAdmin } from './supabase';

export async function assertConversationAccess(conversationId: string, workspaceId: string) {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from('conversations').select('id,workspace_id,title,model,provider,status,message_count,last_message_at,created_at,updated_at').eq('id', conversationId).eq('workspace_id', workspaceId).neq('status', 'deleted').maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return data;
}

export function estimateTokens(value: string) { return Math.ceil(value.length / 3.6); }
