import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { assertConversationAccess } from '@/lib/server/conversations';
import { getWorkspaceId } from '@/lib/server/workspace';

export const runtime = 'nodejs';
const MAX_FILE_SIZE = 50 * 1024 * 1024;
type Params = { params: Promise<{ id: string }> };
export async function POST(request: Request, { params }: Params) {
  try {
    const [{ id }, workspaceId] = await Promise.all([params, getWorkspaceId()]);
    if (!await assertConversationAccess(id, workspaceId)) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
    const form = await request.formData();
    const file = form.get('file');
    const messageId = form.get('message_id');
    if (!(file instanceof File)) return NextResponse.json({ error: 'File is required' }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: 'حداکثر حجم فایل ۵۰ مگابایت است.' }, { status: 413 });
    const bytes = Buffer.from(await file.arrayBuffer());
    const safeName = file.name.replace(/[\\/\0]/g, '_').slice(0, 180) || 'attachment';
    const path = `${workspaceId}/${id}/${crypto.randomUUID()}-${safeName}`;
    const db = getSupabaseAdmin();
    const { error: uploadError } = await db.storage.from('conversation-files').upload(path, bytes, { contentType: file.type || 'application/octet-stream', upsert: false });
    if (uploadError) throw uploadError;
    const { data, error } = await db.from('attachments').insert({ conversation_id: id, workspace_id: workspaceId, message_id: typeof messageId === 'string' ? messageId : null, file_name: safeName, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, storage_path: path, checksum_sha256: createHash('sha256').update(bytes).digest('hex') }).select('id,file_name,mime_type,size_bytes,created_at').single();
    if (error) { await db.storage.from('conversation-files').remove([path]); throw error; }
    return NextResponse.json({ attachment: data }, { status: 201 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Upload failed' }, { status: 503 }); }
}
