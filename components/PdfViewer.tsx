"use client";
import React from 'react';
import * as pdfjsLib from 'pdfjs-dist';
// Configure worker from CDN to avoid bundling issues
// @ts-ignore
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.149/build/pdf.worker.mjs';

interface Props {
  file: Blob | string;
  pageNumber?: number;
}

export function PdfViewer({ file, pageNumber = 1 }: Props) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [numPages, setNumPages] = React.useState<number>(1);
  const [page, setPage] = React.useState<number>(pageNumber);
  const [scale, setScale] = React.useState<number>(1.25);

  const renderPage = React.useCallback(async (pdf: any, pageNum: number) => {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
  }, [scale]);

  React.useEffect(() => {
    let isMounted = true;
    (async () => {
      const data = typeof file === 'string' ? file : await file.arrayBuffer();
      const loadingTask = typeof data === 'string' ? pdfjsLib.getDocument(data) : pdfjsLib.getDocument({ data });
      const pdf = await loadingTask.promise;
      if (!isMounted) return;
      setNumPages(pdf.numPages);
      const target = Math.min(pageNumber, pdf.numPages);
      setPage(target);
      await renderPage(pdf, target);
    })();
    return () => { isMounted = false; };
  }, [file, pageNumber, renderPage]);

  React.useEffect(() => {
    (async () => {
      const data = typeof file === 'string' ? file : await file.arrayBuffer();
      const loadingTask = typeof data === 'string' ? pdfjsLib.getDocument(data) : pdfjsLib.getDocument({ data });
      const pdf = await loadingTask.promise;
      const clamped = Math.max(1, Math.min(numPages, page));
      await renderPage(pdf, clamped);
    })();
  }, [page]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button className="btn" onClick={() => setPage(p => Math.max(1, p - 1))}>←</button>
        <div className="text-sm">Seite {page} / {numPages}</div>
        <button className="btn" onClick={() => setPage(p => Math.min(numPages, p + 1))}>→</button>
        <div className="flex items-center gap-2 ml-auto">
          <button className="btn" onClick={() => setScale(s => Math.max(0.75, s - 0.25))}>−</button>
          <div className="text-sm">{Math.round(scale * 100)}%</div>
          <button className="btn" onClick={() => setScale(s => Math.min(3, s + 0.25))}>+</button>
        </div>
      </div>
      <canvas ref={canvasRef} className="w-full max-w-full" />
    </div>
  );
}

