import { db, Chunk, Vector, Paper } from './db';

export function approximateTokenCount(text: string): number {
  // ~4 chars per token heuristic
  return Math.ceil(text.length / 4);
}

export function chunkText(text: string, targetTokens = 800, overlapTokens = 200): string[] {
  const words = text.split(/\s+/);
  const chunks: string[] = [];
  let start = 0;
  while (start < words.length) {
    let end = start;
    let tokens = 0;
    while (end < words.length && tokens < targetTokens) {
      tokens += approximateTokenCount(words[end]) + 1;
      end++;
    }
    chunks.push(words.slice(start, end).join(' '));
    // move start back by overlap
    let overlapWords = Math.floor((overlapTokens / targetTokens) * (end - start));
    overlapWords = Math.min(overlapWords, end);
    start = Math.max(0, end - overlapWords);
    if (end === words.length) break;
  }
  return chunks;
}

export function extractFigureHits(text: string): Array<{ label: string; number: number | null; start: number; end: number }> {
  const hits: Array<{ label: string; number: number | null; start: number; end: number }> = [];
  const regex = /(Figure|Fig\.|Abbildung)\s*(\d+)?/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    hits.push({ label: match[1], number: match[2] ? Number(match[2]) : null, start: match.index, end: match.index + match[0].length });
  }
  return hits;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length && i < b.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-8);
}

export function mmr(diversity: number, candidates: number[][], picked: number[], topK: number): number[] {
  const selected: number[] = [];
  const remaining = candidates.map((_, i) => i);
  if (picked.length > 0) selected.push(...picked);
  while (selected.length < topK && remaining.length > 0) {
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (const idx of remaining) {
      const relevance = candidates[idx][0];
      let maxSimToSelected = 0;
      for (const s of selected) {
        maxSimToSelected = Math.max(maxSimToSelected, candidates[idx][s + 1] ?? 0);
      }
      const score = (1 - diversity) * relevance - diversity * maxSimToSelected;
      if (score > bestScore) { bestScore = score; bestIdx = idx; }
    }
    selected.push(bestIdx);
    remaining.splice(remaining.indexOf(bestIdx), 1);
  }
  return selected;
}

export async function getTopKChunksForQuery(queryVector: number[], paperIds: string[], topK = 8): Promise<Array<{ chunk: Chunk; vector: Vector; score: number }>> {
  const vectors = await db.vectors.where('paperId').anyOf(paperIds).toArray();
  const byId = new Map(vectors.map(v => [v.id, v] as const));
  const chunks = await db.chunks.bulkGet(vectors.map(v => v.id));
  const scored: Array<{ chunk: Chunk; vector: Vector; score: number }> = [];
  for (let i = 0; i < vectors.length; i++) {
    const v = vectors[i];
    const c = chunks[i]!;
    const score = cosineSimilarity(queryVector, v.vector);
    scored.push({ chunk: c, vector: v, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topK + 10); // allow room for MMR diversity
  // naive diversity: ensure at least 2 from different pages if possible
  const pages = new Set<number>();
  const result: typeof scored = [];
  for (const s of top) {
    if (result.length >= topK) break;
    if (pages.has(s.chunk.page) && result.length < topK - 2) continue;
    pages.add(s.chunk.page);
    result.push(s);
  }
  return result.slice(0, topK);
}

export function shortTitle(title: string): string {
  const max = 24;
  return title.length > max ? title.slice(0, max - 1) + '…' : title;
}

export function buildCitation(paper: Paper, page: number): string {
  return `[${shortTitle(paper.title)}], p. ${page}`;
}

