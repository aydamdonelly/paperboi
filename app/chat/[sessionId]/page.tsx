"use client";
import React from 'react';
import { useParams } from 'next/navigation';
import { Chat } from '@/components/Chat';

export default function ChatPage() {
  const params = useParams<{ sessionId: string }>();
  return <Chat sessionId={params.sessionId} />;
}

