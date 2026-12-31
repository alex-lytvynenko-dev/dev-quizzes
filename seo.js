// What search engines read besides the text: structured data and sitemaps.
import { execFileSync } from 'node:child_process';
import { base, languages, tagOf } from './languages.js';

export const organization = {
  '@type': 'Organization',
  '@id': 'https://keeplearning.dev/#organization',
  name: 'keeplearning.dev',
  url: 'https://keeplearning.dev/',
  sameAs: ['https://github.com/alex-lytvynenko-dev/dev-quizzes', 'https://www.linkedin.com/in/alex-lytvynenko-422492151/'],
};
const provider = { '@id': organization['@id'] };

export const website = ({ url, name, lang }) => ({ '@type': 'WebSite', name, url, inLanguage: lang, publisher: provider });

export const learningResource = ({ url, name, description, lang, level }) => ({
  '@type': 'LearningResource', name, url, description, inLanguage: lang, educationalLevel: level,
  learningResourceType: 'recap and quiz', isAccessibleForFree: true, provider,
});

// From the main page of a site down to the page itself, as [name, address] pairs.
export const breadcrumbs = (trail) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});

// A "<" in a text must not be able to close the script tag.
export const jsonLd = (graph) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script>`;

// The day of the last commit that touched the files, or today if git cannot tell.
export function lastChange(files) {
  try {
    const day = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (day) return day;
  } catch {}
  return new Date().toISOString().slice(0, 10);
}

// `pages` holds [path, lastmod(language)] pairs. Every page lists itself in all languages.
// `english` holds [path, lastmod] pairs of pages that exist in English only.
export function sitemap(url, pages, english = []) {
  const address = (code, path) => `${url}${base(code)}${path}`;
  const links = (path) => [...languages.map((l) => [tagOf(l.code), l.code]), ['x-default', 'en']]
    .map(([name, code]) => `<xhtml:link rel="alternate" hreflang="${name}" href="${address(code, path)}"/>`).join('');
  const entries = languages.flatMap((l) => pages.map(([path, lastmod]) =>
    `  <url><loc>${address(l.code, path)}</loc><lastmod>${lastmod(l.code)}</lastmod>${links(path)}</url>`)).concat(english.map(([path, lastmod]) => `  <url><loc>${url}${path}</loc><lastmod>${lastmod}</lastmod></url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`;
}
