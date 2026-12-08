import { NextResponse } from 'next/server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { getSupabaseAdmin } from '@/lib/server/supabase';
import { getWorkspaceId } from '@/lib/server/workspace';

export async function GET() {
  try {
    const workspaceId = await getWorkspaceId();
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('mcp_servers')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ servers: data ?? [] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const workspaceId = await getWorkspaceId();
    const body = await request.json();
    const { name, url, transport, headers } = body;

    if (!name || !url) {
      return NextResponse.json({ error: 'name and url are required' }, { status: 400 });
    }

    // ۱. ساخت کلاینت MCP و اتصال واقعی به سرور
    const client = new Client({ name: 'mcp-ai-workspace', version: '1.0.0' });
    const transportInstance = new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: headers ?? {} },
    });

    await client.connect(transportInstance);

    // ۲. کشف ابزارهای موجود روی سرور
    const tools = await client.listTools();
    await client.close();

    // ۳. ذخیره در دیتابیس
    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('mcp_servers')
      .insert({
        workspace_id: workspaceId,
        name,
        url,
        transport: transport ?? 'streamable-http',
        headers: headers ?? {},
      })
      .select()
      .single();
    if (error) throw error;

    return NextResponse.json({
      server: data,
      tools: tools.tools.map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Connection failed' },
      { status: 500 }
    );
  }
}
