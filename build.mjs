// Builds the pages in site/ from src/. Run: npm install && npm run build
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const write = (f, s) => fs.writeFileSync(new URL('site/' + f, import.meta.url), s);
const C = JSON.parse(read('src/config.json'));
const faq = JSON.parse(read('src/faq.json'));
const js = read('src/calculator.js');
const CITY = 'https://www.toronto.ca/services-payments/water-environment/managing-rain-melted-snow/basement-flooding/basement-flooding-protection-subsidy-program/';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (s, map) => Object.entries(map).reduce((a, [k, v]) => a.replaceAll(`{{${k}}}`, () => v), s);

fs.rmSync(new URL('site/', import.meta.url), { recursive: true, force: true });
fs.mkdirSync(new URL('site/', import.meta.url), { recursive: true });

const INPUT = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500';
const yn = ok => `<td class="py-3 px-1 sm:px-2 text-center ${ok ? 'text-emerald-700 font-bold' : 'text-slate-500'}">${ok ? 'Yes' : 'No'}</td>`;
const LICENCES = [
  ['Plumbing Contractor (T94)', 1, 1, 1, 1], ['Plumbing &amp; Heating (T92)', 1, 1, 1, 1],
  ['Drain Contractor (T87)', 1, 1, 1, 1], ['Building Renovator (T85)', 0, 0, 1, 1]
].map(([n, ...v]) => `<tr><td class="py-3 pr-3 font-semibold">${n}</td>${v.map(yn).join('')}</tr>`).join('');
const FAQ = faq.map(([q, a]) => `<details class="group bg-white rounded-xl border border-slate-200 overflow-hidden"><summary class="px-5 py-4 flex items-center justify-between gap-4 cursor-pointer font-bold text-sm sm:text-base text-navy-900 hover:bg-slate-50 transition-colors"><span>${esc(q)}</span><span class="text-slate-400 text-lg leading-none transition-transform group-open:rotate-45" aria-hidden="true">+</span></summary><p class="px-5 pb-4 pt-3 text-sm text-slate-600 leading-relaxed border-t border-slate-100">${esc(a)}</p></details>`).join('\n');

const nav = (home, cls) => [['calculator', 'Calculator'], ['amounts', 'Amounts'], ['eligibility', 'Eligibility'], ['contractors', 'Licences'], ['faq', 'FAQ']]
  .map(([id, t]) => `<a href="${home}#${id}" class="${cls}">${t}</a>`).join('');

function page({ path, title, description, body, script = '', chart = false, schema }) {
  const home = path === '/' ? '' : '/';
  const url = C.url + path;
  // Visits are not counted for automated browsers, or for a browser that opened any page once with #dont-count (#count undoes it)
  const ga = C.ga ? `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
  (function(){var off=navigator.webdriver;try{if(location.hash==='#dont-count')localStorage.setItem('dont-count','1');if(location.hash==='#count')localStorage.removeItem('dont-count');off=off||localStorage.getItem('dont-count')==='1';}catch(e){off=off||location.hash==='#dont-count';}
  if(off)return;var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=${C.ga}';document.head.appendChild(s);gtag('js',new Date());gtag('config','${C.ga}');})();</script>` : '';
  return `<!DOCTYPE html>
<html lang="en-CA" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${C.name}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />
  <meta name="twitter:card" content="summary" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  ${chart ? '<script defer src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js" integrity="sha384-dug+JxfBvklEQdJ4AYuBBAIScUz0bVN73xpy273gcAwHjb3qI0fXmuYNaNfdyYJG" crossorigin="anonymous"></script>' : ''}
  ${ga}
  ${schema ? `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` : ''}
  <style>/*CSS*/</style>
</head>
<body class="bg-slate-50 text-slate-900 antialiased selection:bg-emerald-100 selection:text-emerald-900">
  <div class="bg-emerald-50 text-emerald-900 text-xs py-2 px-4 text-center border-b border-emerald-200">Independent site for Toronto homeowners. Not affiliated with the City of Toronto. City program rules checked ${C.checked}.</div>
  <header class="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
      <a href="${home || '#top'}" class="flex items-center gap-2.5 font-extrabold text-navy-900 tracking-tight text-base sm:text-lg shrink-0"><span class="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-sm" aria-hidden="true">HR</span><span>${C.name}</span></a>
      <nav class="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">${nav(home, 'hover:text-navy-900 transition-colors')}</nav>
      <div class="flex items-center gap-2">
        <a href="${home}#quote" class="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold transition-colors shadow-sm">Ask for Help</a>
        <button id="mobile-menu-btn" type="button" aria-label="Toggle navigation menu" aria-expanded="false" class="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"><svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg></button>
      </div>
    </div>
    <div id="mobile-menu" class="hidden md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 text-sm font-medium text-slate-700">${nav(home, 'block py-1.5 hover:text-emerald-700')}<a href="${home}#quote" class="block py-1.5 hover:text-emerald-700">Ask for help finding a contractor</a></div>
  </header>
${body}
  <footer class="mt-16 bg-white border-t border-slate-200 text-slate-600 text-xs py-10 px-4">
    <div class="max-w-6xl mx-auto">
      <div class="font-bold text-navy-900 text-sm">${C.name}</div>
      <p class="mt-1 max-w-xl">Independent site. Not affiliated with the City of Toronto, and not a contractor. Figures come from the City’s Basement Flooding Protection Subsidy Program page, checked ${C.checked}. Always confirm the current rules and your property’s subsidy history with the City.</p>
      <p class="mt-3 flex flex-wrap gap-4"><a class="underline" href="/">Subsidy calculator</a><a class="underline" href="/backwater-valve-subsidy-steps">Backwater valve steps</a><a class="underline" href="/basement-flooding-subsidy-invoice">Invoice checklist</a><a class="underline" href="/privacy">Privacy note</a></p>
    </div>
  </footer>
  <script>
{ const b = document.getElementById('mobile-menu-btn'), m = document.getElementById('mobile-menu');
  const set = open => { m.classList.toggle('hidden', !open); b.setAttribute('aria-expanded', open); };
  b.addEventListener('click', () => set(m.classList.contains('hidden')));
  m.addEventListener('click', e => { if (e.target.closest('a')) set(false); }); }
${script}
  </script>
</body>
</html>
`;
}

const org = { '@type': 'Organization', '@id': C.url + '/#org', name: C.name, url: C.url + '/' };
const out = {};
out['index.html'] = page({
  path: '/', chart: true, script: js,
  title: 'Toronto Basement Flooding Subsidy Calculator 2026 (up to $6,650)',
  description: 'Estimate your 2026 City of Toronto basement flooding subsidy, up to $6,650, for backwater valves, sump pumps, battery backups and plumbing assessments. Independent and free.',
  body: fill(read('src/index.html'), { INPUT, LICENCES, FAQ, CITY_PAGE: CITY }),
  schema: { '@context': 'https://schema.org', '@graph': [org,
    { '@type': 'WebApplication', name: 'Toronto Basement Flooding Subsidy Calculator (2026)', applicationCategory: 'FinanceApplication', operatingSystem: 'Web', url: C.url + '/', publisher: { '@id': org['@id'] },
      description: 'Independent calculator for the City of Toronto Basement Flooding Protection Subsidy Program, expanded in May 2026 (up to $6,650 per qualifying property). Not affiliated with the City of Toronto.',
      areaServed: { '@type': 'City', name: 'Toronto' } },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }
});

const paths = ['/'];
for (const f of fs.readdirSync(new URL('src/pages/', import.meta.url)).filter(f => f.endsWith('.md')).sort()) {
  const src = read('src/pages/' + f);
  const get = k => (src.match(new RegExp(`${k}: (.*?)(?: -->)?$`, 'm')) || [])[1]?.trim();
  const path = get('Address'), title = get('Title'), description = get('Description');
  if (!/^\/[a-z0-9-]+$/.test(path || '') || !title || !description) throw new Error('Missing address, title or description in ' + f);
  const html = marked.parse(src.replace(/<!--[\s\S]*?-->/, '')).replaceAll('<table>', '<div class="tbl"><table>').replaceAll('</table>', '</table></div>');
  out[path.slice(1) + '.html'] = page({
    path, title: path === '/privacy' ? `${title} | ${C.name}` : title, description,
    body: `<main class="max-w-3xl mx-auto px-4 sm:px-6 py-10"><article class="prose bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">${html}</article></main>`,
    schema: { '@context': 'https://schema.org', '@graph': [org, { '@type': 'WebPage', name: title, description, url: C.url + path, inLanguage: 'en-CA', publisher: { '@id': org['@id'] } }] }
  });
  paths.push(path);
}
out['404.html'] = page({ path: '/404', title: 'Page not found', description: 'This page does not exist.',
  body: `<main class="max-w-3xl mx-auto px-4 sm:px-6 py-10"><article class="prose bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm"><h1>Page not found</h1><p>Go to the <a href="/">subsidy calculator</a>.</p></article></main>` })
  .replace('<link rel="canonical"', '<meta name="robots" content="noindex" />\n  <link rel="canonical"');

for (const [f, s] of Object.entries(out)) write(f, s);
// Tailwind reads the finished pages, so only classes in use are kept
execFileSync('npx', ['tailwindcss', '-c', 'tailwind.config.cjs', '-i', 'src/style.css', '-o', '.style.out.css', '--minify'], { stdio: 'inherit' });
const css = read('.style.out.css').trim();
fs.rmSync(new URL('.style.out.css', import.meta.url));
for (const [f, s] of Object.entries(out)) write(f, s.replace('/*CSS*/', () => css));

const bots = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot'];
write('robots.txt', bots.map(b => `User-agent: ${b}\nAllow: /\n`).join('\n') + `\nUser-agent: *\nAllow: /\n\nSitemap: ${C.url}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(p => `  <url><loc>${C.url}${p}</loc></url>`).join('\n')}\n</urlset>\n`);
write(`${C.indexnow}.txt`, C.indexnow);
write('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#059669"/><path d="M16 6 6 15h3v10h14V15h3z" fill="#fff"/></svg>');
write('_headers', '/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n');
console.log('Built', Object.keys(out).join(', '));
