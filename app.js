let allCards = [];
let activeTenses = new Set();
let allTenses = [];
let struggle = {};
let recentIds = [];
let currentCard = null;
let isFlipped = false;

try { struggle = JSON.parse(localStorage.getItem('verbStruggle') || '{}'); } catch (err) { struggle = {}; }

const cardEl = document.getElementById('card');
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
    allCards = await res.json();
  } catch (e) {
    allCards = [
      { id: "ser_ind_pres_yo", verb: "ser", en: "to be", tense: "Presente (Indicativo)", pronoun: "yo", answer: "soy", c: 1.0 },
      { id: "tener_ind_pres_yo", verb: "tener", en: "to have", tense: "Presente (Indicativo)", pronoun: "yo", answer: "tengo", c: 0.96 }
    ];
  }
  allTenses = [...new Set(allCards.map(c => c.tense))];
  allTenses.slice(0, 2).forEach(t => activeTenses.add(t));
  renderFilters();
  nextCard();
}

function renderFilters() {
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
  const pool = allCards.filter(c => activeTenses.has(c.tense));
  if (pool.length === 0) {
    cardTense.textContent = 'No tenses selected';
    cardVerb.textContent = 'Select a tense above';
    cardPronoun.textContent = '';
    cardEn.textContent = '';
    tapHint.classList.add('hidden');
    answerBox.classList.add('hidden');
    controlsBar.classList.add('locked');
    statsBar.textContent = '0 active cards';
    currentCard = null;
    return;
  }

  // Exclude last 4 cards if the active pool is large enough
  const candidates = pool.length > 5 ? pool.filter(c => !recentIds.includes(c.id)) : pool;

  let totalWeight = 0;
  const weightedPool = candidates.map(card => {
    const c = card.c ?? 0.5;
    const s = struggle[card.id] ?? 1.0;
    const weight = c * s;
    totalWeight += weight;
    return { card, cumulative: totalWeight, weight };
  });

  const rand = Math.random() * totalWeight;
  const picked = weightedPool.find(item => rand <= item.cumulative) || weightedPool.at(0);
  currentCard = picked.card;

  recentIds.push(currentCard.id);
  if (recentIds.length > 4) recentIds.shift();

  cardTense.textContent = currentCard.tense;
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
  const sVal = (struggle[currentCard.id] ?? 1.0).toFixed(1);
  const cVal = (currentCard.c ?? 0.5).toFixed(2);
  statsBar.textContent = `Commonality: ${cVal} • Struggle: ${sVal}x • Pool: ${pool.length}`;
}

function grade(isCorrect) {
  if (!currentCard || !isFlipped) return;
  const currentS = struggle[currentCard.id] ?? 1.0;

  if (isCorrect) {
    // Mastered cards drop down to 0.2x so new common verbs take priority
    struggle[currentCard.id] = Math.max(0.2, Number((currentS * 0.6).toFixed(2)));
  } else {
    // Missed cards jump sharply up to a cap of 15x
    struggle[currentCard.id] = Math.min(15.0, Number((currentS + 2.5).toFixed(2)));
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

cardEl.addEventListener('touchstart', e => onDragStart(e.touches.item(0).clientX), { passive: true });
cardEl.addEventListener('touchmove', e => onDragMove(e.touches.item(0).clientX), { passive: true });
cardEl.addEventListener('touchend', onDragEnd);

cardEl.addEventListener('mousedown', e => onDragStart(e.clientX));
window.addEventListener('mousemove', e => onDragMove(e.clientX));
window.addEventListener('mouseup', onDragEnd);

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
