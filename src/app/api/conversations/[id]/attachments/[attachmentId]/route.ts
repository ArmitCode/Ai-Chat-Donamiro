import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

type Params = { params: Promise<{ id: string; attachmentId: string }> };
export async function GET(_request: Request, { params }: Params) {
  try {
    const [{ id, attachmentId }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const db = getSupabaseAdmin();
    const { data: attachment, error } = await db.from('attachments').select('storage_path,file_name,mime_type').eq('id', attachmentId).eq('conversation_id', id).eq('workspace_id', workspaceId).maybeSingle();
    if (error) throw error;
    if (!attachment) return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    const { data, error: signedError } = await db.storage.from('conversation-files').createSignedUrl(attachment.storage_path, 60, { download: attachment.file_name });
    if (signedError) throw signedError;
    return NextResponse.redirect(data.signedUrl, 302);
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Attachment retrieval failed' }, { status: 503 }); }
}
