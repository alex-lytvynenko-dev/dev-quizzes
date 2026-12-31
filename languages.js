// The languages of all sites. English lives at /, every other language at /<code>/.
// To add one, add it here and translate the files called de.json (see the README).
export const languages = [
  { code: 'en', name: 'English', locale: 'en_US' },
  { code: 'de', name: 'Deutsch', locale: 'de_DE' },
  { code: 'fr', name: 'Français', locale: 'fr_FR' },
  { code: 'uk', name: 'Українська', locale: 'uk_UA' },
  { code: 'zh', name: '简体中文', locale: 'zh_CN', tag: 'zh-Hans' },
];
// What pages and search engines are told, where the folder name alone says too little.
export const tagOf = (code) => languages.find((l) => l.code === code)?.tag ?? code;
export const base = (code) => (code === 'en' ? '' : `/${code}`);

// The switch between the light and the dark theme (public/language.js), beside the language menu.
const darkTheme = { en: 'Dark theme', de: 'Dunkles Design', uk: 'Темна тема', fr: 'Thème sombre', zh: '深色模式' };
const themeSwitch = (current) => `<button type="button" class="theme" aria-label="${darkTheme[current]}" title="${darkTheme[current]}" aria-pressed="false"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/></svg></button>`;

// The control that chooses the language. It leads to the same page in the other language.
export const languageMenu = (current, path, label, site = '') => `<span class="controls">${themeSwitch(current)}<details class="lang"><summary aria-label="${label}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c5.5 5.5 5.5 13.500 0 19M12 2.5c-5.500 5.500-5.500 13.500 0 19"/></svg>${languages.find((l) => l.code === current).name}</summary><ul>${
  languages.map((l) => `<li><a href="${site}${base(l.code)}${path}" hreflang="${tagOf(l.code)}" lang="${tagOf(l.code)}"${l.code === current ? ' aria-current="true"' : ''}>${l.name}</a></li>`).join('')}</ul></details></span>`;

export const alternates = (url, path) => [...languages.map((l) => [tagOf(l.code), l.code]), ['x-default', 'en']]
  .map(([name, code]) => `<link rel="alternate" hreflang="${name}" href="${url}${base(code)}${path}">`).join('\n');

export const ogLocales = (current) => [...languages]
  .sort((a, b) => (b.code === current) - (a.code === current))
  .map((l) => `<meta property="og:locale${l.code === current ? '' : ':alternate'}" content="${l.locale}">`).join('\n');
