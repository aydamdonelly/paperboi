"use client";
import React from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { db } from '@/lib/db';
import { PdfViewer } from '@/components/PdfViewer';

export default function ReaderPage() {
  const params = useParams<{ paperId: string }>();
  const paperId = params.paperId;
  const search = useSearchParams();
  const initialPage = Number(search.get('page') ?? '1') || 1;
  const [file, setFile] = React.useState<Blob | string | null>(null);

  React.useEffect(() => {
    (async () => {
      const p = await db.papers.get(paperId);
      if (!p) return;
      if (p.fileBlob) setFile(p.fileBlob);
      else if (p.fileUrl) setFile(p.fileUrl);
    })();
  }, [paperId]);

  if (!file) return <div className="p-4">Paper nicht gefunden.</div>;

  return (
    <div className="p-2">
      <PdfViewer file={file} pageNumber={initialPage} />
    </div>
  );
}

