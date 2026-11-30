import type { ReactNode } from 'react';

export const metadata = { title: 'Bunny Optimizer for Next.js' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          margin: '0 auto',
          maxWidth: 1200,
          padding: '0 2rem 4rem',
          background: '#e1f2ff',
          color: '#183d6d',
        }}
      >
        <header style={{ textAlign: 'center', padding: '4rem 0 3rem' }}>
          <h1 style={{ margin: 0, fontSize: '2.25rem' }}>Bunny Optimizer for Next.js</h1>
        </header>
        <main style={{ display: 'grid', gap: '2rem', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
          {children}
        </main>
      </body>
    </html>
  );
}
