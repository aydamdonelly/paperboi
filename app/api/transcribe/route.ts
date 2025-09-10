import { NextRequest } from 'next/server';
import { getOpenAI, OPENAI_WHISPER_MODEL } from '@/lib/openai';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof Blob)) {
    return new Response(JSON.stringify({ error: 'file missing' }), { status: 400 });
  }
  const openai = getOpenAI();
  const transcription = await openai.audio.transcriptions.create({
    model: OPENAI_WHISPER_MODEL,
    file,
    response_format: 'json'
  } as any);
  // openai@5 accepts Blob in edge/node, cast any for TS compat
  return Response.json({ text: (transcription as any).text ?? '' });
}

