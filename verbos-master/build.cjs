// build.cjs - Run with: node build.cjs
const fs = require('fs');
const path = require('path');

const verbsDir = path.join(__dirname, 'verbs');
const files = fs.readdirSync(verbsDir).filter(f => f.endsWith('.json'));

let rankMap = {};
for (const indexName of ['verbs.json', 'index.json', 'frequency.json']) {
  const indexPath = path.join(__dirname, indexName);
  if (fs.existsSync(indexPath)) {
    const rawIndex = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    const list = Array.isArray(rawIndex) ? rawIndex : Object.keys(rawIndex);
    list.forEach((entry, idx) => {
      const name = typeof entry === 'string' ? entry : (entry.infinitivo || entry.verb || entry.name);
      if (name) rankMap[name.toLowerCase()] = idx;
    });
    break;
  }
}

const PRONOUN_MAP = {
  yo: 'yo',
  tu: 'tú',
  ud: 'él / ella / Ud.',
  nosotros: 'nosotros',
  vosotros: 'vosotros',
  uds: 'ellos / ellas / Uds.'
};

const VALID_MOODS = ['indicativo', 'subjuntivo', 'imperativo'];

function findEnglish(data) {
  const candidates = [data.english, data.traduccion, data.ingles, data.translations, data.meaning, data.definition];
  for (const rawEn of candidates) {
    if (typeof rawEn === 'string' && rawEn.trim()) return rawEn.trim();
    if (Array.isArray(rawEn) && rawEn.length > 0) return [...new Set(rawEn)].join(', ');
    if (rawEn && typeof rawEn === 'object') {
      const flat = Object.values(rawEn).flat().filter(v => typeof v === 'string' && v.trim());
      if (flat.length > 0) return [...new Set(flat)].join(', ');
    }
  }
  return '';
}

const moodsList = [];
const tensesList = [];
const pronounsList = [];
const verbsList = [];

const getIdx = (arr, val) => {
  let i = arr.indexOf(val);
  if (i === -1) { i = arr.length; arr.push(val); }
  return i;
};

let totalCards = 0;

files.forEach(file => {
  const data = JSON.parse(fs.readFileSync(path.join(verbsDir, file), 'utf8'));
  const infinitive = data.infinitivo || file.replace('.json', '');
  const english = findEnglish(data);
  const rank = rankMap[infinitive.toLowerCase()] ?? data.rank ?? data.importance ?? 250;
  const commonality = Number((1 / (1 + rank * 0.01)).toFixed(3));

  const conj = []; // [mIdx, tIdx, pIdx, answer]

  VALID_MOODS.forEach(mood => {
    const tenses = data[mood];
    if (!tenses || typeof tenses !== 'object') return;
    const capMood = mood.charAt(0).toUpperCase() + mood.slice(1);
    const mIdx = getIdx(moodsList, capMood);

    Object.entries(tenses).forEach(([tense, forms]) => {
      if (!forms || typeof forms !== 'object') return;
      const capTense = tense.charAt(0).toUpperCase() + tense.slice(1);
      const tIdx = getIdx(tensesList, capTense);

      Object.entries(forms).forEach(([pronounKey, conjugation]) => {
        if (!conjugation || pronounKey === 'vosotros') return;
        const pLabel = PRONOUN_MAP[pronounKey] || pronounKey;
        const pIdx = getIdx(pronounsList, pLabel);

        conj.push([mIdx, tIdx, pIdx, conjugation]);
        totalCards++;
      });
    });
  });

  if (conj.length > 0) {
    // Store each verb ONCE: [infinitive, english, commonality, conjugations]
    verbsList.push([infinitive, english, commonality, conj]);
  }
});

const packed = { moods: moodsList, tenses: tensesList, pronouns: pronounsList, verbs: verbsList };
fs.writeFileSync('cards.json', JSON.stringify(packed));
const sizeMB = (fs.statSync('cards.json').size / (1024 * 1024)).toFixed(2);
console.log(`Generated ${totalCards} cards across ${verbsList.length} verbs in cards.json (${sizeMB} MB)`);
