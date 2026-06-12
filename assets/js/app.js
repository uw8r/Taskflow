/* ── Taskflow — App JS ─────────────────────────────────────── */

const API_AUTH  = 'api/auth.php';
const API_TODOS = 'api/todos.php';

// ── State ──────────────────────────────────────────────────────
let currentUser    = null;
let allTasks       = [];
let currentFilter  = 'all';
let currentPriority = '';
let searchQuery    = '';
let editingId      = null;

// ── DOM helpers ────────────────────────────────────────────────
const $  = id => document.getElementById(id);
const qs = s  => document.querySelector(s);

// ── Theme Management ──────────────────────────────────────────
function initTheme() {
    const savedTheme = localStorage.getItem('taskflow-theme') || 'dark';
    setTheme(savedTheme);
}

function setTheme(theme) {
    const isDark = theme === 'dark';
    document.body.classList.toggle('light-theme', !isDark);
    localStorage.setItem('taskflow-theme', theme);
}

function toggleTheme() {
    const current = localStorage.getItem('taskflow-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    setTheme(next);
}

// ── Init ───────────────────────────────────────────────────────
async function init() {
    initTheme();
    setupAuthUI();
    setupAppUI();
    const res = await api(API_AUTH + '?action=check');
    if (res.authenticated) {
        setUser(res.user);
        showApp();
        loadTasks();
    }
}

// ═══════════════════════════════════════════════════════════════
// AUTH
// ═══════════════════════════════════════════════════════════════

function setupAuthUI() {
    // Tab switching
    document.querySelectorAll('.auth-tab').forEach(tab => {
        tab.addEventListener('click', () => switchAuthTab(tab.dataset.tab));
    });

    // Toggle password visibility
    document.querySelectorAll('.toggle-pw').forEach(btn => {
        btn.addEventListener('click', () => {
            const input = btn.previousElementSibling;
            input.type = input.type === 'password' ? 'text' : 'password';
        });
    });

    $('login-form').addEventListener('submit', handleLogin);
    $('register-form').addEventListener('submit', handleRegister);
}

function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    $('login-form').classList.toggle('active', tab === 'login');
    $('register-form').classList.toggle('active', tab === 'register');
    qs('.auth-tabs').dataset.active = tab;
    clearAuthErrors();
}

function clearAuthErrors() {
    $('login-error').textContent = '';
    $('register-error').textContent = '';
}

async function handleLogin(e) {
    e.preventDefault();
    const btn = qs('#login-form .btn-auth');
    btn.disabled = true;
    $('login-error').textContent = '';

    const res = await api(API_AUTH + '?action=login', 'POST', {
        login:    $('login-input').value.trim(),
        password: $('login-password').value,
    });

    btn.disabled = false;
    if (res.error) { $('login-error').textContent = res.error; return; }

    setUser(res.user);
    showApp();
    loadTasks();
}

async function handleRegister(e) {
    e.preventDefault();
    const btn = qs('#register-form .btn-auth');
    btn.disabled = true;
    $('register-error').textContent = '';

    const res = await api(API_AUTH + '?action=register', 'POST', {
        username: $('reg-username').value.trim(),
        email:    $('reg-email').value.trim(),
        password: $('reg-password').value,
    });

    btn.disabled = false;
    if (res.error) { $('register-error').textContent = res.error; return; }

    setUser(res.user);
    showApp();
    loadTasks();
}

async function handleLogout() {
    await api(API_AUTH + '?action=logout');
    currentUser = null;
    allTasks    = [];
    $('app-screen').classList.add('hidden');
    $('auth-screen').classList.remove('hidden');
    switchAuthTab('login');
    $('login-form').reset();
}

function setUser(user) {
    currentUser = user;
    $('user-name').textContent   = user.username;
    $('user-avatar').textContent = user.username[0].toUpperCase();
}

function showApp() {
    $('auth-screen').classList.add('hidden');
    $('app-screen').classList.remove('hidden');
}


// ═══════════════════════════════════════════════════════════════
// APP UI
// ═══════════════════════════════════════════════════════════════

function setupAppUI() {
    // Theme toggle
    const themeBtn = $('btn-theme-toggle');
    if (themeBtn) {
        themeBtn.addEventListener('click', toggleTheme);
    }

    $('btn-logout').addEventListener('click', handleLogout);
    $('btn-new-task').addEventListener('click', openNewTask);
    $('btn-new-task-empty')?.addEventListener('click', openNewTask);

    // Nav filters
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
            item.classList.add('active');
            currentFilter = item.dataset.filter;
            updatePageTitle();
            renderTasks();
        });
    });

    // Priority chips
    document.querySelectorAll('.priority-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            document.querySelectorAll('.priority-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            currentPriority = chip.dataset.priority;
            renderTasks();
        });
    });

    // Search
    let searchTimer;
    $('search-input').addEventListener('input', e => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            searchQuery = e.target.value.trim();
            renderTasks();
        }, 250);
    });

    // Modal
    $('modal-close').addEventListener('click', closeModal);
    $('btn-cancel-modal').addEventListener('click', closeModal);
    $('task-modal').addEventListener('click', e => { if (e.target === $('task-modal')) closeModal(); });
    $('task-form').addEventListener('submit', handleTaskSave);

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeModal();
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); openNewTask(); }
    });
}

function updatePageTitle() {
    const map = {
        all:         ['All Tasks', 'Stay organized, stay focused.'],
        pending:     ['Pending',   'Tasks waiting to be started.'],
        in_progress: ['In Progress', 'Tasks you\'re working on.'],
        done:        ['Done',      'Completed tasks — great work!'],
    };
    const [title, sub] = map[currentFilter] || map.all;
    $('page-title').textContent    = title;
    $('page-subtitle').textContent = sub;
}


// ═══════════════════════════════════════════════════════════════
// TASKS — CRUD
// ═══════════════════════════════════════════════════════════════

async function loadTasks() {
    const tasks = await api(API_TODOS);
    if (Array.isArray(tasks)) { allTasks = tasks; }
    renderAll();
}

async function handleTaskSave(e) {
    e.preventDefault();
    const btn = $('btn-save-task');
    btn.disabled = true;

    const payload = {
        title:       $('task-title').value.trim(),
        description: $('task-desc').value.trim(),
        priority:    $('task-priority').value,
        status:      $('task-status').value,
        due_date:    $('task-due').value || null,
    };

    let res;
    if (editingId) {
        res = await api(API_TODOS + '?id=' + editingId, 'PUT', payload);
    } else {
        res = await api(API_TODOS, 'POST', payload);
    }

    btn.disabled = false;
    if (res.error) { showToast(res.error, 'error'); return; }

    if (editingId) {
        allTasks = allTasks.map(t => t.id == editingId ? res : t);
        showToast('Task updated ✓', 'success');
    } else {
        allTasks.unshift(res);
        showToast('Task created ✓', 'success');
    }

    closeModal();
    renderAll();
}

async function toggleDone(taskId) {
    const task = allTasks.find(t => t.id == taskId);
    if (!task) return;
    const newStatus = task.status === 'done' ? 'pending' : 'done';
    const res = await api(API_TODOS + '?id=' + taskId, 'PUT', { status: newStatus });
    if (!res.error) {
        allTasks = allTasks.map(t => t.id == taskId ? res : t);
        renderAll();
    }
}

async function deleteTask(taskId) {
    if (!confirm('Delete this task?')) return;
    const res = await api(API_TODOS + '?id=' + taskId, 'DELETE');
    if (!res.error) {
        allTasks = allTasks.filter(t => t.id != taskId);
        showToast('Task deleted', 'success');
        renderAll();
    }
}

function editTask(taskId) {
    const task = allTasks.find(t => t.id == taskId);
    if (!task) return;
    editingId = taskId;
    $('modal-title').textContent = 'Edit Task';
    $('task-id').value           = task.id;
    $('task-title').value        = task.title;
    $('task-desc').value         = task.description || '';
    $('task-priority').value     = task.priority;
    $('task-status').value       = task.status;
    $('task-due').value          = task.due_date || '';
    openModal();
}

function openNewTask() {
    editingId = null;
    $('modal-title').textContent = 'New Task';
    $('task-form').reset();
    $('task-priority').value = 'medium';
    $('task-status').value   = 'pending';
    openModal();
}

function openModal()  { $('task-modal').classList.remove('hidden'); $('task-title').focus(); }
function closeModal() { $('task-modal').classList.add('hidden'); editingId = null; }


// ═══════════════════════════════════════════════════════════════
// RENDER
// ═══════════════════════════════════════════════════════════════

function getFilteredTasks() {
    return allTasks.filter(t => {
        const matchStatus   = currentFilter === 'all' || t.status === currentFilter;
        const matchPriority = !currentPriority || t.priority === currentPriority;
        const matchSearch   = !searchQuery || t.title.toLowerCase().includes(searchQuery.toLowerCase());
        return matchStatus && matchPriority && matchSearch;
    });
}

function renderAll() {
    updateBadges();
    updateStats();
    renderTasks();
}

function updateBadges() {
    const counts = { all: allTasks.length, pending: 0, in_progress: 0, done: 0 };
    allTasks.forEach(t => { if (counts[t.status] !== undefined) counts[t.status]++; });
    Object.entries(counts).forEach(([k, v]) => {
        const el = $('badge-' + k);
        if (el) el.textContent = v;
    });
}

function updateStats() {
    const total    = allTasks.length;
    const pending  = allTasks.filter(t => t.status === 'pending').length;
    const progress = allTasks.filter(t => t.status === 'in_progress').length;
    const done     = allTasks.filter(t => t.status === 'done').length;
    const pct      = total ? Math.round((done / total) * 100) : 0;

    $('stat-total').textContent   = total;
    $('stat-pending').textContent = pending;
    $('stat-progress').textContent = progress;
    $('stat-done').textContent    = done;
    $('progress-fill').style.width = pct + '%';
    $('progress-pct').textContent  = pct + '% done';
}

function renderTasks() {
    const filtered = getFilteredTasks();
    const list = $('tasks-list');
    const empty = $('empty-state');

    if (!filtered.length) {
        list.innerHTML = '';
        empty.classList.remove('hidden');
        return;
    }
    empty.classList.add('hidden');
    list.innerHTML = filtered.map(taskCard).join('');

    // Attach events
    list.querySelectorAll('.task-check').forEach(el => {
        el.addEventListener('click', e => { e.stopPropagation(); toggleDone(el.dataset.id); });
    });
    list.querySelectorAll('.task-btn.edit').forEach(el => {
        el.addEventListener('click', e => { e.stopPropagation(); editTask(el.dataset.id); });
    });
    list.querySelectorAll('.task-btn.del').forEach(el => {
        el.addEventListener('click', e => { e.stopPropagation(); deleteTask(el.dataset.id); });
    });
    list.querySelectorAll('.task-card').forEach(el => {
        el.addEventListener('click', () => editTask(el.dataset.id));
    });
}

function taskCard(task) {
    const done      = task.status === 'done';
    const dueLabel  = formatDue(task.due_date);
    const dueClass  = isOverdue(task.due_date, task.status) ? 'overdue' : '';
    const descPrev  = task.description
        ? `<span class="task-desc-preview">${esc(task.description)}</span>` : '';

    return `
    <div class="task-card priority-${task.priority} ${done ? 'done-card' : ''}" data-id="${task.id}">
        <div class="task-check ${done ? 'checked' : ''}" data-id="${task.id}" role="checkbox" aria-checked="${done}"></div>
        <div class="task-body">
            <div class="task-title">${esc(task.title)}</div>
            <div class="task-meta">
                ${descPrev}
                <span class="tag ${task.priority}">${task.priority}</span>
                <span class="tag ${task.status}">${statusLabel(task.status)}</span>
                ${dueLabel ? `<span class="due-date ${dueClass}">📅 ${dueLabel}</span>` : ''}
            </div>
        </div>
        <div class="task-actions">
            <button class="task-btn edit" data-id="${task.id}" title="Edit" aria-label="Edit task">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="task-btn del" data-id="${task.id}" title="Delete" aria-label="Delete task">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
        </div>
    </div>`;
}


// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function statusLabel(s) {
    return { pending: 'Pending', in_progress: 'In Progress', done: 'Done' }[s] || s;
}

function formatDue(d) {
    if (!d) return '';
    const date = new Date(d + 'T00:00:00');
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function isOverdue(d, status) {
    if (!d || status === 'done') return false;
    return new Date(d + 'T23:59:59') < new Date();
}

function esc(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
}

let toastTimer;
function showToast(msg, type = '') {
    const el = $('toast');
    el.textContent  = msg;
    el.className    = 'toast' + (type ? ' ' + type : '');
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

async function api(url, method = 'GET', body = null) {
    try {
        const opts = { method, headers: { 'Content-Type': 'application/json' } };
        if (body) opts.body = JSON.stringify(body);
        const res = await fetch(url, opts);
        return await res.json();
    } catch (err) {
        console.error('API error:', err);
        return { error: 'Network error — check your connection.' };
    }
}

// ── Start ──────────────────────────────────────────────────────
init();
