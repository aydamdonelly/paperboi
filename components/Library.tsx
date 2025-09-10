"use client";
import React from 'react';
import { useRouter } from 'next/navigation';
import { db, Paper, Chunk, Vector } from '@/lib/db';
import { chunkText, extractFigureHits } from '@/lib/rag';
import { nanoid } from 'nanoid';
async function extractPdfText(file: Blob | string): Promise<{ pages: string[] }> {
  const pdfjsLib = await import('pdfjs-dist');
  // @ts-ignore
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/pdf.worker.mjs';
  const loadingTask = typeof file === 'string' ? pdfjsLib.getDocument(file) : pdfjsLib.getDocument({ data: await file.arrayBuffer() });
  const pdf = await (loadingTask as any).promise;
  const pages: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = content.items.map((it: any) => ('str' in it ? it.str : '')).join(' ');
    pages.push(text);
  }
  return { pages };
}

export function Library() {
  const [papers, setPapers] = React.useState<Paper[]>([]);
  const [filter, setFilter] = React.useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const router = useRouter();

  const refresh = React.useCallback(async () => {
    const all = await db.papers.orderBy('createdAt').reverse().toArray();
    setPapers(all);
  }, []);

  React.useEffect(() => { refresh(); }, [refresh]);

  const onUpload = async (file: File) => {
    const id = nanoid();
    const { pages } = await extractPdfText(file);
    const paper: Paper = {
      id,
      title: file.name.replace(/\.pdf$/i, ''),
      authors: [],
      pages: pages.length,
      fileBlob: file,
      createdAt: Date.now(),
      embeddingStatus: 'queued'
    };
    await db.papers.put(paper);

    const chunkRecords: Chunk[] = [];
    let chunkIndex = 0;
    for (let i = 0; i < pages.length; i++) {
      const pageText = pages[i];
      const chunks = chunkText(pageText, 800, 200);
      for (const text of chunks) {
        const idc = `${id}_${i + 1}_${chunkIndex++}`;
        chunkRecords.push({ id: idc, paperId: id, page: i + 1, text, figureHits: extractFigureHits(text) });
      }
    }
    await db.chunks.bulkPut(chunkRecords);
    await db.papers.update(id, { embeddingStatus: 'processing' });

    // batch to server
    const batchSize = 64;
    const vectors: Vector[] = [];
    for (let i = 0; i < chunkRecords.length; i += batchSize) {
      const batch = chunkRecords.slice(i, i + batchSize).map(c => ({ id: c.id, text: c.text }));
      const res = await fetch('/api/embeddings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chunks: batch }) });
      const json = await res.json();
      const vs = (json.vectors as Array<{ id: string; vector: number[] }>);
      for (const v of vs) vectors.push({ id: v.id, vector: v.vector, paperId: id });
      await db.vectors.bulkPut(vectors.slice(-vs.length));
    }
    await db.papers.update(id, { embeddingStatus: 'done' });
    await refresh();
  };

  const importUrl = async () => {
    const url = prompt('PDF URL eingeben');
    if (!url) return;
    const resp = await fetch(url);
    const blob = await resp.blob();
    const file = new File([blob], 'import.pdf', { type: 'application/pdf' });
    await onUpload(file);
  };

  const filtered = papers.filter(p => p.title.toLowerCase().includes(filter.toLowerCase()));

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const startMultiChat = async () => {
    const ids = Array.from(selected);
    if (ids.length < 2 || ids.length > 5) return alert('Bitte 2–5 Papers wählen');
    const name = `Multi-Paper (${ids.length})`;
    const sessionId = nanoid();
    await db.chats.put({ id: sessionId, name, paperIds: ids, ttsEnabled: false, topK: 8, createdAt: Date.now() });
    router.push(`/chat/${sessionId}`);
  };

  return (
    <div className="p-4 space-y-4 max-w-3xl mx-auto">
      <div className="flex items-center gap-2">
        <button className="btn" onClick={() => fileInputRef.current?.click()}>+ PDF</button>
        <button className="btn" onClick={importUrl}>Per URL importieren</button>
        <input ref={fileInputRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); }} />
      </div>
      <input className="input" placeholder="Suchen…" value={filter} onChange={e => setFilter(e.target.value)} />
      <div className="flex items-center justify-between">
        <div className="text-sm text-subtle">Ausgewählt: {selected.size}</div>
        <button className="btn" disabled={selected.size < 2 || selected.size > 5} onClick={startMultiChat}>Multi-Paper-Chat starten</button>
      </div>
      <div className="grid gap-3">
        {filtered.map(p => (
          <div key={p.id} className="card p-4 flex items-center justify-between">
            <div>
              <div className="font-semibold">{p.title}</div>
              <div className="text-sm text-subtle">{p.year ?? '—'} · {p.pages} Seiten · {p.embeddingStatus}</div>
            </div>
            <div className="flex gap-2 items-center">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggleSelect(p.id)} />
                <span>Auswählen</span>
              </label>
              <a href={`/reader/${p.id}`} className="btn">Lesen</a>
              <a href={`/chat/${p.id}`} className="btn">Neuer Chat</a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

