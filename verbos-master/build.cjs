// build.cjs - Run with: node build.cjs
const fs = require('fs');
const path = require('path');

const verbsDir = path.join(__dirname, 'verbs');
const files = fs.readdirSync(verbsDir).filter(f => f.endsWith('.json'));
const cards = [];

// Try to load frequency order from root index/verbs json if present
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
    console.log(`Loaded frequency ranks for ${Object.keys(rankMap).length} verbs from ${indexName}`);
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

files.forEach((file, fileIdx) => {
  const data = JSON.parse(fs.readFileSync(path.join(verbsDir, file), 'utf8'));
  const infinitive = data.infinitivo || file.replace('.json', '');
  const english = findEnglish(data);

  // Determine rank (from index file, internal property, or fallback to 250)
  const rank = rankMap[infinitive.toLowerCase()] ?? data.rank ?? data.importance ?? 250;
  const commonality = Number((1 / (1 + rank * 0.01)).toFixed(3));

  VALID_MOODS.forEach(mood => {
    const tenses = data[mood];
    if (!tenses || typeof tenses !== 'object') return;

    Object.entries(tenses).forEach(([tense, forms]) => {
      if (!forms || typeof forms !== 'object') return;

      const capTense = tense.charAt(0).toUpperCase() + tense.slice(1);
      const capMood = mood.charAt(0).toUpperCase() + mood.slice(1);
      const tenseLabel = `${capTense} (${capMood})`;

      Object.entries(forms).forEach(([pronounKey, conjugation]) => {
        if (!conjugation || pronounKey === 'vosotros') return;

        cards.push({
          id: `${infinitive}_${mood}_${tense}_${pronounKey}`,
          verb: infinitive,
          en: english,
          tense: tenseLabel,
          pronoun: PRONOUN_MAP[pronounKey] || pronounKey,
          answer: conjugation,
          c: commonality
        });
      });
    });
  });
});

fs.writeFileSync('cards.json', JSON.stringify(cards, null, 2));
console.log(`Generated ${cards.length} flashcards in cards.json`);
