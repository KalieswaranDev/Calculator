/**
 * XPENSE — Monthly Expense Tracker
 * script.js | Modular Vanilla JavaScript
 * ─────────────────────────────────────────────────────
 * Sections:
 *   1.  Constants & State
 *   2.  LocalStorage helpers
 *   3.  Utility helpers  (uid, fmt, escHtml, toast)
 *   4.  Expense CRUD     (add, delete, update)
 *   5.  Table rendering
 *   6.  Category cards
 *   7.  Dashboard cards & budget bar
 *   8.  Charts           (Chart.js pie + bar)
 *   9.  Export / Clear
 *   10. Master render
 *   11. Event listeners
 *   12. Init
 */

'use strict';

/* ═══════════════════════════════════════════════════
   1. CONSTANTS & STATE
═══════════════════════════════════════════════════ */

const STORAGE_KEY  = 'xpense_v2_data';
const BUDGET_KEY   = 'xpense_v2_budget';
const CURRENCY_KEY = 'xpense_v2_currency';

/** All supported expense categories */
const CATEGORIES = [
  'Housing','Food','Transport','Health',
  'Entertainment','Shopping','Utilities','Education','Travel','Other'
];

/** Emoji map for each category */
const EMOJI = {
  Housing:'🏠', Food:'🍔', Transport:'🚗', Health:'💊',
  Entertainment:'🎬', Shopping:'🛍️', Utilities:'⚡',
  Education:'📚', Travel:'✈️', Other:'📦',
};

/** Chart.js colour for each category */
const CAT_COLORS = {
  Housing      : '#a78bfa',
  Food         : '#fb923c',
  Transport    : '#60a5fa',
  Health       : '#34d399',
  Entertainment: '#f472b6',
  Shopping     : '#fbbf24',
  Utilities    : '#818cf8',
  Education    : '#2dd4bf',
  Travel       : '#f87171',
  Other        : '#a1a1aa',
};

/** Reactive app state */
const state = {
  expenses: [],   // { id, name, category, amount, date, notes, created }
  budget  : 0,
  currency: '$',
};

/** Chart.js instances (kept so we can destroy & recreate) */
let pieChartInst = null;
let barChartInst = null;

/* ═══════════════════════════════════════════════════
   2. LOCALSTORAGE HELPERS
═══════════════════════════════════════════════════ */

/** Load persisted data into state */
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    state.expenses = raw ? JSON.parse(raw) : [];
  } catch { state.expenses = []; }

  state.budget   = parseFloat(localStorage.getItem(BUDGET_KEY))  || 0;
  state.currency = localStorage.getItem(CURRENCY_KEY) || '$';
}

/** Persist expenses array */
function saveExpenses() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.expenses));
}

/** Persist budget */
function saveBudget() {
  localStorage.setItem(BUDGET_KEY, state.budget);
}

/** Persist selected currency */
function saveCurrency() {
  localStorage.setItem(CURRENCY_KEY, state.currency);
}

/* ═══════════════════════════════════════════════════
   3. UTILITY HELPERS
═══════════════════════════════════════════════════ */

/** Generate a short unique ID */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/** Format a number as currency string */
function fmt(amount) {
  return `${state.currency}${Number(amount).toFixed(2)}`;
}

/** Escape HTML special chars to prevent XSS */
function escHtml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Show a transient toast notification */
function toast(msg, icon = '✓') {
  const el  = document.getElementById('toast');
  document.getElementById('toastMsg').textContent  = msg;
  document.getElementById('toastIcon').textContent = icon;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 2800);
}

/** Return the value of the month filter input ('YYYY-MM' or '') */
function getFilter() {
  return document.getElementById('monthFilter').value || '';
}

/** Return expenses filtered by the selected month */
function filteredExpenses() {
  const f = getFilter();
  if (!f) return state.expenses;
  return state.expenses.filter(e => e.date && e.date.startsWith(f));
}

/** Count unique dates in an expense list */
function uniqueDays(list) {
  return new Set(list.map(e => e.date)).size;
}

/* ═══════════════════════════════════════════════════
   4. EXPENSE CRUD
═══════════════════════════════════════════════════ */

/**
 * Create and prepend a new expense object.
 * @param {{ name, category, amount, date, notes }} data
 * @returns {object} The new expense
 */
function addExpense(data) {
  const expense = {
    id      : uid(),
    name    : data.name.trim(),
    category: data.category || 'Other',
    amount  : parseFloat(data.amount) || 0,
    date    : data.date || new Date().toISOString().slice(0, 10),
    notes   : (data.notes || '').trim(),
    created : Date.now(),
  };
  state.expenses.unshift(expense);  // newest first
  saveExpenses();
  return expense;
}

/**
 * Remove an expense by ID.
 * @param {string} id
 */
function deleteExpense(id) {
  state.expenses = state.expenses.filter(e => e.id !== id);
  saveExpenses();
}

/**
 * Update a single field on an expense (supports inline editing).
 * @param {string} id
 * @param {string} field
 * @param {*}      value
 */
function updateExpense(id, field, value) {
  const exp = state.expenses.find(e => e.id === id);
  if (!exp) return;
  exp[field] = field === 'amount' ? parseFloat(value) || 0 : value;
  saveExpenses();
}

/* ═══════════════════════════════════════════════════
   5. TABLE RENDERING
═══════════════════════════════════════════════════ */

/** Re-render the entire expense table body */
function renderTable() {
  const tbody = document.getElementById('expenseBody');
  const tfoot = document.getElementById('expenseFoot');
  const empty = document.getElementById('emptyState');
  const count = document.getElementById('expenseCount');
  const list  = filteredExpenses();

  tbody.innerHTML = '';

  if (list.length === 0) {
    empty.style.display = 'flex';
    tfoot.classList.add('hidden');
    count.textContent = '0 entries';
    return;
  }

  empty.style.display = 'none';
  tfoot.classList.remove('hidden');
  count.textContent = `${list.length} entr${list.length === 1 ? 'y' : 'ies'}`;

  list.forEach(exp => {
    const tr = document.createElement('tr');
    tr.className  = 'expense-row';
    tr.dataset.id = exp.id;

    tr.innerHTML = `
      <td>
        <input class="inline-edit" type="text" value="${escHtml(exp.name)}"
          aria-label="Expense name" data-field="name" data-id="${exp.id}" />
      </td>
      <td>
        <select class="inline-edit" data-field="category" data-id="${exp.id}"
          aria-label="Category" style="background:transparent;cursor:pointer;">
          ${CATEGORIES.map(c =>
            `<option value="${c}" ${c === exp.category ? 'selected' : ''}>${EMOJI[c]} ${c}</option>`
          ).join('')}
        </select>
      </td>
      <td class="amount-cell">
        <input class="inline-edit mono" type="number" value="${exp.amount}"
          min="0" step="0.01" aria-label="Amount"
          data-field="amount" data-id="${exp.id}" style="width:90px" />
      </td>
      <td>
        <input class="inline-edit" type="date" value="${exp.date}"
          aria-label="Date" data-field="date" data-id="${exp.id}" style="width:130px" />
      </td>
      <td class="hidden md:table-cell">
        <input class="inline-edit" type="text" value="${escHtml(exp.notes)}"
          placeholder="—" aria-label="Notes"
          data-field="notes" data-id="${exp.id}" />
      </td>
      <td>
        <button class="btn-delete" data-del="${exp.id}" aria-label="Delete expense">
          <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Footer total
  const total = list.reduce((s, e) => s + e.amount, 0);
  document.getElementById('footTotal').textContent = fmt(total);
}

/* ═══════════════════════════════════════════════════
   6. CATEGORY CARDS
═══════════════════════════════════════════════════ */

/** Render the category breakdown grid below the table */
function renderCategoryCards() {
  const grid   = document.getElementById('categoryGrid');
  const list   = filteredExpenses();
  const totals = {};
  const grandT = list.reduce((s, e) => s + e.amount, 0);

  list.forEach(e => {
    const c = e.category || 'Other';
    totals[c] = (totals[c] || 0) + e.amount;
  });

  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);

  if (sorted.length === 0) {
    grid.innerHTML = `<p class="col-span-full text-xs font-mono text-gray-600">No data yet.</p>`;
    return;
  }

  grid.innerHTML = sorted.map(([cat, amt]) => {
    const pct = grandT ? Math.round((amt / grandT) * 100) : 0;
    return `
      <div class="cat-card">
        <div class="flex items-center justify-between mb-1">
          <span class="text-sm">${EMOJI[cat] || '📦'} ${cat}</span>
          <span class="text-xs font-mono text-gray-400">${pct}%</span>
        </div>
        <p class="text-base font-display font-600 text-white">${fmt(amt)}</p>
        <div style="background:rgba(255,255,255,.05);height:3px;border-radius:9999px;margin-top:.5rem;">
          <div class="cat-bar-fill bar-${cat}" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  }).join('');
}

/* ═══════════════════════════════════════════════════
   7. DASHBOARD CARDS & BUDGET BAR
═══════════════════════════════════════════════════ */

/** Update all summary cards, the budget bar, and the daily average strip */
function updateDashboard() {
  const list   = filteredExpenses();
  const total  = list.reduce((s, e) => s + e.amount, 0);
  const budget = state.budget;

  // ── Summary cards ──
  document.getElementById('cardTotalSpent').textContent  = fmt(total);
  document.getElementById('cardNumExpenses').textContent = list.length;

  if (budget > 0) {
    const left = budget - total;
    const card = document.getElementById('cardBudgetLeft');
    card.textContent  = fmt(Math.abs(left));
    card.style.color  = left < 0 ? '#f87171' : '#34d399';
  } else {
    document.getElementById('cardBudgetLeft').textContent = '—';
    document.getElementById('cardBudgetLeft').style.color = '';
  }

  if (list.length > 0) {
    const maxE = list.reduce((a, b) => b.amount > a.amount ? b : a, list[0]);
    document.getElementById('cardHighest').textContent     = fmt(maxE.amount);
    document.getElementById('cardHighestName').textContent = maxE.name || '—';
  } else {
    document.getElementById('cardHighest').textContent     = fmt(0);
    document.getElementById('cardHighestName').textContent = '—';
  }

  // ── Budget bar ──
  const pct = budget > 0 ? Math.min((total / budget) * 100, 100) : 0;
  const bar  = document.getElementById('budgetBar');
  bar.style.width = `${pct}%`;
  bar.classList.toggle('over-budget', budget > 0 && total > budget);

  document.getElementById('budgetPercent').textContent =
    budget > 0 ? `${Math.round(pct)}%` : '—';
  document.getElementById('budgetSpentLabel').textContent =
    `${fmt(total)} spent`;
  document.getElementById('budgetRemainingLabel').textContent =
    budget > 0 ? `${fmt(Math.max(budget - total, 0))} remaining` : 'Set a budget';

  // ── Currency symbol on budget row ──
  document.getElementById('budgetCurrencySymbol').textContent = state.currency;

  // ── Daily average strip ──
  const days = uniqueDays(list);
  const avg  = days > 0 ? total / days : 0;
  document.getElementById('dailyAvg').textContent        = fmt(avg);
  document.getElementById('projectedMonthly').textContent = fmt(avg * 30);
  document.getElementById('activeDays').textContent       = days;
}

/* ═══════════════════════════════════════════════════
   8. CHARTS
═══════════════════════════════════════════════════ */

// Apply dark-theme defaults to all Chart.js instances
Chart.defaults.color       = '#52525b';
Chart.defaults.borderColor = 'rgba(255,255,255,0.05)';
Chart.defaults.font.family = "'DM Mono', monospace";

/** Build or rebuild the category doughnut chart */
function buildPieChart(pieData) {
  const ctx   = document.getElementById('pieChart');
  const empty = document.getElementById('pieEmpty');

  if (pieChartInst) { pieChartInst.destroy(); pieChartInst = null; }

  if (!pieData || pieData.labels.length === 0) {
    empty.style.display = 'flex';
    ctx.style.display   = 'none';
    return;
  }

  empty.style.display = 'none';
  ctx.style.display   = 'block';

  pieChartInst = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels  : pieData.labels,
      datasets: [{
        data               : pieData.values,
        backgroundColor    : pieData.labels.map(l => CAT_COLORS[l] || '#a1a1aa'),
        borderColor        : '#0a0a0f',
        borderWidth        : 3,
        hoverBorderWidth   : 4,
        hoverOffset        : 6,
      }]
    },
    options: {
      cutout  : '68%',
      responsive: true,
      maintainAspectRatio: false,
      plugins : {
        legend: {
          position: 'right',
          labels  : {
            boxWidth  : 10,
            boxHeight : 10,
            padding   : 12,
            font      : { size: 11 },
            color     : '#71717a',
          }
        },
        tooltip: {
          backgroundColor: '#16161f',
          borderColor    : 'rgba(255,255,255,.08)',
          borderWidth    : 1,
          titleColor     : '#e4e4e7',
          bodyColor      : '#a1a1aa',
          padding        : 10,
          callbacks: {
            label: ctx => `  ${state.currency}${ctx.parsed.toFixed(2)}`
          }
        }
      }
    }
  });
}

/** Build or rebuild the daily spending bar chart */
function buildBarChart(barData) {
  const ctx   = document.getElementById('barChart');
  const empty = document.getElementById('barEmpty');

  if (barChartInst) { barChartInst.destroy(); barChartInst = null; }

  if (!barData || barData.labels.length === 0) {
    empty.style.display = 'flex';
    ctx.style.display   = 'none';
    return;
  }

  empty.style.display = 'none';
  ctx.style.display   = 'block';

  barChartInst = new Chart(ctx, {
    type: 'bar',
    data: {
      labels  : barData.labels,
      datasets: [{
        label              : 'Daily Spending',
        data               : barData.values,
        backgroundColor    : 'rgba(124,58,237,.55)',
        hoverBackgroundColor: '#8b5cf6',
        borderRadius       : 6,
        borderSkipped      : false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales  : {
        x: {
          grid : { display: false },
          ticks: { color: '#3f3f46', font: { size: 10 }, maxRotation: 45 }
        },
        y: {
          grid : { color: 'rgba(255,255,255,.04)' },
          ticks: {
            color: '#3f3f46',
            font : { size: 10 },
            callback: v => `${state.currency}${v}`
          }
        }
      },
      plugins: {
        legend : { display: false },
        tooltip: {
          backgroundColor: '#16161f',
          borderColor    : 'rgba(255,255,255,.08)',
          borderWidth    : 1,
          titleColor     : '#e4e4e7',
          bodyColor      : '#a1a1aa',
          padding        : 10,
          callbacks: {
            label: ctx => `  ${state.currency}${ctx.parsed.y.toFixed(2)}`
          }
        }
      }
    }
  });
}

/**
 * Aggregate expenses into pie & bar datasets.
 * @returns {{ pie: object, bar: object }}
 */
function buildChartData() {
  const list = filteredExpenses();

  // ── Pie: group by category ──
  const catMap = {};
  list.forEach(e => {
    const c = e.category || 'Other';
    catMap[c] = (catMap[c] || 0) + e.amount;
  });
  const pie = {
    labels: Object.keys(catMap),
    values: Object.values(catMap),
  };

  // ── Bar: group by date (latest 20 days) ──
  const dayMap = {};
  list.forEach(e => {
    if (e.date) dayMap[e.date] = (dayMap[e.date] || 0) + e.amount;
  });
  const sortedDays = Object.keys(dayMap).sort();
  const recent     = sortedDays.slice(-20);
  const bar = {
    labels: recent.map(d => {
      const dt = new Date(d + 'T00:00:00');
      return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }),
    values: recent.map(d => dayMap[d]),
  };

  return { pie, bar };
}

/* ═══════════════════════════════════════════════════
   9. EXPORT / CLEAR
═══════════════════════════════════════════════════ */

/** Export visible (filtered) expenses to a CSV file */
function exportCSV() {
  const list = filteredExpenses();
  if (list.length === 0) { toast('No expenses to export', '⚠️'); return; }

  const header = ['Name', 'Category', 'Amount', 'Date', 'Notes'];
  const rows   = list.map(e => [
    `"${e.name.replace(/"/g, '""')}"`,
    e.category,
    e.amount.toFixed(2),
    e.date,
    `"${(e.notes || '').replace(/"/g, '""')}"`
  ].join(','));

  const csv  = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `xpense-${getFilter() || 'all'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV exported successfully', '📥');
}

/** Prompt confirmation then wipe all expenses */
function clearAllData() {
  if (!confirm('Delete ALL expenses? This action cannot be undone.')) return;
  state.expenses = [];
  saveExpenses();
  render();
  toast('All data cleared', '🗑️');
}

/* ═══════════════════════════════════════════════════
   10. MASTER RENDER
═══════════════════════════════════════════════════ */

/** Single entry point — rebuild the entire UI from state */
function render() {
  renderTable();
  renderCategoryCards();
  updateDashboard();

  const { pie, bar } = buildChartData();
  buildPieChart(pie);
  buildBarChart(bar);
}

/* ═══════════════════════════════════════════════════
   11. FORM HELPERS
═══════════════════════════════════════════════════ */

/** Read all add-expense form fields into a plain object */
function readForm() {
  return {
    name    : document.getElementById('expName').value,
    category: document.getElementById('expCategory').value || 'Other',
    amount  : document.getElementById('expAmount').value,
    date    : document.getElementById('expDate').value,
    notes   : document.getElementById('expNotes').value,
  };
}

/** Reset the add-expense form and refocus the name field */
function clearForm() {
  ['expName', 'expCategory', 'expAmount', 'expDate', 'expNotes']
    .forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('expName').focus();
}

/** Validate form data before adding; returns true if valid */
function validateForm(data) {
  if (!data.name) {
    toast('Expense name is required', '⚠️');
    document.getElementById('expName').focus();
    return false;
  }
  if (!data.amount || isNaN(parseFloat(data.amount)) || parseFloat(data.amount) <= 0) {
    toast('Enter a valid amount greater than 0', '⚠️');
    document.getElementById('expAmount').focus();
    return false;
  }
  return true;
}

/** Validate, add, and re-render */
function handleAdd() {
  const data = readForm();
  if (!validateForm(data)) return;
  addExpense(data);
  clearForm();
  render();
  toast(`"${data.name}" added`, '✓');
}

/* ═══════════════════════════════════════════════════
   12. EVENT LISTENERS
═══════════════════════════════════════════════════ */

document.addEventListener('DOMContentLoaded', () => {

  /* ── Restore persisted state ── */
  loadFromStorage();

  /* ── Sync UI with loaded state ── */
  document.getElementById('budgetInput').value    = state.budget || '';
  document.getElementById('currencySelect').value = state.currency;

  // Default month filter to current month
  const now = new Date();
  document.getElementById('monthFilter').value =
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Default date for new expense
  document.getElementById('expDate').value = now.toISOString().slice(0, 10);

  /* ── Initial render ── */
  render();

  /* ─── Add expense ─── */
  document.getElementById('addExpenseBtn')
    .addEventListener('click', handleAdd);

  // Allow Enter key inside the add-expense form
  document.getElementById('addExpenseForm')
    .addEventListener('keydown', e => { if (e.key === 'Enter') handleAdd(); });

  /* ─── Delete expense (event delegation) ─── */
  document.getElementById('expenseBody')
    .addEventListener('click', e => {
      const btn = e.target.closest('[data-del]');
      if (btn) {
        deleteExpense(btn.dataset.del);
        render();
        toast('Expense deleted', '🗑️');
      }
    });

  /* ─── Inline edit (event delegation) ─── */
  document.getElementById('expenseBody')
    .addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.field && el.dataset.id) {
        updateExpense(el.dataset.id, el.dataset.field, el.value);
        render();
      }
    });

  /* ─── Budget ─── */
  document.getElementById('budgetInput')
    .addEventListener('input', e => {
      state.budget = parseFloat(e.target.value) || 0;
      saveBudget();
      updateDashboard();
    });

  /* ─── Currency selector ─── */
  document.getElementById('currencySelect')
    .addEventListener('change', e => {
      state.currency = e.target.value;
      saveCurrency();
      render();
    });

  /* ─── Month filter ─── */
  document.getElementById('monthFilter')
    .addEventListener('change', () => render());

  /* ─── Export CSV ─── */
  document.getElementById('exportCSV')
    .addEventListener('click', exportCSV);

  /* ─── Clear all ─── */
  document.getElementById('clearAll')
    .addEventListener('click', clearAllData);

});