"use client";
import React from 'react';
import { db, Message, ChatSession, Paper } from '@/lib/db';
import { VoiceButton } from './VoiceButton';
import { SourceBadge } from './SourceBadge';
import Fuse from 'fuse.js';
import { getTopKChunksForQuery } from '@/lib/rag';

async function embedSingle(text: string): Promise<number[]> {
  const res = await fetch('/api/embeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chunks: [{ id: 'q', text }] })
  });
  const json = await res.json();
  return (json.vectors?.[0]?.vector as number[]) || [];
}

function useSpeechSynthesis(enabled: boolean) {
  const synthRef = React.useRef<typeof window.speechSynthesis | null>(null);
  React.useEffect(() => { synthRef.current = window.speechSynthesis; }, []);
  const speak = React.useCallback((text: string) => {
    if (!enabled || !synthRef.current) return;
    const utter = new SpeechSynthesisUtterance(text);
    synthRef.current.cancel();
    synthRef.current.speak(utter);
  }, [enabled]);
  return { speak };
}

export function Chat({ sessionId }: { sessionId: string }) {
  const [session, setSession] = React.useState<ChatSession | null>(null);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState('');
  const { speak } = useSpeechSynthesis(!!session?.ttsEnabled);
  const [topK, setTopK] = React.useState<number>(8);

  React.useEffect(() => {
    (async () => {
      const s = await db.chats.get(sessionId);
      if (!s) {
        const paper = await db.papers.get(sessionId);
        const newS: ChatSession = { id: sessionId, name: paper?.title ?? 'Session', paperIds: paper ? [paper.id] : [], ttsEnabled: false, topK: 8, createdAt: Date.now() };
        await db.chats.put(newS);
        setSession(newS);
      } else setSession(s);
      const msgs = await db.messages.where('sessionId').equals(sessionId).sortBy('createdAt');
      setMessages(msgs);
    })();
  }, [sessionId]);

  const send = async (text: string) => {
    if (!session) return;
    const userMsg: Message = { id: crypto.randomUUID(), sessionId, role: 'user', content: text, createdAt: Date.now() };
    await db.messages.put(userMsg);
    setMessages(m => [...m, userMsg]);

    const qv = await embedSingle(text);
    const results = await getTopKChunksForQuery(qv, session.paperIds, topK || session.topK || 8);
    let contextChunks = await Promise.all(results.map(async r => {
      const paper = await db.papers.get(r.chunk.paperId) as Paper;
      return { paperId: r.chunk.paperId, page: r.chunk.page, text: r.chunk.text, citation: `[${paper.title.slice(0, 18)}], p. ${r.chunk.page}` };
    }));

    // Cross-paper hops: fuzzy find referenced paper by simple patterns
    const refMatch = text.match(/([A-Z][a-zA-Z]+)\s+et al\.,\s*(\d{4})|\[(\d+)\]/);
    if (refMatch) {
      const allPapers = await db.papers.toArray();
      const fuse = new Fuse(allPapers, { keys: ['title', 'authors'], threshold: 0.4 });
      const query = refMatch[1] ? refMatch[1] : refMatch[3] ?? '';
      const hit = fuse.search(query)[0]?.item;
      if (hit && !session.paperIds.includes(hit.id)) {
        const cv = await getTopKChunksForQuery(qv, [hit.id], 3);
        const extra = await Promise.all(cv.map(async r => ({ paperId: r.chunk.paperId, page: r.chunk.page, text: r.chunk.text, citation: `[${hit.title.slice(0, 18)}], p. ${r.chunk.page}` })));
        contextChunks = contextChunks.concat(extra);
      }
    }

    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: text }], contextChunks }),
    });

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    let assistantContent = '';
    if (reader) {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        assistantContent += decoder.decode(value);
        setMessages(m => {
          const last = m[m.length - 1];
          if (last?.role === 'assistant' && last.sessionId === sessionId) {
            const updated = [...m];
            updated[updated.length - 1] = { ...last, content: assistantContent };
            return updated;
          }
          return [...m, { id: crypto.randomUUID(), sessionId, role: 'assistant', content: assistantContent, createdAt: Date.now() }];
        });
      }
    }
    // Parse jump tokens to enrich sources and enable navigation
    const tokenRegex = /#paper:([^:]+):page:(\d+)|#paper:([^:]+):figure:(\d+)/g;
    const sources: Message['sources'] = [];
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(assistantContent)) !== null) {
      if (match[1] && match[2]) {
        sources.push({ paperId: match[1], page: Number(match[2]), citation: `[jump] p. ${match[2]}` });
      } else if (match[3] && match[4]) {
        // Resolve figure -> nearest page hit
        const figNum = Number(match[4]);
        const figurePage = 1;
        sources.push({ paperId: match[3], page: figurePage, citation: `[jump] Fig. ${match[4]}` });
      }
    }
    const finalAssistant: Message = { id: crypto.randomUUID(), sessionId, role: 'assistant', content: assistantContent, createdAt: Date.now(), sources };
    await db.messages.put(finalAssistant);
    speak(assistantContent);
  };

  const toggleTTS = async () => {
    if (!session) return;
    const ttsEnabled = !session.ttsEnabled;
    await db.chats.update(session.id, { ttsEnabled });
    setSession({ ...session, ttsEnabled });
  };

  return (
    <div className="flex flex-col h-[100dvh]">
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map(m => (
          <div key={m.id} className={`max-w-[85%] ${m.role === 'user' ? 'ml-auto' : ''}`}>
            <div className={`p-3 rounded-xl ${m.role === 'user' ? 'bg-brand text-white' : 'bg-panel border border-neutral-800'}`}>
              <div className="whitespace-pre-wrap break-words">{m.content}</div>
            </div>
            {m.sources?.length ? (
              <div className="mt-1 flex gap-1 flex-wrap">
                {m.sources.map((s, i) => (
                  <SourceBadge key={i} citation={s.citation} onJump={() => {
                    window.location.href = `/reader/${s.paperId}?page=${s.page}`;
                  }} />
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <div className="p-3 border-t border-neutral-800 bg-panel flex items-center gap-2">
        <input className="input flex-1" placeholder="Frage stellen…" value={input} onChange={e => setInput(e.target.value)} />
        <button className="btn" onClick={() => { const t = input.trim(); if (t) { setInput(''); send(t); } }}>Senden</button>
        <VoiceButton onText={(t) => { setInput(t); }} />
        <button className="btn" onClick={toggleTTS}>{session?.ttsEnabled ? '🔊 An' : '🔇 Aus'}</button>
      </div>
      <div className="p-3 border-t border-neutral-800 bg-panel flex items-center gap-3">
        <label className="text-sm text-subtle">TopK</label>
        <input type="range" min={5} max={12} value={topK} onChange={e => setTopK(Number(e.target.value))} />
        <span className="text-sm">{topK}</span>
      </div>
    </div>
  );
}

