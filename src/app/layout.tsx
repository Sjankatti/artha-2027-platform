import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'ARTHA Conference Platform — Dayananda Sagar University', template: '%s · DSU Conferences' },
  description: 'Conference management, paper submission, peer review, proceedings and certificates — Dayananda Sagar University, AI First University.',
  icons: { icon: '/favicon.svg' },
};

const themeScript = `try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
