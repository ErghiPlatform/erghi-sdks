import { withKnownType } from './index';

describe('withKnownType', () => {
  const typeOf = (name: string, type: string) => withKnownType(new File(['x'], name, { type })).type;

  it('fills in a missing or non-standard type from the extension', () => {
    expect(typeOf('voice.amr', '')).toBe('audio/amr');
    expect(typeOf('voice.ogg', 'video/ogg')).toBe('audio/ogg');
    expect(typeOf('list.csv', 'application/vnd.ms-excel')).toBe('text/csv');
  });

  it('leaves an accepted type alone, even when it differs from the extension', () => {
    expect(typeOf('voice.webm', 'audio/webm')).toBe('audio/webm');
    expect(typeOf('photo.png', 'image/jpeg')).toBe('image/jpeg');
  });

  it('leaves a file it does not know alone', () => {
    expect(typeOf('setup.exe', 'application/x-msdownload')).toBe('application/x-msdownload');
    expect(typeOf('README', '')).toBe('');
  });
});
