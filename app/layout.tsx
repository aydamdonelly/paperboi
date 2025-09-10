import '../styles/globals.css';
import type { Metadata } from 'next';
import { ReactQueryProvider } from '@/lib/providers';

export const metadata: Metadata = {
  title: 'PaperRunner',
  description: 'Chat per Voice + Text mit wissenschaftlichen PDFs',
  manifest: '/manifest.json',
  icons: [
    { rel: 'icon', url: '/icon-512.png' },
    { rel: 'apple-touch-icon', url: '/icon-512.png' }
  ]
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="dark">
      <body>
        <ReactQueryProvider>
          {children}
        </ReactQueryProvider>
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}` }} />
      </body>
    </html>
  );
}

