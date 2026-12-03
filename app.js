// 1. CONFIGURACIÓN DE CATEGORÍAS INICIALES
const CATEGORIES = [
  { id: 'gasolina', name: 'Gasolina', icon: '⛽' },
  { id: 'pareja', name: 'Pareja', icon: '❤️' },
  { id: 'comida', name: 'Comida / Café', icon: '🍔' },
  { id: 'gustos', name: 'Compras', icon: '🛍️' },
  { id: 'servicios', name: 'Servicios', icon: '🧾' },
  { id: 'otros', name: 'Otros', icon: '📦' }
];

// NIVELES DEL PLAN DE AHORRO (Ahorro + Gastos Fijos = Retenido; Resto = 100% Dinero Libre)
const SAVINGS_TIERS = [
  { id: 'ligero', name: 'Ligero', savePct: 0.10, fixedPct: 0.50, freePct: 0.40 },
  { id: 'mediano', name: 'Mediano', savePct: 0.20, fixedPct: 0.50, freePct: 0.30 },
  { id: 'agresivo', name: 'Agresivo', savePct: 0.35, fixedPct: 0.45, freePct: 0.20 }
];

// 2. ESTADO DE LA APP (LOCALSTORAGE)
let state = {
  budget: parseFloat(localStorage.getItem('app_budget')) || 5000,
  expenses: JSON.parse(localStorage.getItem('app_expenses')) || [],
  plan: JSON.parse(localStorage.getItem('app_plan')) || {
    freq: 'quincenal',
    income: 0,
    tierId: 'mediano',
    appliedLabel: ''
  }
};

let selectedCategory = null;

// ELEMENTOS DEL DOM
const categoriesGrid = document.getElementById('categories-grid');
const expenseModal = document.getElementById('expense-modal');
const budgetModal = document.getElementById('budget-modal');
const inputAmount = document.getElementById('input-amount');
const inputNote = document.getElementById('input-note');
const inputBudget = document.getElementById('input-budget');
const inputIncome = document.getElementById('input-income');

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
    date: new Date().toISOString().split('T')[0],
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

// ACTUALIZAR PANTALLA DE INICIO E HISTORIAL
function updateUI() {
  const currentMonth = new Date().toISOString().slice(0, 7);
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

  renderHistory(monthExpenses);
}

function renderHistory(list) {
  const historyEl = document.getElementById('history-list');
  if (list.length === 0) {
    historyEl.innerHTML = `<p style="color: var(--muted); text-align: center; margin-top: 30px;">Aún no hay gastos registrados este mes.</p>`;
    return;
  }

  historyEl.innerHTML = list.map(item => `
    <div class="history-item">
      <div class="history-info">
        <span class="history-cat">${item.categoryIcon} ${item.categoryName}</span>
        <span class="history-meta">${item.date}${item.note ? ' • ' + item.note : ''}</span>
      </div>
      <div class="history-right">
        <span class="history-amount">-${formatMoney(item.amount)}</span>
        <button class="btn-delete" onclick="deleteExpense(${item.id})">✕</button>
      </div>
    </div>
  `).join('');
}

// LÓGICA DEL PLAN DE AHORRO (FASE 2)
function initPlanView() {
  if (state.plan.income > 0) {
    inputIncome.value = state.plan.income;
  }
  updateFreqUI();
  renderPlans();
}

function updateFreqUI() {
  document.querySelectorAll('.freq-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.freq === state.plan.freq);
  });
  document.getElementById('freq-label-text').textContent =
    state.plan.freq === 'quincenal' ? 'quincenales' : 'mensuales';
}

function renderPlans() {
  const container = document.getElementById('plans-container');
  const income = parseFloat(inputIncome.value) || 0;
  state.plan.income = income;
  localStorage.setItem('app_plan', JSON.stringify(state.plan));

  const applyBtn = document.getElementById('btn-apply-plan');
  applyBtn.disabled = income <= 0;

  container.innerHTML = SAVINGS_TIERS.map(tier => {
    const saveAmt = income * tier.savePct;
    const fixedAmt = income * tier.fixedPct;
    const freeAmt = income * tier.freePct;
    const isSelected = state.plan.tierId === tier.id;

    return `
      <div class="tier-card ${isSelected ? 'selected' : ''}" onclick="selectTier('${tier.id}')">
        <div class="tier-top">
          <span class="tier-name">${tier.name}</span>
          <span class="tier-tag">Ahorras ${Math.round(tier.savePct * 100)}%</span>
        </div>
        <div class="tier-breakdown">
          <div class="tier-col">
            <span>Ahorro (${Math.round(tier.savePct * 100)}%)</span>
            <strong>${formatMoney(saveAmt)}</strong>
          </div>
          <div class="tier-col">
            <span>Fijos (${Math.round(tier.fixedPct * 100)}%)</span>
            <strong>${formatMoney(fixedAmt)}</strong>
          </div>
          <div class="tier-col highlight">
            <span>Libre (${Math.round(tier.freePct * 100)}%)</span>
            <strong>${formatMoney(freeAmt)}</strong>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function selectTier(tierId) {
  state.plan.tierId = tierId;
  document.getElementById('plan-feedback').classList.add('hidden');
  renderPlans();
}

function applyPlanToBudget() {
  const income = parseFloat(inputIncome.value) || 0;
  if (income <= 0) return;

  const tier = SAVINGS_TIERS.find(t => t.id === state.plan.tierId);
  const freeBudget = Math.round(income * tier.freePct * 100) / 100;
  const freqLabel = state.plan.freq === 'quincenal' ? 'Quincenal' : 'Mensual';

  state.budget = freeBudget;
  state.plan.appliedLabel = `Plan ${tier.name} • ${freqLabel}`;

  localStorage.setItem('app_budget', state.budget);
  localStorage.setItem('app_plan', JSON.stringify(state.plan));

  updateUI();
  const feedback = document.getElementById('plan-feedback');
  feedback.classList.remove('hidden');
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
  link.setAttribute('download', `gastos_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// EVENTOS Y NAVEGACIÓN
function setupEvents() {
  document.getElementById('btn-close-modal').addEventListener('click', closeExpenseModal);
  document.getElementById('btn-save-expense').addEventListener('click', saveExpense);
  inputAmount.addEventListener('keydown', e => { if (e.key === 'Enter') saveExpense(); });

  // Editar presupuesto manualmente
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
      localStorage.setItem('app_plan', JSON.stringify(state.plan));
      budgetModal.classList.add('hidden');
      updateUI();
    }
  });

  // Eventos del Plan de Ahorro
  document.querySelectorAll('.freq-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.plan.freq = btn.dataset.freq;
      document.getElementById('plan-feedback').classList.add('hidden');
      updateFreqUI();
      renderPlans();
    });
  });

  inputIncome.addEventListener('input', () => {
    document.getElementById('plan-feedback').classList.add('hidden');
    renderPlans();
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