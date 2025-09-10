import Dexie, { Table } from 'dexie';

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  year?: number;
  pages: number;
  fileBlob?: Blob; // for uploads
  fileUrl?: string; // for URL imports
  createdAt: number;
  embeddingStatus: 'none' | 'queued' | 'processing' | 'done' | 'error';
}

export interface Chunk {
  id: string;
  paperId: string;
  page: number;
  text: string;
  figureHits: Array<{ label: string; number: number | null; start: number; end: number }>; // regex hits
}

export interface Vector {
  id: string; // same as chunk id
  paperId: string;
  vector: number[];
}

export interface ChatSession {
  id: string;
  name: string;
  paperIds: string[]; // 1..5
  ttsEnabled: boolean;
  topK: number; // 5..12, default 8
  createdAt: number;
}

export interface Message {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: Array<{ paperId: string; page: number; citation: string }>;
  createdAt: number;
}

class PaperDB extends Dexie {
  papers!: Table<Paper, string>;
  chunks!: Table<Chunk, string>;
  vectors!: Table<Vector, string>;
  chats!: Table<ChatSession, string>;
  messages!: Table<Message, string>;

  constructor() {
    super('paperrunner');
    this.version(1).stores({
      papers: 'id, title, year, createdAt, embeddingStatus',
      chunks: 'id, paperId, page',
      vectors: 'id, paperId',
      chats: 'id, createdAt',
      messages: 'id, sessionId, createdAt'
    });
  }
}

export const db = new PaperDB();

