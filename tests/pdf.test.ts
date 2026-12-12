import { describe, it, expect, vi } from 'vitest';
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => { throw new Error('no db in unit tests'); } }));
import { renderCertificate } from '@/lib/pdf/certificate';
import { renderLetter } from '@/lib/pdf/letter';
import { PDFDocument } from 'pdf-lib';

describe('PDF generation', () => {
  it('renders a certificate with QR, logo fallback and signatures', async () => {
    const bytes = await renderCertificate({
      layout: [{ kind: 'logo', x: 0.08, y: 0.08, w: 0.12 }, { kind: 'text', value: 'CERTIFICATE OF {{certificate_category_upper}}', x: 0.5, y: 0.3, size: 28, align: 'center', font: 'serif-bold' },
        { kind: 'text', value: '{{participant_name}}', x: 0.5, y: 0.45, size: 30, align: 'center' }, { kind: 'qr', x: 0.9, y: 0.84, size: 72 }, { kind: 'signatures', y: 0.86 }],
      vars: { participant_name: 'Dr. Ananya Rao — “Test”', certificate_category_upper: 'PARTICIPATION', certificate_serial: 'ARTHA2027-CERT-000001' },
      verifyUrl: 'https://example.edu/c/artha-2027/verify?q=abc', logo: '/brand/dsu-logo.svg',
      signatories: [{ name: 'Convener', designation: 'ARTHA 2027', signature_path: null }, { name: 'Vice Chancellor', designation: 'DSU', signature_path: null }],
    });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getWidth()).toBeGreaterThan(doc.getPage(0).getHeight()); // landscape
  });
  it('renders a letter on letterhead', async () => {
    const bytes = await renderLetter({ institution: 'Dayananda Sagar University', tagline: 'AI First University', conferenceTitle: 'ARTHA 2027', heading: 'LETTER OF ACCEPTANCE',
      date: '12 December 2026', paragraphs: ['Dear Author,', 'Your paper has been accepted.'], table: [['Paper ID', 'ARTHA2027-001']], verifyUrl: 'ARTHA2027-REG-0001' });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
