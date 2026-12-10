import {
  BUNDLED_LOCALES,
  bundledTranslations,
  isRtlLocale,
  mergeTranslations,
  pluralCategory,
  pluralText,
} from './locale';

const PLURAL_SUFFIX = /\.(zero|one|two|few|many|other)$/;

describe('bundled widget translations', () => {
  const en = bundledTranslations('en');
  const placeholders = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();
  const plainKeys = Object.keys(en).filter((k) => !PLURAL_SUFFIX.test(k));
  const pluralBases = [...new Set(Object.keys(en).filter((k) => PLURAL_SUFFIX.test(k)).map((k) => k.replace(PLURAL_SUFFIX, '')))];

  it.each(BUNDLED_LOCALES.filter((l) => l !== 'en'))('%s translates every English key', (locale) => {
    const bundle = bundledTranslations(locale);
    for (const key of plainKeys) {
      expect(bundle[key]).toBeTruthy();
      expect(placeholders(bundle[key])).toEqual(placeholders(en[key]));
    }
    expect(bundle['widget.greeting']).not.toBe(en['widget.greeting']);
  });

  it.each(BUNDLED_LOCALES)('%s has every plural form its language uses, with the placeholders English has', (locale) => {
    const bundle = bundledTranslations(locale);
    expect(pluralBases.length).toBeGreaterThan(0);
    for (const base of pluralBases) {
      expect(bundle[`${base}.other`]).toBeTruthy();
      const used = new Set<string>();
      for (let n = 0; n <= 1000; n++) used.add(pluralCategory(locale, n));
      for (const category of used) {
        expect(bundle[`${base}.${category}`]).toBeTruthy();
      }
      for (const key of Object.keys(bundle).filter((k) => k.startsWith(`${base}.`))) {
        // Arabic "one" and "two" carry the number in the word itself ("دقيقة واحدة", "دقيقتين").
        if (locale === 'ar' && /\.(one|two)$/.test(key)) continue;
        expect(placeholders(bundle[key])).toEqual(placeholders(en[`${base}.other`]));
      }
    }
  });

  it('covers German, French and Dutch as well as English, Arabic and Spanish', () => {
    expect(BUNDLED_LOCALES).toEqual(expect.arrayContaining(['en', 'ar', 'es', 'de', 'fr', 'nl']));
  });

  it('falls back to English for a language without a bundle, by its two-letter code', () => {
    expect(bundledTranslations('pt-BR')['widget.greeting']).toBe(en['widget.greeting']);
    expect(bundledTranslations('de-AT')['widget.label.ai']).toBe('KI-Assistent');
    expect(bundledTranslations('nl_BE')['widget.label.ai']).toBe('AI-assistent');
    expect(isRtlLocale('ar-EG')).toBe(true);
    expect(isRtlLocale('nl')).toBe(false);
  });

  it('does not mistake a three-letter language for a bundled two-letter one', () => {
    expect(bundledTranslations('fil')['widget.greeting']).toBe(en['widget.greeting']);
    expect(isRtlLocale('fil')).toBe(false);
  });
});

describe('plural selection', () => {
  it.each([
    [0, 'zero'], [1, 'one'], [2, 'two'], [3, 'few'], [10, 'few'], [11, 'many'], [99, 'many'], [100, 'other'], [102, 'other'], [103, 'few'], [111, 'many'],
  ])('Arabic %i is %s', (n, category) => {
    expect(pluralCategory('ar', n)).toBe(category);
    expect(pluralCategory('ar-EG', n)).toBe(category);
  });

  it.each(['en', 'de', 'es', 'nl'])('%s distinguishes one from other', (locale) => {
    expect(pluralCategory(locale, 1)).toBe('one');
    expect(pluralCategory(locale, 2)).toBe('other');
    expect(pluralCategory(locale, 0)).toBe('other');
  });

  it('French treats 0 and 1 as singular', () => {
    expect(pluralCategory('fr', 0)).toBe('one');
    expect(pluralCategory('fr', 1)).toBe('one');
    expect(pluralCategory('fr', 2)).toBe('other');
  });

  it('falls back to other for a locale the runtime cannot parse', () => {
    expect(pluralCategory('<script>', 3)).toBe('other');
  });

  it.each([
    [1, 'دقيقة واحدة'], [2, 'دقيقتين'], [3, '{minutes} دقائق'], [11, '{minutes} دقيقة'], [100, '{minutes} دقيقة'],
  ])('Arabic inactivity warning for %i minutes uses the right wording', (n, unit) => {
    const text = pluralText(bundledTranslations('ar'), 'widget.inactivity.warning', 'ar', n);
    expect(text).toContain(unit);
  });

  it('falls back from a missing category to other, then to the plain key', () => {
    expect(pluralText({ 'k.other': 'O' }, 'k', 'ar', 2)).toBe('O');
    expect(pluralText({ k: 'plain' }, 'k', 'en', 1)).toBe('plain');
    expect(pluralText({}, 'k', 'en', 1)).toBeUndefined();
  });
});

describe('mergeTranslations', () => {
  it('lets a server row for a plain key replace the bundled plural variants', () => {
    const bundled = bundledTranslations('ar');
    const merged = mergeTranslations(bundled, { 'widget.inactivity.warning': 'نص من الخادم {minutes}' });
    expect(pluralText(merged, 'widget.inactivity.warning', 'ar', 2)).toBe('نص من الخادم {minutes}');
  });

  it('keeps bundled variants when the server sends its own variants or other keys', () => {
    const bundled = bundledTranslations('en');
    const merged = mergeTranslations(bundled, { 'widget.greeting': 'Hello', 'widget.inactivity.warning.one': 'ONE' });
    expect(merged['widget.greeting']).toBe('Hello');
    expect(merged['widget.inactivity.warning.one']).toBe('ONE');
    expect(merged['widget.inactivity.warning.other']).toBe(bundled['widget.inactivity.warning.other']);
  });
});
