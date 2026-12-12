'use client';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle() {
  return (
    <button aria-label="Toggle dark mode" className="rounded-md p-2 hover:bg-muted"
      onClick={() => { const d = document.documentElement.classList.toggle('dark'); try { localStorage.setItem('theme', d ? 'dark' : 'light'); } catch {} }}>
      <Sun className="hidden h-4 w-4 dark:block" /><Moon className="h-4 w-4 dark:hidden" />
    </button>
  );
}
