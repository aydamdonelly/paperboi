"use client";
import React from 'react';

export function SourceBadge({ citation, onJump }: { citation: string; onJump?: () => void }) {
  return (
    <button onClick={onJump} className="text-xs px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 border border-neutral-700">
      {citation}
    </button>
  );
}

