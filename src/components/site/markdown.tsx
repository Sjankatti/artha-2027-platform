import ReactMarkdown from 'react-markdown';
/** Renders admin-authored Markdown. Raw HTML is NOT rendered (XSS-safe by default). */
export function Markdown({ children }: { children: string }) {
  return <div className="prose-academic"><ReactMarkdown>{children}</ReactMarkdown></div>;
}
