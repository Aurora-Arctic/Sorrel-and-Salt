import { describe, expect, it } from 'vitest';
import { isWikipedia } from '@/modules/ingredients/schema/sourcing-weights';

const page = (url: string) => ({ kind: 'web_page' as const, url, host: null });

describe('isWikipedia', () => {
  it("counts a web page whose URL's host is wikipedia.org or one of its subdomains", () => {
    expect(isWikipedia(page('https://en.wikipedia.org/wiki/Testwort'))).toBe(true);
    expect(isWikipedia(page('https://wikipedia.org/wiki/Testwort'))).toBe(true);
    expect(isWikipedia(page('https://EN.Wikipedia.org/wiki/Testwort'))).toBe(true);
  });

  it("does not count a web page whose URL names wikipedia.org anywhere but its host's end", () => {
    expect(isWikipedia(page('https://testwort.example/wikipedia.org/Testwort'))).toBe(false);
    expect(isWikipedia(page('https://testwort.example/?from=wikipedia.org'))).toBe(false);
    expect(isWikipedia(page('https://wikipedia.org.testwort.example/wiki/Testwort'))).toBe(false);
    expect(isWikipedia(page('https://notwikipedia.org/wiki/Testwort'))).toBe(false);
  });
});
