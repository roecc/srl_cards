let allCards = [];
let activeMoods = new Set();
let allMoods = [];
let activeTenses = new Set();
let allTenses = [];
let struggle = {};
let recentIds = [];
let currentCard = null;
let isFlipped = false;

try { struggle = JSON.parse(localStorage.getItem('verbStruggle') || '{}'); } catch (err) { struggle = {}; }

const cardEl = document.getElementById('card');
const moodBar = document.getElementById('moodBar');
const filterBar = document.getElementById('filterBar');
const cardTense = document.getElementById('cardTense');
const cardVerb = document.getElementById('cardVerb');
const cardPronoun = document.getElementById('cardPronoun');
const tapHint = document.getElementById('tapHint');
const answerBox = document.getElementById('answerBox');
const cardAnswer = document.getElementById('cardAnswer');
const cardEn = document.getElementById('cardEn');
const statsBar = document.getElementById('statsBar');
const controlsBar = document.getElementById('controlsBar');

async function init() {
  try {
    const res = await fetch('./cards.json');
    if (!res.ok) throw new Error('Failed to load cards.json');
    const raw = await res.json();
    allCards = [];
    raw.verbs.forEach(v => {
      const verb = v.at(0);
      const en = v.at(1);
      const c = v.at(2);
      const conj = v.at(3);
      conj.forEach(item => {
        const mIdx = item.at(0);
        const tIdx = item.at(1);
        const pIdx = item.at(2);
        const answer = item.at(3);
        allCards.push({
          id: `${verb}_${mIdx}_${tIdx}_${pIdx}`,
          verb: verb,
          en: en,
          mood: raw.moods.at(mIdx),
          tense: raw.tenses.at(tIdx),
          pronoun: raw.pronouns.at(pIdx),
          answer: answer,
          c: c
        });
      });
    });
  } catch (e) {
    allCards = [
      { id: "ser_0_0_0", verb: "ser", en: "to be", mood: "Indicativo", tense: "Presente", pronoun: "yo", answer: "soy", c: 1.0 },
      { id: "ser_1_0_0", verb: "ser", en: "to be", mood: "Subjuntivo", tense: "Presente", pronoun: "yo", answer: "sea", c: 1.0 }
    ];
  }

  allMoods = [...new Set(allCards.map(c => c.mood).filter(Boolean))];
  allTenses = [...new Set(allCards.map(c => c.tense).filter(Boolean))];

  if (allMoods.includes('Indicativo')) activeMoods.add('Indicativo');
  else if (allMoods.length) activeMoods.add(allMoods.at(0));

  allTenses.slice(0, 2).forEach(t => activeTenses.add(t));

  renderFilters();
  nextCard();
}

function renderFilters() {
  moodBar.innerHTML = '';
  allMoods.forEach(mood => {
    const btn = document.createElement('button');
    btn.className = `pill ${activeMoods.has(mood) ? 'active' : ''}`;
    btn.textContent = mood;
    btn.onclick = () => {
      if (activeMoods.has(mood)) activeMoods.delete(mood);
      else activeMoods.add(mood);
      renderFilters();
      nextCard();
    };
    moodBar.appendChild(btn);
  });

  filterBar.innerHTML = '';
  const allSelected = allTenses.length > 0 && activeTenses.size === allTenses.length;
  const allBtn = document.createElement('button');
  allBtn.className = `pill ${allSelected ? 'active' : ''}`;
  allBtn.textContent = allSelected ? 'Deselect All' : 'Select All';
  allBtn.onclick = () => {
    if (allSelected) activeTenses.clear();
    else allTenses.forEach(t => activeTenses.add(t));
    renderFilters();
    nextCard();
  };
  filterBar.appendChild(allBtn);

  allTenses.forEach(tense => {
    const btn = document.createElement('button');
    btn.className = `pill ${activeTenses.has(tense) ? 'active' : ''}`;
    btn.textContent = tense;
    btn.onclick = () => {
      if (activeTenses.has(tense)) activeTenses.delete(tense);
      else activeTenses.add(tense);
      renderFilters();
      nextCard();
    };
    filterBar.appendChild(btn);
  });
}

function setFlipped(state) {
  if (!currentCard) return;
  isFlipped = state;
  answerBox.classList.toggle('hidden', !isFlipped);
  tapHint.classList.toggle('hidden', isFlipped);
  controlsBar.classList.toggle('locked', !isFlipped);
}

function nextCard() {
  const pool = allCards.filter(c => activeMoods.has(c.mood) && activeTenses.has(c.tense));
  if (pool.length === 0) {
    cardTense.textContent = 'No matching cards';
    cardVerb.textContent = 'Select a mood & tense';
    cardPronoun.textContent = '';
    cardEn.textContent = '';
    tapHint.classList.add('hidden');
    answerBox.classList.add('hidden');
    controlsBar.classList.add('locked');
    statsBar.textContent = '0 active cards';
    currentCard = null;
    return;
  }

  const candidates = pool.length > 5 ? pool.filter(c => !recentIds.includes(c.id)) : pool;

  let totalWeight = 0;
  const weightedPool = candidates.map(card => {
    const c = card.c ?? 0.5;
    const s = struggle[card.id] ?? 1.0;
    const weight = c * s;
    totalWeight += weight;
    return { card, cumulative: totalWeight };
  });

  const rand = Math.random() * totalWeight;
  const picked = weightedPool.find(item => rand <= item.cumulative) || weightedPool.at(0);
  currentCard = picked.card;

  recentIds.push(currentCard.id);
  if (recentIds.length > 4) recentIds.shift();

  cardTense.textContent = `${currentCard.tense} (${currentCard.mood})`;
  cardVerb.textContent = currentCard.verb;
  cardPronoun.textContent = currentCard.pronoun;
  cardAnswer.textContent = currentCard.answer;

  if (currentCard.en && currentCard.en.trim() !== '') {
    cardEn.textContent = currentCard.en;
    cardEn.classList.remove('hidden');
  } else {
    cardEn.textContent = '';
    cardEn.classList.add('hidden');
  }

  setFlipped(false);
  const cVal = currentCard.c ?? 0.5;
  const sVal = struggle[currentCard.id] ?? 1.0;
  const weightVal = (cVal * sVal).toFixed(3);
  statsBar.textContent = `Commonality: ${cVal.toFixed(2)} • Struggle: ${sVal.toFixed(2)}x • Weight: ${weightVal} • Pool: ${pool.length}`;

}

function grade(isCorrect) {
  if (!currentCard || !isFlipped) return;
  const currentS = struggle[currentCard.id] ?? 1.0;

  if (isCorrect) {
    // Drops down to 0.01 so mastered common words yield to rarer words
    struggle[currentCard.id] = Math.max(0.01, Number((currentS * 0.45).toFixed(3)));
  } else {
    // Multiplicative boost ensures missed rare words still resurface quickly
    const nextS = currentS < 1.0 ? 2.5 : currentS * 2.5;
    struggle[currentCard.id] = Math.min(25.0, Number(nextS.toFixed(2)));
  }

  try { localStorage.setItem('verbStruggle', JSON.stringify(struggle)); } catch (err) {}
  nextCard();
}

document.getElementById('btnWrong').addEventListener('click', () => grade(false));
document.getElementById('btnRight').addEventListener('click', () => grade(true));

let startX = 0;
let currentX = 0;
let isDragging = false;
const SWIPE_THRESHOLD = 90;

function onDragStart(clientX) {
  if (!currentCard) return;
  startX = clientX;
  currentX = startX;
  isDragging = true;
  cardEl.style.transition = 'none';
}

function onDragMove(clientX) {
  if (!isDragging) return;
  currentX = clientX;
  const diff = currentX - startX;
  if (!isFlipped) return;
  cardEl.style.transform = `translateX(${diff}px) rotate(${diff * 0.05}deg)`;
  if (diff > SWIPE_THRESHOLD) cardEl.style.borderColor = 'var(--right)';
  else if (diff < -SWIPE_THRESHOLD) cardEl.style.borderColor = 'var(--wrong)';
  else cardEl.style.borderColor = 'var(--border)';
}

function onDragEnd() {
  if (!isDragging) return;
  isDragging = false;
  const diff = currentX - startX;
  cardEl.style.transition = 'transform 0.2s ease, border-color 0.15s ease';
  cardEl.style.transform = 'translateX(0) rotate(0)';
  cardEl.style.borderColor = 'var(--border)';

  if (Math.abs(diff) < 10) {
    setFlipped(!isFlipped);
  } else if (isFlipped && diff > SWIPE_THRESHOLD) {
    grade(true);
  } else if (isFlipped && diff < -SWIPE_THRESHOLD) {
    grade(false);
  }
}

cardEl.addEventListener('pointerdown', e => {
  cardEl.setPointerCapture(e.pointerId);
  onDragStart(e.clientX);
});
cardEl.addEventListener('pointermove', e => onDragMove(e.clientX));
cardEl.addEventListener('pointerup', onDragEnd);
cardEl.addEventListener('pointercancel', onDragEnd);

window.addEventListener('keydown', e => {
  if (!currentCard) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    setFlipped(!isFlipped);
  } else if (isFlipped && e.code === 'ArrowRight') {
    grade(true);
  } else if (isFlipped && e.code === 'ArrowLeft') {
    grade(false);
  }
});

init();
