import { NextRequest } from 'next/server';
import { getOpenAI, OPENAI_EMBED_MODEL } from '@/lib/openai';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { chunks } = body as { chunks: Array<{ id: string; text: string }> };
  if (!Array.isArray(chunks)) {
    return new Response(JSON.stringify({ error: 'Invalid body' }), { status: 400 });
  }
  const openai = getOpenAI();
  const input = chunks.map(c => c.text);
  const { data } = await openai.embeddings.create({
    model: OPENAI_EMBED_MODEL,
    input
  });
  const vectors = data.map((d, i) => ({ id: chunks[i].id, vector: d.embedding }));
  return Response.json({ vectors });
}

