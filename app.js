/* ============================================================
   PROGRESSA — Progress Tracker JS
   ============================================================ */

/* =========== STATE =========== */
const state = {
  tasks: [],
  journals: {},      // key: "YYYY-MM-DD" => { title, content, mood, savedAt }
  tags: [],          // temp tag list for form
  currentTaskEdit: null,
  analyticsCharts: {},
};

/* =========== HELPERS =========== */
const $ = (id) => document.getElementById(id);
const today = () => new Date().toISOString().slice(0, 10);
const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDayName(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

function saveData() {
  localStorage.setItem('progressa_tasks', JSON.stringify(state.tasks));
  localStorage.setItem('progressa_journals', JSON.stringify(state.journals));
}

function loadData() {
  try {
    state.tasks = JSON.parse(localStorage.getItem('progressa_tasks') || '[]');
    state.journals = JSON.parse(localStorage.getItem('progressa_journals') || '{}');
  } catch(e) {
    state.tasks = [];
    state.journals = {};
  }
}

function showToast(msg, type = 'default') {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast ' + type;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

/* =========== CLOCK =========== */
function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  $('clockTime').textContent = `${hh}:${mm}:${ss}`;
  $('clockDate').textContent = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const h = now.getHours();
  const greet = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  const el = $('timeOfDay');
  if (el) el.textContent = greet;
}
setInterval(updateClock, 1000);
updateClock();

/* =========== TAB SWITCHING =========== */
function switchTab(tabId) {
  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  const section = $(`tab-${tabId}`);
  if (section) section.classList.add('active');

  const btn = document.querySelector(`[data-tab="${tabId}"]`);
  if (btn) btn.classList.add('active');

  const titles = { dashboard: 'Dashboard', tasks: 'Task Manager', journal: 'Daily Journal', analytics: 'Analytics' };
  $('topbarTitle').textContent = titles[tabId] || tabId;

  if (tabId === 'analytics') renderAnalytics();
  if (tabId === 'dashboard') renderDashboard();
  if (tabId === 'journal') renderEntriesList();
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

/* =========== SIDEBAR TOGGLE =========== */
$('menuToggle').addEventListener('click', () => {
  $('sidebar').classList.toggle('open');
});

/* =========== TASK TAGS =========== */
function addTag(val) {
  if (!val || state.tags.includes(val)) return;
  state.tags.push(val);
  renderTagList();
}
function removeTag(val) {
  state.tags = state.tags.filter(t => t !== val);
  renderTagList();
}
function renderTagList() {
  const list = $('tagList');
  list.innerHTML = state.tags.map(t => `
    <span class="tag-chip">${t}<button onclick="removeTag('${t}')">×</button></span>
  `).join('');
}

$('tagInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const v = $('tagInput').value.trim();
    if (v) { addTag(v); $('tagInput').value = ''; }
  }
});

/* =========== ADD TASK FORM =========== */
// Set default due date to today
$('taskDueDate').value = today();

// Collapse
$('collapseFormBtn').addEventListener('click', () => {
  const form = $('addTaskForm');
  const btn = $('collapseFormBtn');
  form.classList.toggle('collapsed');
  btn.classList.toggle('collapsed');
});

$('clearFormBtn').addEventListener('click', () => {
  $('taskTitle').value = '';
  $('taskNotes').value = '';
  $('taskDueDate').value = today();
  $('taskDueTime').value = '';
  $('taskCategory').value = 'work';
  $('taskPriority').value = 'medium';
  state.tags = [];
  renderTagList();
});

$('addTaskBtn').addEventListener('click', () => {
  const title = $('taskTitle').value.trim();
  if (!title) { showToast('Please enter a task title!', 'error'); $('taskTitle').focus(); return; }

  const task = {
    id: genId(),
    title,
    category: $('taskCategory').value,
    priority: $('taskPriority').value,
    dueDate: $('taskDueDate').value,
    dueTime: $('taskDueTime').value,
    notes: $('taskNotes').value.trim(),
    tags: [...state.tags],
    done: false,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };

  state.tasks.unshift(task);
  saveData();
  renderTaskList();
  renderDashboard();
  showToast('Task added! ✦', 'success');

  // Reset
  $('taskTitle').value = '';
  $('taskNotes').value = '';
  $('taskDueTime').value = '';
  $('taskDueDate').value = today();
  $('taskPriority').value = 'medium';
  state.tags = [];
  renderTagList();
  $('taskTitle').focus();
});

// Enter key in title field
$('taskTitle').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('addTaskBtn').click();
});

/* =========== TASK RENDERING =========== */
let currentFilter = 'all';
let currentSort = 'newest';
let searchQuery = '';

function getFilteredTasks() {
  let tasks = [...state.tasks];

  // Search
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    tasks = tasks.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.notes && t.notes.toLowerCase().includes(q)) ||
      t.tags.some(tag => tag.toLowerCase().includes(q))
    );
  }

  // Filter
  if (currentFilter === 'pending')   tasks = tasks.filter(t => !t.done);
  if (currentFilter === 'completed') tasks = tasks.filter(t => t.done);
  if (currentFilter === 'high')      tasks = tasks.filter(t => t.priority === 'high');
  if (currentFilter === 'today')     tasks = tasks.filter(t => t.dueDate === today());

  // Sort
  if (currentSort === 'oldest')  tasks.sort((a,b) => a.createdAt.localeCompare(b.createdAt));
  if (currentSort === 'newest')  tasks.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  if (currentSort === 'priority') {
    const p = { high: 0, medium: 1, low: 2 };
    tasks.sort((a,b) => p[a.priority] - p[b.priority]);
  }
  if (currentSort === 'duedate') {
    tasks.sort((a,b) => {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }
  return tasks;
}

function renderTaskList() {
  const tasks = getFilteredTasks();
  const list = $('taskList');
  if (!tasks.length) {
    list.innerHTML = `<div class="empty-state-big"><div class="empty-icon">◻</div><p>No tasks found.</p></div>`;
    return;
  }

  list.innerHTML = tasks.map(t => {
    const isOverdue = t.dueDate && !t.done && t.dueDate < today();
    const dueLabel = t.dueDate ? `${getDayName(t.dueDate)}, ${formatDate(t.dueDate)}` : '';
    const timeLabel = t.dueTime ? ` at ${t.dueTime}` : '';
    const catEmojis = { work:'💼', personal:'🌱', health:'💪', learning:'📚', creative:'🎨', other:'✦' };
    return `
      <div class="task-item priority-${t.priority} ${t.done ? 'done' : ''}" onclick="openTaskModal('${t.id}')">
        <div class="task-check" onclick="toggleTask(event,'${t.id}')">${t.done ? '✓' : ''}</div>
        <div class="task-body">
          <div class="task-name">${t.title}</div>
          <div class="task-meta">
            <span class="meta-badge badge-cat">${catEmojis[t.category] || '✦'} ${t.category}</span>
            <span class="meta-badge badge-priority-${t.priority}">${t.priority}</span>
            ${t.notes ? `<span>📝 has notes</span>` : ''}
          </div>
          ${t.tags.length ? `<div class="task-tags">${t.tags.map(tag=>`<span class="task-tag">#${tag}</span>`).join('')}</div>` : ''}
        </div>
        <div class="task-due">
          ${dueLabel ? `<span class="${isOverdue ? 'overdue' : ''}">${dueLabel}${timeLabel}</span>` : ''}
          ${isOverdue ? `<span class="overdue">⚠ Overdue</span>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function toggleTask(e, id) {
  e.stopPropagation();
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  task.done = !task.done;
  task.completedAt = task.done ? new Date().toISOString() : null;
  saveData();
  renderTaskList();
  renderDashboard();
  showToast(task.done ? 'Task completed! 🎉' : 'Marked as pending', task.done ? 'success' : 'default');
}

// Filter pills
document.querySelectorAll('.filter-pills .pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.filter-pills .pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    currentFilter = pill.dataset.filter;
    renderTaskList();
  });
});

// Sort
$('sortTasks').addEventListener('change', e => {
  currentSort = e.target.value;
  renderTaskList();
});

// Search
$('searchTasks').addEventListener('input', e => {
  searchQuery = e.target.value;
  renderTaskList();
});

/* =========== TASK MODAL =========== */
function openTaskModal(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  state.currentTaskEdit = id;

  $('modalTitle').textContent = 'Edit Task';
  const catEmojis = { work:'💼', personal:'🌱', health:'💪', learning:'📚', creative:'🎨', other:'✦' };

  $('modalBody').innerHTML = `
    <div class="modal-field">
      <label>Title</label>
      <input type="text" id="editTitle" value="${task.title}" />
    </div>
    <div class="modal-row">
      <div class="modal-field">
        <label>Category</label>
        <select id="editCat">
          ${['work','personal','health','learning','creative','other'].map(c =>
            `<option value="${c}" ${task.category===c?'selected':''}>${catEmojis[c]} ${c}</option>`
          ).join('')}
        </select>
      </div>
      <div class="modal-field">
        <label>Priority</label>
        <select id="editPriority">
          <option value="low" ${task.priority==='low'?'selected':''}>🟢 Low</option>
          <option value="medium" ${task.priority==='medium'?'selected':''}>🟡 Medium</option>
          <option value="high" ${task.priority==='high'?'selected':''}>🔴 High</option>
        </select>
      </div>
    </div>
    <div class="modal-row">
      <div class="modal-field">
        <label>Due Date</label>
        <input type="date" id="editDueDate" value="${task.dueDate || ''}" />
      </div>
      <div class="modal-field">
        <label>Due Time</label>
        <input type="time" id="editDueTime" value="${task.dueTime || ''}" />
      </div>
    </div>
    <div class="modal-field">
      <label>Notes</label>
      <textarea id="editNotes" rows="3">${task.notes || ''}</textarea>
    </div>
    <div class="modal-field">
      <label>Tags (comma separated)</label>
      <input type="text" id="editTags" value="${task.tags.join(', ')}" />
    </div>
    <div class="modal-field">
      <label>Status</label>
      <select id="editStatus">
        <option value="0" ${!task.done?'selected':''}>⏳ Pending</option>
        <option value="1" ${task.done?'selected':''}>✅ Completed</option>
      </select>
    </div>
    ${task.createdAt ? `<p style="font-size:12px;color:var(--text3);margin-top:8px;">Created: ${new Date(task.createdAt).toLocaleString()}</p>` : ''}
  `;

  $('taskModal').classList.add('open');
}

$('closeModal').addEventListener('click', () => $('taskModal').classList.remove('open'));
$('taskModal').addEventListener('click', e => { if (e.target === $('taskModal')) $('taskModal').classList.remove('open'); });

$('modalSaveBtn').addEventListener('click', () => {
  const id = state.currentTaskEdit;
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;

  task.title     = $('editTitle').value.trim() || task.title;
  task.category  = $('editCat').value;
  task.priority  = $('editPriority').value;
  task.dueDate   = $('editDueDate').value;
  task.dueTime   = $('editDueTime').value;
  task.notes     = $('editNotes').value.trim();
  task.tags      = $('editTags').value.split(',').map(t=>t.trim()).filter(Boolean);
  const newDone  = $('editStatus').value === '1';
  if (newDone !== task.done) {
    task.done = newDone;
    task.completedAt = newDone ? new Date().toISOString() : null;
  }

  saveData();
  renderTaskList();
  renderDashboard();
  $('taskModal').classList.remove('open');
  showToast('Task updated!', 'success');
});

$('modalDeleteBtn').addEventListener('click', () => {
  const id = state.currentTaskEdit;
  state.tasks = state.tasks.filter(t => t.id !== id);
  saveData();
  renderTaskList();
  renderDashboard();
  $('taskModal').classList.remove('open');
  showToast('Task deleted', 'default');
});

/* =========== DASHBOARD =========== */
function renderDashboard() {
  const allTasks = state.tasks;
  const done = allTasks.filter(t => t.done);
  const pending = allTasks.filter(t => !t.done);
  const todayTasks = allTasks.filter(t => t.dueDate === today());
  const pct = allTasks.length ? Math.round((done.length / allTasks.length) * 100) : 0;

  $('totalTasks').textContent = allTasks.length;
  $('completedTasks').textContent = done.length;
  $('pendingTasks').textContent = pending.length;

  // streak (simple: consecutive days with any completed task)
  const streak = calcStreak();
  $('streakCount').textContent = streak;

  // progress bars
  const max = Math.max(allTasks.length, 1);
  $('totalFill').style.width = '100%';
  $('doneFill').style.width = `${(done.length / max) * 100}%`;
  $('pendingFill').style.width = `${(pending.length / max) * 100}%`;
  $('streakFill').style.width = `${Math.min(streak * 10, 100)}%`;

  // Today tasks preview
  const list = $('todayPreviewList');
  if (!todayTasks.length) {
    list.innerHTML = '<li class="empty-state">No tasks due today. Add some!</li>';
  } else {
    list.innerHTML = todayTasks.slice(0, 6).map(t => `
      <li class="task-preview-item ${t.done ? 'done' : ''}">
        <div class="check-mini" onclick="toggleTask(event,'${t.id}')">${t.done ? '✓' : ''}</div>
        ${t.title}
      </li>
    `).join('');
  }

  // Ring chart
  $('ringPercent').textContent = pct + '%';
  renderRingChart(pct);

  // Journal preview
  const j = state.journals[today()];
  const preview = j ? (j.title ? `<strong>${j.title}</strong><br>` : '') + stripHtml(j.content).slice(0, 120) + '...' : 'No entry yet for today.';
  $('journalPreview').innerHTML = preview;
}

function calcStreak() {
  let streak = 0;
  let date = new Date();
  while (true) {
    const key = date.toISOString().slice(0, 10);
    const hasDone = state.tasks.some(t => t.done && t.completedAt && t.completedAt.slice(0, 10) === key);
    if (!hasDone) break;
    streak++;
    date.setDate(date.getDate() - 1);
    if (streak > 365) break;
  }
  return streak;
}

function stripHtml(html) {
  const d = document.createElement('div');
  d.innerHTML = html || '';
  return d.textContent || '';
}

/* Ring chart */
let dashRingInst = null;
function renderRingChart(pct) {
  const ctx = $('dashRingChart').getContext('2d');
  if (dashRingInst) dashRingInst.destroy();
  dashRingInst = new Chart(ctx, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [pct, 100 - pct],
        backgroundColor: ['#d4f560', '#1c1e27'],
        borderWidth: 0,
      }]
    },
    options: {
      cutout: '78%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { duration: 800, easing: 'easeInOutQuart' },
    }
  });
}

/* =========== JOURNAL =========== */
let currentJournalDate = today();
let selectedMood = '';

// Set initial journal date
$('journalDate').value = today();

$('journalDate').addEventListener('change', e => {
  currentJournalDate = e.target.value;
  loadJournalEntry(currentJournalDate);
});

$('journalPrevDay').addEventListener('click', () => {
  const d = new Date(currentJournalDate + 'T00:00:00');
  d.setDate(d.getDate() - 1);
  currentJournalDate = d.toISOString().slice(0, 10);
  $('journalDate').value = currentJournalDate;
  loadJournalEntry(currentJournalDate);
});

$('journalNextDay').addEventListener('click', () => {
  const d = new Date(currentJournalDate + 'T00:00:00');
  d.setDate(d.getDate() + 1);
  currentJournalDate = d.toISOString().slice(0, 10);
  $('journalDate').value = currentJournalDate;
  loadJournalEntry(currentJournalDate);
});

// Mood buttons
document.querySelectorAll('.mood-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedMood = btn.dataset.mood;
  });
});

// Toolbar
document.querySelectorAll('.toolbar-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const cmd = btn.dataset.cmd;
    document.execCommand(cmd, false, null);
    $('journalEditor').focus();
  });
});
$('fontSizeSelect').addEventListener('change', e => {
  document.execCommand('fontSize', false, e.target.value);
  $('journalEditor').focus();
});

// Word count
$('journalEditor').addEventListener('input', () => {
  const text = stripHtml($('journalEditor').innerHTML).trim();
  const words = text ? text.split(/\s+/).length : 0;
  $('wordCount').textContent = `${words} word${words !== 1 ? 's' : ''}`;
});

function loadJournalEntry(dateStr) {
  const entry = state.journals[dateStr];
  $('journalTitle').value = entry ? entry.title || '' : '';
  $('journalEditor').innerHTML = entry ? entry.content || '' : '';
  selectedMood = entry ? entry.mood || '' : '';
  document.querySelectorAll('.mood-btn').forEach(b => {
    b.classList.toggle('selected', b.dataset.mood === selectedMood);
  });
  const text = stripHtml($('journalEditor').innerHTML).trim();
  const words = text ? text.split(/\s+/).length : 0;
  $('wordCount').textContent = `${words} word${words !== 1 ? 's' : ''}`;
}

$('saveJournalBtn').addEventListener('click', () => {
  const content = $('journalEditor').innerHTML.trim();
  if (!content || content === '<br>') { showToast('Nothing to save!', 'error'); return; }

  state.journals[currentJournalDate] = {
    title: $('journalTitle').value.trim(),
    content,
    mood: selectedMood,
    savedAt: new Date().toISOString(),
  };
  saveData();
  renderEntriesList();
  renderDashboard();
  showToast('Journal saved ◈', 'success');
});

$('clearJournalBtn').addEventListener('click', () => {
  $('journalEditor').innerHTML = '';
  $('journalTitle').value = '';
  $('wordCount').textContent = '0 words';
  selectedMood = '';
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.remove('selected'));
});

function renderEntriesList() {
  const list = $('entriesList');
  const keys = Object.keys(state.journals).sort((a,b) => b.localeCompare(a));

  // Update month filter
  const monthFilter = $('journalMonthFilter');
  const months = [...new Set(keys.map(k => k.slice(0, 7)))];
  const selectedMonth = monthFilter.value;
  monthFilter.innerHTML = `<option value="all">All months</option>` +
    months.map(m => `<option value="${m}" ${m===selectedMonth?'selected':''}>${new Date(m+'-01').toLocaleDateString('en-US',{month:'long',year:'numeric'})}</option>`).join('');

  let filtered = keys;
  if (monthFilter.value !== 'all') {
    filtered = keys.filter(k => k.startsWith(monthFilter.value));
  }

  if (!filtered.length) {
    list.innerHTML = '<div class="empty-state">No journal entries yet.</div>';
    return;
  }

  const moodMap = { amazing:'🤩', good:'😊', okay:'😐', bad:'😔', terrible:'😣' };
  list.innerHTML = filtered.map(k => {
    const e = state.journals[k];
    const d = new Date(k + 'T00:00:00');
    const day  = d.getDate();
    const mon  = d.toLocaleDateString('en-US', { month: 'short' });
    const snippet = stripHtml(e.content).slice(0, 80);
    return `
      <div class="entry-item" onclick="loadEntryInEditor('${k}')">
        <div class="entry-date-badge">
          <div class="entry-date-day">${day}</div>
          <div class="entry-date-month">${mon}</div>
        </div>
        <div class="entry-content">
          <div class="entry-title">${e.title || 'Untitled Entry'}</div>
          <div class="entry-snippet">${snippet || '...'}</div>
        </div>
        <div class="entry-mood">${moodMap[e.mood] || '✦'}</div>
      </div>
    `;
  }).join('');
}

$('journalMonthFilter').addEventListener('change', renderEntriesList);

function loadEntryInEditor(dateStr) {
  currentJournalDate = dateStr;
  $('journalDate').value = dateStr;
  loadJournalEntry(dateStr);
  // Scroll to editor
  $('journalEditor').scrollIntoView({ behavior: 'smooth', block: 'center' });
  switchTab('journal');
}

/* =========== ANALYTICS =========== */
function renderAnalytics() {
  const to   = $('analyticsTo').value || today();
  const fromD = new Date(to + 'T00:00:00');
  fromD.setDate(fromD.getDate() - 13);
  const from = $('analyticsFrom').value || fromD.toISOString().slice(0, 10);

  renderBarChart(from, to);
  renderPieChart(from, to);
  renderLineChart(from, to);
  renderDoughnutChart(from, to);
  renderMoodChart(from, to);
  renderHeatmap();
}

function getDaysInRange(from, to) {
  const days = [];
  const cur = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  while (cur <= end) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

function getTasksForDate(dateStr) {
  return state.tasks.filter(t => t.dueDate === dateStr);
}
function getCompletedForDate(dateStr) {
  return state.tasks.filter(t => t.dueDate === dateStr && t.done);
}

const chartDefaults = {
  responsive: true,
  maintainAspectRatio: true,
  plugins: { legend: { labels: { color: '#8890a8', font: { family: 'DM Sans', size: 12 } } } },
  scales: {}
};
const axisStyle = {
  ticks: { color: '#555c72' },
  grid: { color: '#2a2d3a' }
};

function destroyChart(key) {
  if (state.analyticsCharts[key]) {
    state.analyticsCharts[key].destroy();
    delete state.analyticsCharts[key];
  }
}

function renderBarChart(from, to) {
  destroyChart('bar');
  const days = getDaysInRange(from, to);
  const labels = days.map(d => getDayName(d) + ' ' + d.slice(8));
  const totals = days.map(d => getTasksForDate(d).length);
  const done   = days.map(d => getCompletedForDate(d).length);

  state.analyticsCharts.bar = new Chart($('barChart').getContext('2d'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Total', data: totals, backgroundColor: 'rgba(95,111,255,0.5)', borderRadius: 6, borderWidth: 0 },
        { label: 'Done',  data: done,   backgroundColor: 'rgba(212,245,96,0.75)', borderRadius: 6, borderWidth: 0 },
      ]
    },
    options: { ...chartDefaults, scales: { x: axisStyle, y: { ...axisStyle, beginAtZero: true } } }
  });
}

function renderPieChart(from, to) {
  destroyChart('pie');
  const catCount = {};
  state.tasks
    .filter(t => t.dueDate >= from && t.dueDate <= to)
    .forEach(t => { catCount[t.category] = (catCount[t.category] || 0) + 1; });

  const cats = Object.keys(catCount);
  const colors = ['#d4f560','#5f6fff','#ff6b6b','#ffb347','#60a5fa','#f472b6'];

  state.analyticsCharts.pie = new Chart($('pieChart').getContext('2d'), {
    type: 'pie',
    data: {
      labels: cats,
      datasets: [{ data: cats.map(c => catCount[c]), backgroundColor: colors, borderWidth: 0 }]
    },
    options: { ...chartDefaults }
  });
}

function renderLineChart(from, to) {
  destroyChart('line');
  const days = getDaysInRange(from, to);
  const labels = days.map(d => d.slice(5));
  let cumulative = 0;
  const data = days.map(d => {
    cumulative += getCompletedForDate(d).length;
    return cumulative;
  });

  state.analyticsCharts.line = new Chart($('lineChart').getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Cumulative Completions',
        data,
        borderColor: '#d4f560',
        backgroundColor: 'rgba(212,245,96,0.08)',
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: '#d4f560',
      }]
    },
    options: { ...chartDefaults, scales: { x: axisStyle, y: { ...axisStyle, beginAtZero: true } } }
  });
}

function renderDoughnutChart(from, to) {
  destroyChart('doughnut');
  const tasks = state.tasks.filter(t => t.dueDate >= from && t.dueDate <= to);
  const counts = {
    high: tasks.filter(t => t.priority === 'high').length,
    medium: tasks.filter(t => t.priority === 'medium').length,
    low: tasks.filter(t => t.priority === 'low').length,
  };

  state.analyticsCharts.doughnut = new Chart($('doughnutChart').getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['High', 'Medium', 'Low'],
      datasets: [{
        data: [counts.high, counts.medium, counts.low],
        backgroundColor: ['#f87171', '#fb923c', '#4ade80'],
        borderWidth: 0,
      }]
    },
    options: { ...chartDefaults, cutout: '60%' }
  });
}

function renderMoodChart(from, to) {
  destroyChart('mood');
  const days = getDaysInRange(from, to);
  const moodScore = { amazing: 5, good: 4, okay: 3, bad: 2, terrible: 1 };
  const labels = days.map(d => d.slice(5));
  const data = days.map(d => {
    const j = state.journals[d];
    return j && j.mood ? moodScore[j.mood] || null : null;
  });

  state.analyticsCharts.mood = new Chart($('moodChart').getContext('2d'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Mood Score',
        data,
        borderColor: '#f472b6',
        backgroundColor: 'rgba(244,114,182,0.08)',
        fill: true,
        tension: 0.4,
        pointRadius: 5,
        pointBackgroundColor: '#f472b6',
        spanGaps: true,
      }]
    },
    options: {
      ...chartDefaults,
      scales: {
        x: axisStyle,
        y: { ...axisStyle, min: 1, max: 5, ticks: { ...axisStyle.ticks, callback: v => ['','😣','😔','😐','😊','🤩'][v] } }
      }
    }
  });
}

function renderHeatmap() {
  const wrap = $('heatmapWrap');
  // Build 52 weeks
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 364);

  // Group tasks by date
  const byDate = {};
  state.tasks.forEach(t => {
    if (t.done && t.completedAt) {
      const d = t.completedAt.slice(0, 10);
      byDate[d] = (byDate[d] || 0) + 1;
    }
  });

  const weeks = [];
  let cur = new Date(start);
  let week = [];

  // Pad start
  for (let i = 0; i < cur.getDay(); i++) week.push(null);

  while (cur <= end) {
    week.push(new Date(cur));
    if (week.length === 7) { weeks.push(week); week = []; }
    cur.setDate(cur.getDate() + 1);
  }
  if (week.length) weeks.push(week);

  wrap.innerHTML = `
    <div class="heatmap-grid">
      ${weeks.map(w => `
        <div class="heatmap-col">
          ${w.map(d => d === null ? '<div class="heatmap-cell" data-count="0"></div>' : (() => {
            const k = d.toISOString().slice(0, 10);
            const cnt = Math.min(byDate[k] || 0, 4);
            return `<div class="heatmap-cell" data-count="${cnt}" title="${k}: ${byDate[k]||0} completions"></div>`;
          })()).join('')}
        </div>
      `).join('')}
    </div>
  `;
}

// Analytics date range controls
$('applyRangeBtn').addEventListener('click', renderAnalytics);
document.querySelectorAll('[data-range]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-range]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const days = parseInt(btn.dataset.range);
    const to = today();
    const fromD = new Date(to + 'T00:00:00');
    fromD.setDate(fromD.getDate() - (days - 1));
    $('analyticsFrom').value = fromD.toISOString().slice(0, 10);
    $('analyticsTo').value = to;
    renderAnalytics();
  });
});

// Set default analytics range
(function() {
  const to = today();
  const fromD = new Date(to + 'T00:00:00');
  fromD.setDate(fromD.getDate() - 13);
  $('analyticsFrom').value = fromD.toISOString().slice(0, 10);
  $('analyticsTo').value = to;
})();

/* =========== DAY COMPARISON =========== */
$('compareBtn').addEventListener('click', () => {
  const a = $('compareA').value;
  const b = $('compareB').value;
  if (!a || !b) { showToast('Select both dates!', 'error'); return; }

  const tasksA = getTasksForDate(a);
  const doneA  = getCompletedForDate(a).length;
  const tasksB = getTasksForDate(b);
  const doneB  = getCompletedForDate(b).length;

  const pctA = tasksA.length ? Math.round((doneA / tasksA.length) * 100) : 0;
  const pctB = tasksB.length ? Math.round((doneB / tasksB.length) * 100) : 0;
  const pctDiff = pctB - pctA;

  const jA = state.journals[a];
  const jB = state.journals[b];
  const moodScore = { amazing:5, good:4, okay:3, bad:2, terrible:1 };
  const mA = jA ? moodScore[jA.mood] || 0 : 0;
  const mB = jB ? moodScore[jB.mood] || 0 : 0;
  const mDiff = mB - mA;

  const improvDir = (diff) => diff > 0 ? `<span class="improve up">▲ +${diff}% improved</span>` :
                                diff < 0 ? `<span class="improve down">▼ ${diff}% declined</span>` :
                                `<span class="improve neutral">— No change</span>`;

  $('compareResult').innerHTML = `
    <div class="compare-block">
      <div class="label">Tasks Completed</div>
      <div class="val">${doneA} → ${doneB}</div>
      ${improvDir(doneB - doneA)}
    </div>
    <div class="compare-block">
      <div class="label">Completion %</div>
      <div class="val">${pctA}% → ${pctB}%</div>
      ${improvDir(pctDiff)}
    </div>
    <div class="compare-block">
      <div class="label">Mood Score</div>
      <div class="val">${mA || '—'} → ${mB || '—'}</div>
      ${mA && mB ? improvDir(mDiff) : '<span class="improve neutral">— No mood data</span>'}
    </div>
  `;
});

/* =========== VIEW DATE FILTER (topbar) =========== */
$('viewDate').value = today();
$('viewDate').addEventListener('change', e => {
  // Switch to tasks filtered for that date
  currentFilter = 'today';
  const d = e.target.value;
  // Temporarily show tasks for that date
  const backup = state.tasks.map(t => t.dueDate);
  // Just update filter to show all tasks on selected date by setting up search
  document.querySelectorAll('.filter-pills .pill').forEach(p => p.classList.remove('active'));
  // Custom: filter tasks by selected date
  currentFilter = '_custom_date_' + d;

  // We need to handle this custom filter
  renderTaskListForDate(d);
  switchTab('tasks');
});

function renderTaskListForDate(dateStr) {
  let tasks = state.tasks.filter(t => t.dueDate === dateStr);
  const list = $('taskList');
  if (!tasks.length) {
    list.innerHTML = `<div class="empty-state-big"><div class="empty-icon">◻</div><p>No tasks for ${formatDate(dateStr)}.</p></div>`;
    return;
  }

  const catEmojis = { work:'💼', personal:'🌱', health:'💪', learning:'📚', creative:'🎨', other:'✦' };
  list.innerHTML = tasks.map(t => {
    const isOverdue = t.dueDate && !t.done && t.dueDate < today();
    return `
      <div class="task-item priority-${t.priority} ${t.done ? 'done' : ''}" onclick="openTaskModal('${t.id}')">
        <div class="task-check" onclick="toggleTask(event,'${t.id}')">${t.done ? '✓' : ''}</div>
        <div class="task-body">
          <div class="task-name">${t.title}</div>
          <div class="task-meta">
            <span class="meta-badge badge-cat">${catEmojis[t.category] || '✦'} ${t.category}</span>
            <span class="meta-badge badge-priority-${t.priority}">${t.priority}</span>
          </div>
          ${t.tags.length ? `<div class="task-tags">${t.tags.map(tag=>`<span class="task-tag">#${tag}</span>`).join('')}</div>` : ''}
        </div>
        <div class="task-due">
          ${isOverdue ? `<span class="overdue">⚠ Overdue</span>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

/* =========== INIT =========== */
loadData();
renderDashboard();
renderTaskList();
loadJournalEntry(today());
renderEntriesList();

// Default compare dates
(function() {
  const y = new Date(); y.setDate(y.getDate() - 1);
  $('compareA').value = y.toISOString().slice(0, 10);
  $('compareB').value = today();
})();
