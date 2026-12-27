import { startWebAnalytics } from './web-analytics';

describe('startWebAnalytics', () => {
  it('asks for the script Vercel serves with the site, without holding the page back', () => {
    const page = document.implementation.createHTMLDocument();
    startWebAnalytics(page);
    const scripts = page.head.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.getAttribute('src')).toBe('/_vercel/insights/script.js');
    expect(scripts[0]?.defer).toBe(true);
  });
});
