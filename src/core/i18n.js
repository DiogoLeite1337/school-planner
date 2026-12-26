/* Translation: t(English text, {placeholders}); the texts are in src/i18n/xx.json */
const LANGUAGES = ['de', 'fr'];

/* The texts stand in the page as JSON and are read when a language is used for the first time */
const I18N = {};

LANGUAGES.forEach(lang =>
  Object.defineProperty(I18N, lang, {
    configurable: true,
    enumerable: true,
    get() {
      const texts = JSON.parse(document.getElementById('i18n-' + lang)?.textContent || '{}');
      Object.defineProperty(I18N, lang, { value: texts, enumerable: true });
      return texts;
    },
  }),
);

/* the same texts for exactly one: { English text: { en, de, fr } }, used when n is 1 */
let ONE = null;
const oneText = (key, lang) => (ONE ||= JSON.parse(document.getElementById('i18n-one')?.textContent || '{}'))[key]?.[lang];

/* set for a moment while a document is made in the language of a class */
let LANG_OVERRIDE = null;

function t(key, vars) {
  const lang = LANG_OVERRIDE || S?.settings?.language || 'en';
  let s = (vars && (vars.n === 1 || vars.n === '1') && oneText(key, lang)) || (lang !== 'en' && I18N[lang] && I18N[lang][key]) || key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return s;
}
