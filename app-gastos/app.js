// 1. CATEGORÍAS DE INICIO
const CATEGORIES = [
  { id: 'gasolina', name: 'Gasolina', icon: '⛽' },
  { id: 'pareja', name: 'Pareja', icon: '❤️' },
  { id: 'comida', name: 'Comida / Café', icon: '🍔' },
  { id: 'gustos', name: 'Compras', icon: '🛍️' },
  { id: 'servicios', name: 'Servicios', icon: '🧾' },
  { id: 'otros', name: 'Otros', icon: '📦' }
];

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

// NIVELES DEL PLAN DE AHORRO
const SAVINGS_TIERS = [
  { id: 'ligero', name: 'LIGERO', savePct: 0.10, fixedPct: 0.50, freePct: 0.40 },
  { id: 'mediano', name: 'MEDIANO', savePct: 0.20, fixedPct: 0.50, freePct: 0.30 },
  { id: 'agresivo', name: 'AGRESIVO', savePct: 0.35, fixedPct: 0.45, freePct: 0.20 }
];

// 2. ESTADO LOCAL
let state = {
  budget: parseFloat(localStorage.getItem('app_budget')) || 5000,
  expenses: JSON.parse(localStorage.getItem('app_expenses')) || [],
  plan: JSON.parse(localStorage.getItem('app_plan')) || {
    freq: 'quincenal',
    income: 0,
    tierId: 'mediano',
    appliedLabel: '',
    fixedItems: []
  }
};

if (!Array.isArray(state.plan.fixedItems)) {
  state.plan.fixedItems = [];
}

let selectedCategory = null;

// ELEMENTOS DEL DOM
const categoriesGrid = document.getElementById('categories-grid');
const expenseModal = document.getElementById('expense-modal');
const budgetModal = document.getElementById('budget-modal');
const inputAmount = document.getElementById('input-amount');
const inputNote = document.getElementById('input-note');
const inputBudget = document.getElementById('input-budget');
const inputIncome = document.getElementById('input-income');

// UTILIDAD: FECHA LOCAL EN FORMATO YYYY-MM-DD (EVITA DESFASE HORARIO UTC)
function getLocalDateStr(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayHeader(dateStr) {
  const [, m, d] = dateStr.split('-');
  const monthName = MONTHS_ES[parseInt(m, 10) - 1] || '';
  return `${monthName} ${parseInt(d, 10)}`;
}

function formatMonthHeader(monthStr) {
  const [y, m] = monthStr.split('-');
  const monthName = MONTHS_ES[parseInt(m, 10) - 1] || '';
  const currentYear = String(new Date().getFullYear());
  return y === currentYear ? monthName : `${monthName} ${y}`;
}

// INICIALIZAR
function init() {
  renderCategories();
  initPlanView();
  updateUI();
  setupNavigation();
  setupEvents();
  registerServiceWorker();
}

function renderCategories() {
  categoriesGrid.innerHTML = '';
  CATEGORIES.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'cat-btn';
    btn.innerHTML = `
      <span class="cat-icon">${cat.icon}</span>
      <span class="cat-name">${cat.name}</span>
    `;
    btn.addEventListener('click', () => openExpenseModal(cat));
    categoriesGrid.appendChild(btn);
  });
}

// MODAL DE GASTO
function openExpenseModal(category) {
  selectedCategory = category;
  document.getElementById('modal-cat-title').textContent = `${category.icon} ${category.name}`;
  inputAmount.value = '';
  inputNote.value = '';
  expenseModal.classList.remove('hidden');
  inputAmount.focus();
}

function closeExpenseModal() {
  expenseModal.classList.add('hidden');
  selectedCategory = null;
}

function saveExpense() {
  const amount = parseFloat(inputAmount.value);
  if (isNaN(amount) || amount <= 0) {
    inputAmount.focus();
    return;
  }

  const newExpense = {
    id: Date.now(),
    date: getLocalDateStr(),
    categoryId: selectedCategory.id,
    categoryName: selectedCategory.name,
    categoryIcon: selectedCategory.icon,
    amount: amount,
    note: inputNote.value.trim()
  };

  state.expenses.unshift(newExpense);
  localStorage.setItem('app_expenses', JSON.stringify(state.expenses));
  closeExpenseModal();
  updateUI();
}

function deleteExpense(id) {
  state.expenses = state.expenses.filter(item => item.id !== id);
  localStorage.setItem('app_expenses', JSON.stringify(state.expenses));
  updateUI();
}

// ACTUALIZAR INICIO E HISTORIAL
function updateUI() {
  const currentMonth = getLocalDateStr().slice(0, 7);
  const monthExpenses = state.expenses.filter(e => e.date.startsWith(currentMonth));
  const totalSpent = monthExpenses.reduce((sum, item) => sum + item.amount, 0);
  const remaining = state.budget - totalSpent;

  document.getElementById('display-budget').textContent = formatMoney(state.budget);
  document.getElementById('display-spent').textContent = formatMoney(totalSpent);
  document.getElementById('display-remaining').textContent = formatMoney(remaining);

  const badge = document.getElementById('active-plan-badge');
  if (state.plan.appliedLabel) {
    badge.textContent = state.plan.appliedLabel;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  const pct = state.budget > 0 ? Math.min((totalSpent / state.budget) * 100, 100) : 100;
  const fill = document.getElementById('progress-fill');
  fill.style.width = `${pct}%`;

  if (pct < 70) fill.style.backgroundColor = 'var(--green)';
  else if (pct < 90) fill.style.backgroundColor = 'var(--yellow)';
  else fill.style.backgroundColor = 'var(--red)';

  renderHistory();
}

// RENDERIZAR HISTORIAL: POR DÍA EN MES ACTUAL, AGRUPADO POR MES EN ANTERIORES
function renderHistory() {
  const historyEl = document.getElementById('history-list');
  if (state.expenses.length === 0) {
    historyEl.innerHTML = `<p style="color: var(--muted); text-align: center; margin-top: 30px;">Aún no hay gastos registrados.</p>`;
    return;
  }

  const currentMonth = getLocalDateStr().slice(0, 7);
  const sorted = [...state.expenses].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return b.id - a.id;
  });

  const currentMonthItems = sorted.filter(e => e.date.startsWith(currentMonth));
  const pastItems = sorted.filter(e => !e.date.startsWith(currentMonth));

  let html = '';

  // 1. MES ACTUAL: AGRUPADO POR DÍAS (EJ. DICIEMBRE 4, DICIEMBRE 3)
  if (currentMonthItems.length > 0) {
    const byDay = {};
    currentMonthItems.forEach(item => {
      if (!byDay[item.date]) byDay[item.date] = [];
      byDay[item.date].push(item);
    });

    Object.keys(byDay).sort((a, b) => b.localeCompare(a)).forEach(dateKey => {
      const items = byDay[dateKey];
      const dayTotal = items.reduce((s, i) => s + i.amount, 0);

      html += `
        <div class="history-group">
          <div class="group-header">
            <span class="group-title">${formatDayHeader(dateKey)}</span>
            <span class="group-total">${formatMoney(dayTotal)}</span>
          </div>
          <div class="group-items">
            ${items.map(renderExpenseRow).join('')}
          </div>
        </div>
      `;
    });
  }

  // 2. MESES ANTERIORES: AGRUPADOS POR MES (DESPLEGABLES AL TOCAR)
  if (pastItems.length > 0) {
    const byMonth = {};
    pastItems.forEach(item => {
      const mKey = item.date.slice(0, 7);
      if (!byMonth[mKey]) byMonth[mKey] = [];
      byMonth[mKey].push(item);
    });

    Object.keys(byMonth).sort((a, b) => b.localeCompare(a)).forEach(monthKey => {
      const items = byMonth[monthKey];
      const monthTotal = items.reduce((s, i) => s + i.amount, 0);

      html += `
        <details class="month-group">
          <summary class="month-summary">
            <div class="month-summary-left">
              <span class="month-title">${formatMonthHeader(monthKey)}</span>
              <span class="month-count">${items.length} movs.</span>
            </div>
            <div class="month-summary-right">
              <strong>${formatMoney(monthTotal)}</strong>
              <span class="chevron">▾</span>
            </div>
          </summary>
          <div class="group-items month-body">
            ${items.map(renderExpenseRow).join('')}
          </div>
        </details>
      `;
    });
  }

  historyEl.innerHTML = html;
}

function renderExpenseRow(item) {
  const label = item.note ? `${item.note} <span class="cat-sub">(${item.categoryName})</span>` : item.categoryName;
  return `
    <div class="history-item">
      <div class="history-info">
        <span class="history-cat">${item.categoryIcon} ${label}</span>
      </div>
      <div class="history-right">
        <span class="history-amount">-${formatMoney(item.amount)}</span>
        <button class="btn-delete" onclick="deleteExpense(${item.id})">✕</button>
      </div>
    </div>
  `;
}

// =========================================
// LÓGICA DEL PLAN DE AHORRO
// =========================================
function initPlanView() {
  if (state.plan.income > 0) {
    inputIncome.value = state.plan.income;
  }
  updateFreqUI();
  renderFixedItems();
  renderPlanButtons();
  updateBreakdown();
}

function updateFreqUI() {
  document.querySelectorAll('.pill-freq').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.freq === state.plan.freq);
  });
}

function renderPlanButtons() {
  const container = document.getElementById('plans-column');
  container.innerHTML = SAVINGS_TIERS.map(tier => {
    const isSelected = state.plan.tierId === tier.id;
    const sPct = Math.round(tier.savePct * 100);
    const fPct = Math.round(tier.fixedPct * 100);
    const lPct = Math.round(tier.freePct * 100);

    return `
      <button type="button" class="plan-pill-btn ${isSelected ? 'selected' : ''}" onclick="selectTier('${tier.id}')">
        <span class="plan-pill-title">${tier.name}</span>
        <span class="plan-pill-pct">${sPct}% Ahorro • ${fPct}% Fijos • ${lPct}% Libre</span>
      </button>
    `;
  }).join('');
}

function selectTier(tierId) {
  state.plan.tierId = tierId;
  document.getElementById('plan-feedback').classList.add('hidden');
  savePlanState();
  renderPlanButtons();
  updateBreakdown();
}

function addFixedItem() {
  const nameInput = document.getElementById('fixed-name');
  const amtInput = document.getElementById('fixed-amount');
  const name = nameInput.value.trim() || 'Mensualidad';
  const amount = parseFloat(amtInput.value);

  if (isNaN(amount) || amount <= 0) {
    amtInput.focus();
    return;
  }

  state.plan.fixedItems.push({ id: Date.now(), name, amount });
  nameInput.value = '';
  amtInput.value = '';
  document.getElementById('plan-feedback').classList.add('hidden');

  savePlanState();
  renderFixedItems();
  updateBreakdown();
}

function deleteFixedItem(id) {
  state.plan.fixedItems = state.plan.fixedItems.filter(item => item.id !== id);
  document.getElementById('plan-feedback').classList.add('hidden');
  savePlanState();
  renderFixedItems();
  updateBreakdown();
}

function renderFixedItems() {
  const listEl = document.getElementById('fixed-list');
  const totalFixed = getFixedTotal();
  document.getElementById('fixed-total-display').textContent = formatMoney(totalFixed);

  if (state.plan.fixedItems.length === 0) {
    listEl.innerHTML = `<div class="fixed-empty">Agrega aquí mensualidades o pagos fijos</div>`;
    return;
  }

  listEl.innerHTML = state.plan.fixedItems.map(item => `
    <div class="fixed-item">
      <div class="fixed-item-left">
        <span class="fixed-item-name">${item.name}</span>
        <span class="fixed-item-amt">${formatMoney(item.amount)}</span>
      </div>
      <button type="button" class="btn-del-fixed" onclick="deleteFixedItem(${item.id})">✕</button>
    </div>
  `).join('');
}

function getFixedTotal() {
  return state.plan.fixedItems.reduce((sum, item) => sum + item.amount, 0);
}

function calculateDistribution() {
  const income = parseFloat(inputIncome.value) || 0;
  const tier = SAVINGS_TIERS.find(t => t.id === state.plan.tierId);
  const customFixed = getFixedTotal();

  const saveAmt = income * tier.savePct;
  const fixedAmt = customFixed > 0 ? customFixed : income * tier.fixedPct;
  const freeAmt = Math.max(0, income - saveAmt - fixedAmt);

  return { income, tier, saveAmt, fixedAmt, freeAmt, hasCustomFixed: customFixed > 0 };
}

function updateBreakdown() {
  const { income, tier, saveAmt, fixedAmt, freeAmt, hasCustomFixed } = calculateDistribution();
  state.plan.income = income;
  savePlanState();

  document.getElementById('btn-apply-plan').disabled = income <= 0;
  document.getElementById('breakdown-plan-title').textContent = `Desglose Plan ${tier.name}`;

  const sPct = Math.round(tier.savePct * 100);
  const fPct = Math.round(tier.fixedPct * 100);
  const lPct = Math.round(tier.freePct * 100);

  document.getElementById('b-save-label').textContent = `Ahorro (${sPct}%)`;
  document.getElementById('b-save-val').textContent = formatMoney(saveAmt);

  document.getElementById('b-fixed-label').textContent = hasCustomFixed ? 'Fijos (Lista)' : `Fijos (${fPct}%)`;
  document.getElementById('b-fixed-val').textContent = formatMoney(fixedAmt);

  const realFreePct = income > 0 ? Math.round((freeAmt / income) * 100) : lPct;
  document.getElementById('b-free-label').textContent = hasCustomFixed ? `Libre (${realFreePct}%)` : `Libre (${lPct}%)`;
  document.getElementById('b-free-val').textContent = formatMoney(freeAmt);
}

function applyPlanToBudget() {
  const { income, tier, freeAmt } = calculateDistribution();
  if (income <= 0) return;

  const roundedFree = Math.round(freeAmt * 100) / 100;
  const freqLabel = state.plan.freq === 'quincenal' ? 'Quincenal' : 'Mensual';

  state.budget = roundedFree;
  state.plan.appliedLabel = `Plan ${tier.name} • ${freqLabel}`;

  localStorage.setItem('app_budget', state.budget);
  savePlanState();

  updateUI();
  document.getElementById('plan-feedback').classList.remove('hidden');
}

function savePlanState() {
  localStorage.setItem('app_plan', JSON.stringify(state.plan));
}

// EXPORTAR A CSV
function exportCSV() {
  if (state.expenses.length === 0) return;
  const headers = ['Fecha', 'Categoria', 'Monto', 'Nota'];
  const rows = state.expenses.map(e => [
    e.date,
    `"${e.categoryName}"`,
    e.amount.toFixed(2),
    `"${e.note.replace(/"/g, '""')}"`
  ]);
  const csvContent = "data:text/csv;charset=utf-8,\uFEFF"
    + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

  const link = document.createElement('a');
  link.setAttribute('href', encodeURI(csvContent));
  link.setAttribute('download', `gastos_${getLocalDateStr()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// EVENTOS Y NAVEGACIÓN
function setupEvents() {
  document.getElementById('btn-close-modal').addEventListener('click', closeExpenseModal);
  document.getElementById('btn-save-expense').addEventListener('click', saveExpense);
  inputAmount.addEventListener('keydown', e => { if (e.key === 'Enter') saveExpense(); });

  document.getElementById('btn-edit-budget').addEventListener('click', () => {
    inputBudget.value = state.budget;
    budgetModal.classList.remove('hidden');
    inputBudget.focus();
  });

  document.getElementById('btn-close-budget').addEventListener('click', () => {
    budgetModal.classList.add('hidden');
  });

  document.getElementById('btn-save-budget').addEventListener('click', () => {
    const val = parseFloat(inputBudget.value);
    if (!isNaN(val) && val >= 0) {
      state.budget = val;
      state.plan.appliedLabel = 'Ajuste manual';
      localStorage.setItem('app_budget', val);
      savePlanState();
      budgetModal.classList.add('hidden');
      updateUI();
    }
  });

  document.querySelectorAll('.pill-freq').forEach(btn => {
    btn.addEventListener('click', () => {
      state.plan.freq = btn.dataset.freq;
      document.getElementById('plan-feedback').classList.add('hidden');
      updateFreqUI();
      updateBreakdown();
    });
  });

  inputIncome.addEventListener('input', () => {
    document.getElementById('plan-feedback').classList.add('hidden');
    updateBreakdown();
  });

  document.getElementById('btn-add-fixed').addEventListener('click', addFixedItem);
  document.getElementById('fixed-amount').addEventListener('keydown', e => {
    if (e.key === 'Enter') addFixedItem();
  });

  document.getElementById('btn-apply-plan').addEventListener('click', applyPlanToBudget);
  document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
}

function setupNavigation() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.target).classList.add('active');
    });
  });
}

function formatMoney(num) {
  return '$' + num.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();