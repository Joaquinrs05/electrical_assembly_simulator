/** Where Vercel serves its script, on the site itself. It only exists on the deployed site. */
const SCRIPT = '/_vercel/insights/script.js';

/**
 * Counts visits with Vercel Web Analytics, with no cookies and nothing of what is built. This is
 * the script tag of Vercel's docs for a site without its package.
 */
export function startWebAnalytics(page: Document): void {
  const script = page.createElement('script');
  script.src = SCRIPT;
  script.defer = true;
  page.head.append(script);
}
