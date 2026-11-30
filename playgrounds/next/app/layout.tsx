import type { ReactNode } from 'react';

export const metadata = { title: 'Bunny Optimizer for Next.js' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: '0 auto', maxWidth: 1200, padding: '2rem' }}>
        <h1>Bunny Optimizer for Next.js</h1>
        <main style={{ display: 'grid', gap: '2rem', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
          {children}
        </main>
      </body>
    </html>
  );
}
