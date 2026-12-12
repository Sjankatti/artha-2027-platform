import { describe, it, expect } from 'vitest';
import { renderTemplate, chunkText, safeFileName, humanize } from '@/lib/utils';
import { toCsv, parseCsv } from '@/lib/export';

describe('renderTemplate', () => {
  it('fills placeholders', () => expect(renderTemplate('Hi {{participant_name}}, {{paper_id}}', { participant_name: 'Asha', paper_id: 'ARTHA2027-001' })).toBe('Hi Asha, ARTHA2027-001'));
  it('escapes HTML in email mode', () => expect(renderTemplate('<p>{{x}}</p>', { x: '<script>alert(1)</script>' }, true)).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'));
  it('blanks unknown placeholders', () => expect(renderTemplate('{{missing}}!', {})).toBe('!'));
});

describe('CSV', () => {
  it('guards against formula injection', () => expect(toCsv([{ a: '=HYPERLINK("x")' }])).toContain(`"'=HYPERLINK(""x"")"`));
  it('round-trips quoted values', () => {
    const rows = parseCsv('email,full_name\n"a@x.edu","Rao, K."\nb@y.org,Smith');
    expect(rows).toEqual([{ email: 'a@x.edu', full_name: 'Rao, K.' }, { email: 'b@y.org', full_name: 'Smith' }]);
  });
});

describe('helpers', () => {
  it('chunks long text with overlap', () => { const c = chunkText('word '.repeat(600), 900, 150); expect(c.length).toBeGreaterThan(2); expect(c.every((x) => x.length <= 900)).toBe(true); });
  it('sanitizes file names', () => expect(safeFileName('../../etc/pass wd?.pdf')).not.toMatch(/[/?\s]/));
  it('humanizes statuses', () => expect(humanize('camera_ready_pending')).toBe('Camera Ready Pending'));
});
