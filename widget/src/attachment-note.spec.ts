import { withAttachmentNote } from './index';

// QA sweep 2026-12-04 #36: text sent with a file showed only the text, as if the file was lost.
describe('withAttachmentNote', () => {
  it('adds a line for the file under the text', () => {
    expect(withAttachmentNote('Here is my invoice', ['invoice.pdf'])).toBe('Here is my invoice\n📎 invoice.pdf');
  });

  it('shows a file sent alone as just its line, not the stored placeholder', () => {
    expect(withAttachmentNote('[invoice.pdf]', ['invoice.pdf'])).toBe('📎 invoice.pdf');
  });

  it('leaves a message without files alone', () => {
    expect(withAttachmentNote('Hello', [])).toBe('Hello');
  });
});
