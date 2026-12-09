import { renderLinkedText, renderMarkdown } from './markdown';

function render(text: string): HTMLElement {
  const t = document.createElement('div');
  renderMarkdown(document, t, text);
  return t;
}

describe('renderMarkdown', () => {
  it('renders bold in English', () => {
    const t = render('Takes **2 days** to ship');
    expect(t.querySelector('strong')?.textContent).toBe('2 days');
    expect(t.textContent).toBe('Takes 2 days to ship');
  });

  it('renders bold in Arabic with no literal markers', () => {
    const t = render('يستغرق **يومين إلى ثلاثة أيام عمل** للتوصيل');
    expect(t.querySelector('strong')?.textContent).toBe('يومين إلى ثلاثة أيام عمل');
    expect(t.textContent).not.toContain('*');
  });

  it('renders mixed Arabic/English bold, italic and code', () => {
    const t = render('الطلب **Order 42** حالته _shipped_ و `ID-7`');
    expect(t.querySelector('strong')?.textContent).toBe('Order 42');
    expect(t.querySelector('em')?.textContent).toBe('shipped');
    expect(t.querySelector('code')?.textContent).toBe('ID-7');
  });

  it('handles nested and unclosed markers without leaving ** behind', () => {
    const nested = render('**bold *and italic* text**');
    expect(nested.querySelector('strong em')?.textContent).toBe('and italic');
    expect(render('unclosed **bold here').textContent).toBe('unclosed bold here');
    expect(render('trailing ** marker').textContent).not.toContain('**');
  });

  it('keeps snake_case and spaced asterisks as text', () => {
    expect(render('use my_var_name and 5 * 3').textContent).toBe('use my_var_name and 5 * 3');
    expect(render('use my_var_name').querySelector('em')).toBeNull();
  });

  it('renders bullet and numbered lists and line breaks', () => {
    const t = render('Options:\n- one\n* two\n1. first\n2. second\nDone');
    expect(Array.from(t.querySelectorAll('ul li')).map(x => x.textContent)).toEqual(['one', 'two']);
    expect(Array.from(t.querySelectorAll('ol li')).map(x => x.textContent)).toEqual(['first', 'second']);
    expect(t.lastElementChild?.textContent).toBe('Done');
  });

  it('renders script and img payloads as inert text', () => {
    const t = render('<script>alert(1)</script> <img src=x onerror=alert(1)> **<b>x</b>**');
    expect(t.querySelector('script')).toBeNull();
    expect(t.querySelector('img')).toBeNull();
    expect(t.querySelector('b')).toBeNull();
    expect(t.textContent).toContain('<script>alert(1)</script>');
    expect(t.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('leaves plain text unchanged', () => {
    expect(render('Hello, how can I help?').textContent).toBe('Hello, how can I help?');
    expect(render('مرحباً بك').textContent).toBe('مرحباً بك');
  });
});

describe('links in bot and agent messages', () => {
  function rendered(text: string): HTMLElement {
    const t = document.createElement('div');
    renderMarkdown(document, t, text);
    return t;
  }

  it('links http and https URLs with a safe rel and target', () => {
    const t = rendered('See https://erghi.ai/pricing, or http://shop.test/a?b=1.');
    const links = t.querySelectorAll('a');
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe('https://erghi.ai/pricing');
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect(links[1].getAttribute('href')).toBe('http://shop.test/a?b=1');
    expect(t.textContent).toBe('See https://erghi.ai/pricing, or http://shop.test/a?b=1.');
  });

  it('never links javascript:, data:, markdown syntax or markup', () => {
    const t = rendered('javascript:alert(1) data:text/html,x [x](javascript:alert(1)) <a href=javascript:x>y</a> ftp://x.test');
    expect(t.querySelector('a')).toBeNull();
    expect(t.textContent).toContain('javascript:alert(1)');
  });

  it('escapes markup around a link', () => {
    const t = rendered('<img src=x onerror=1> https://x.test/a');
    expect(t.querySelector('img')).toBeNull();
    expect(t.querySelectorAll('a')).toHaveLength(1);
  });

  it('does not link a URL glued to a word', () => {
    expect(rendered('xhttps://x.test').querySelector('a')).toBeNull();
  });
});

describe('renderLinkedText', () => {
  function linked(text: string): HTMLElement {
    const t = document.createElement('div');
    renderLinkedText(document, t, text);
    return t;
  }

  it('makes an https survey link clickable and keeps the surrounding text', () => {
    const t = linked('Rate your conversation here: https://app.erghi.ai/csat/q-1-abc.');
    const a = t.querySelector('a');
    expect(a?.getAttribute('href')).toBe('https://app.erghi.ai/csat/q-1-abc');
    expect(a?.target).toBe('_blank');
    expect(a?.rel).toBe('noopener noreferrer');
    expect(t.textContent).toBe('Rate your conversation here: https://app.erghi.ai/csat/q-1-abc.');
  });

  it('leaves http, javascript and markup as text', () => {
    const t = linked('http://x.test javascript:alert(1) <img src=x onerror=alert(1)>');
    expect(t.querySelector('a')).toBeNull();
    expect(t.querySelector('img')).toBeNull();
    expect(t.textContent).toBe('http://x.test javascript:alert(1) <img src=x onerror=alert(1)>');
  });

  it('handles Arabic text and punctuation around a link', () => {
    const t = linked('قيّم المحادثة: https://app.erghi.ai/csat/t1؟ شكراً');
    expect(t.querySelector('a')?.textContent).toBe('https://app.erghi.ai/csat/t1');
    expect(t.textContent).toBe('قيّم المحادثة: https://app.erghi.ai/csat/t1؟ شكراً');
  });

  it('does not link a URL with userinfo', () => {
    const t = linked('go to https://app.erghi.ai@evil.test/csat/x now');
    expect(t.querySelector('a')).toBeNull();
    expect(t.textContent).toBe('go to https://app.erghi.ai@evil.test/csat/x now');
  });

  it('does not link a URL whose visible host differs from the real host', () => {
    expect(linked('https://аpp.erghi.ai/csat/x').querySelector('a')).toBeNull();
  });
});

describe('renderMarkdown phishing guard', () => {
  it('does not link userinfo or lookalike-host URLs in bot text', () => {
    const t = document.createElement('div');
    renderMarkdown(document, t, 'see https://app.erghi.ai@evil.test/x and https://аpp.erghi.ai/x');
    expect(t.querySelector('a')).toBeNull();
    expect(t.textContent).toContain('https://app.erghi.ai@evil.test/x');
  });
});
