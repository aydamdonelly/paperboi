import { NextRequest } from 'next/server';
import { getOpenAI, OPENAI_CHAT_MODEL } from '@/lib/openai';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { messages, contextChunks } = body as {
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
    contextChunks: Array<{ paperId: string; page: number; text: string; citation: string }>;
    voice?: boolean;
  };
  if (!Array.isArray(messages)) {
    return new Response(JSON.stringify({ error: 'Invalid body' }), { status: 400 });
  }
  const system = {
    role: 'system' as const,
    content: `You are PaperRunner. Use ONLY provided context.
Cite like ([Short], p. X). Prefer short, clear sentences.
If the user mentions Figure N or a reference (e.g., "Smith et al., 2019", [12]), identify best match in loaded library and suggest a jump token.
You can emit jump tokens like #paper:<id>:page:<n> or #paper:<id>:figure:<n>.`
  };

  const contextStr = contextChunks?.map(c => `Paper ${c.paperId} p.${c.page} ${c.citation}:\n${c.text}`).join('\n\n') ?? '';
  const openai = getOpenAI();

  const stream = await openai.chat.completions.create({
    model: OPENAI_CHAT_MODEL,
    messages: [system, { role: 'system', content: `Context:\n${contextStr}` }, ...messages],
    stream: true,
    temperature: 0.2,
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      for await (const part of stream) {
        const delta = part.choices?.[0]?.delta?.content ?? '';
        if (delta) controller.enqueue(encoder.encode(delta));
      }
      controller.close();
    }
  });

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive'
    }
  });
}

