// TaskFlow Frontend — ES6+, Fetch API CRUD, 5 UI States & Anti-XSS DOM
const API_BASE = '/api/tasks';

// Seleksi Elemen DOM Utama
const connBadgeEl     = document.querySelector('#conn-badge');
const statTotalEl     = document.querySelector('#stat-total');
const statActiveEl    = document.querySelector('#stat-active');
const statDoneEl      = document.querySelector('#stat-done');
const statProgressEl  = document.querySelector('#stat-progress');

const formHeadingEl   = document.querySelector('#form-heading');
const taskFormEl      = document.querySelector('#task-form');
const taskIdInput     = document.querySelector('#task-id');
const titleInput      = document.querySelector('#task-title');
const categoryInput   = document.querySelector('#task-category');
const priorityInput   = document.querySelector('#task-priority');
const dueInput        = document.querySelector('#task-due');
const titleErrorEl    = document.querySelector('#title-error');
const btnSubmitEl     = document.querySelector('#btn-submit');
const btnCancelEditEl = document.querySelector('#btn-cancel-edit');

const searchInputEl   = document.querySelector('#search-input');
const filterGroupEl   = document.querySelector('#filter-group');
const statePanelEl    = document.querySelector('#state-panel');
const taskListEl      = document.querySelector('#task-list');

const deleteModalEl   = document.querySelector('#delete-modal');
const deleteModalText = document.querySelector('#delete-modal-text');
const btnCancelDelEl  = document.querySelector('#btn-cancel-delete');
const btnConfirmDelEl = document.querySelector('#btn-confirm-delete');
const toastEl         = document.querySelector('#toast');

// State Lokal Sisi Klien
let currentFilter = 'all';
let currentTasks = [];
let pendingDeleteId = null;
let latestRequestId = 0; // Mencegah respons pencarian lama menimpa respons terbaru
let searchTimer = null;
let toastTimer = null;

// Helper Notifikasi Toast Non-Blocking
const showToast = (pesan, isError = false) => {
  toastEl.textContent = pesan;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 2800);
};

// Helper Sentral Fetch API: Selalu Cek !res.ok & Tangkap JSON Galat
const apiRequest = async (url, options = {}) => {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const payload = await res.json().catch(() => ({}));
  // PENTING: fetch() tidak otomatis reject pada status 400/404/500!
  if (!res.ok) {
    throw new Error(payload.pesan || `Permintaan gagal (HTTP ${res.status})`);
  }
  return payload;
};

// Pengatur Tampilan Status UI (Loading / Empty / Error + Retry)
const setViewState = (mode, message = '') => {
  statePanelEl.classList.remove('error', 'hidden');

  if (mode === 'success') {
    statePanelEl.classList.add('hidden');
    statePanelEl.replaceChildren();
    return;
  }

  taskListEl.replaceChildren();

  if (mode === 'loading') {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 3; i++) {
      const bar = document.createElement('div');
      bar.className = 'skeleton-bar';
      frag.appendChild(bar);
    }
    const caption = document.createElement('div');
    caption.textContent = 'Memuat daftar tugas dari server...';
    frag.appendChild(caption);
    statePanelEl.replaceChildren(frag);
    return;
  }

  if (mode === 'empty') {
    statePanelEl.textContent = message || 'Belum ada tugas yang cocok. Tambahkan tugas baru di atas!';
    return;
  }

  if (mode === 'error') {
    statePanelEl.classList.add('error');
    const p = document.createElement('p');
    p.style.marginBottom = '10px';
    p.textContent = message || 'Gagal terhubung ke server API.';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn btn-danger btn-sm';
    retryBtn.textContent = 'Coba Lagi (Retry)';
    retryBtn.addEventListener('click', loadTasks);

    statePanelEl.replaceChildren(p, retryBtn);
  }
};

// Perbarui 4 Kartu Statistik dari Ringkasan JSON Backend
const updateSummaryCards = ({ total = 0, active = 0, done = 0 } = {}) => {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  statTotalEl.textContent = total;
  statActiveEl.textContent = active;
  statDoneEl.textContent = done;
  statProgressEl.textContent = `${percent}%`;
};

// Helper Badge Prioritas
const getPriorityClass = (priority) => {
  if (priority === 'Tinggi') return 'pill pill-high';
  if (priority === 'Rendah') return 'pill pill-low';
  return 'pill pill-medium';
};

// [RENDER UI] Mengolah Array JSON menjadi Elemen DOM Aman (Anti-XSS & 1x Reflow)
const renderTasks = (tasks) => {
  if (tasks.length === 0) {
    setViewState('empty', 'Tidak ada tugas pada filter atau kata kunci ini.');
    return;
  }
  setViewState('success');

  const fragment = document.createDocumentFragment();

  tasks.forEach((task) => {
    const isDone = Boolean(task.is_done);
    const li = document.createElement('li');
    li.className = isDone ? 'task-item is-done' : 'task-item';
    li.dataset.id = task.id;

    // Kolom Kiri: Checkbox + Judul + Metadata
    const left = document.createElement('div');
    left.className = 'task-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task-check';
    checkbox.checked = isDone;
    checkbox.dataset.action = 'toggle';
    checkbox.setAttribute('aria-label', `Tandai selesai: ${task.title}`);

    const info = document.createElement('div');
    const titleEl = document.createElement('div');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title; // AMAN XSS: tidak pernah memakai innerHTML!

    const meta = document.createElement('div');
    meta.className = 'task-meta';

    const catPill = document.createElement('span');
    catPill.className = 'pill';
    catPill.textContent = task.category;

    const prioPill = document.createElement('span');
    prioPill.className = getPriorityClass(task.priority);
    prioPill.textContent = task.priority;

    meta.append(catPill, prioPill);

    if (task.due_date) {
      const duePill = document.createElement('span');
      duePill.className = 'pill';
      duePill.textContent = `Tenggat: ${task.due_date}`;
      meta.appendChild(duePill);
    }
    const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD waktu lokal
    if (!isDone && task.due_date && task.due_date < today) {
      const latePill = document.createElement('span');
      latePill.className = 'pill pill-high';
      latePill.textContent = 'Terlambat';
      meta.appendChild(latePill);
      li.classList.add('is-overdue');
    }

    info.append(titleEl, meta);
    left.append(checkbox, info);

    // Kolom Kanan: Tombol Edit & Hapus
    const actions = document.createElement('div');
    actions.className = 'task-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-secondary btn-sm';
    editBtn.dataset.action = 'edit';
    editBtn.textContent = 'Edit';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger btn-sm';
    delBtn.dataset.action = 'delete';
    delBtn.textContent = 'Hapus';

    actions.append(editBtn, delBtn);
    li.append(left, actions);
    fragment.appendChild(li);
  });

  taskListEl.replaceChildren(fragment);
};

// [READ] Mengambil Daftar Tugas via GET /api/tasks?q=...&status=...
const loadTasks = async () => {
  const requestId = ++latestRequestId;
  const params = new URLSearchParams({
    q: searchInputEl.value.trim(),
    status: currentFilter
  });

  setViewState('loading');

  try {
    const result = await apiRequest(`${API_BASE}?${params.toString()}`);
    if (requestId !== latestRequestId) return; // Abaikan respons yang sudah kedaluwarsa

    currentTasks = result.data || [];
    connBadgeEl.textContent = 'API: Terhubung';
    connBadgeEl.classList.remove('offline');
    updateSummaryCards(result.summary);
    renderTasks(currentTasks);
  } catch (err) {
    if (requestId !== latestRequestId) return;
    connBadgeEl.textContent = 'API: Terputus';
    connBadgeEl.classList.add('offline');
    setViewState('error', `Gagal memuat tugas: ${err.message}`);
  }
};

// Reset Form kembali ke Mode Tambah
const resetFormMode = () => {
  taskFormEl.reset();
  taskIdInput.value = '';
  priorityInput.value = 'Sedang';
  titleInput.classList.remove('is-invalid');
  titleErrorEl.textContent = '';
  formHeadingEl.textContent = 'Tambah Tugas Baru';
  btnSubmitEl.textContent = 'Simpan Tugas';
  btnCancelEditEl.classList.add('hidden');
};

// Validasi Real-Time Judul Tugas (UX Sisi Klien)
titleInput.addEventListener('input', () => {
  const len = titleInput.value.trim().length;
  const invalid = len > 0 && len < 3;
  titleInput.classList.toggle('is-invalid', invalid);
  titleErrorEl.textContent = invalid ? 'Minimal 3 karakter.' : '';
});

// [CREATE / UPDATE] Submit Form via POST atau PUT
taskFormEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();

  if (title.length < 3) {
    titleInput.classList.add('is-invalid');
    titleErrorEl.textContent = 'Judul tugas minimal 3 karakter.';
    titleInput.focus();
    return;
  }

  const payload = {
    title,
    category: categoryInput.value,
    priority: priorityInput.value,
    due_date: dueInput.value || null
  };

  const editId = taskIdInput.value;
  const isEditMode = Boolean(editId);

  btnSubmitEl.disabled = true; // Cegah double-submit saat menunggu respons server
  btnSubmitEl.textContent = isEditMode ? 'Menyimpan...' : 'Menambahkan...';

  try {
    const result = await apiRequest(isEditMode ? `${API_BASE}/${editId}` : API_BASE, {
      method: isEditMode ? 'PUT' : 'POST',
      body: JSON.stringify(payload)
    });
    showToast(result.pesan || 'Tugas berhasil disimpan!');
    resetFormMode();
    await loadTasks();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btnSubmitEl.disabled = false;
    btnSubmitEl.textContent = taskIdInput.value ? 'Simpan Perubahan' : 'Simpan Tugas';
  }
});

btnCancelEditEl.addEventListener('click', resetFormMode);

// [EVENT DELEGATION] Satu Listener untuk Toggle, Edit, dan Hapus pada Semua Item
taskListEl.addEventListener('click', async (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const li = actionEl.closest('.task-item');
  if (!li) return;
  const id = Number(li.dataset.id);
  const task = currentTasks.find((item) => item.id === id);
  if (!task) return;

  const action = actionEl.dataset.action;

  if (action === 'toggle') {
    actionEl.disabled = true;
    try {
      await apiRequest(`${API_BASE}/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_done: actionEl.checked })
      });
      showToast(actionEl.checked ? 'Tugas ditandai selesai!' : 'Tugas diaktifkan kembali.');
      await loadTasks();
    } catch (err) {
      actionEl.checked = !actionEl.checked; // Kembalikan checkbox jika API gagal
      showToast(err.message, true);
    } finally {
      actionEl.disabled = false;
    }
  } else if (action === 'edit') {
    taskIdInput.value = task.id;
    titleInput.value = task.title;
    categoryInput.value = task.category;
    priorityInput.value = task.priority;
    dueInput.value = task.due_date || '';
    formHeadingEl.textContent = `Edit Tugas #${task.id}`;
    btnSubmitEl.textContent = 'Simpan Perubahan';
    btnCancelEditEl.classList.remove('hidden');
    titleInput.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else if (action === 'delete') {
    pendingDeleteId = id;
    deleteModalText.textContent = `Hapus tugas "${task.title}" secara permanen dari database?`;
    deleteModalEl.classList.remove('hidden');
  }
});

// Logika Custom Modal Konfirmasi Hapus (DELETE /api/tasks/:id)
const closeDeleteModal = () => {
  pendingDeleteId = null;
  deleteModalEl.classList.add('hidden');
};

btnCancelDelEl.addEventListener('click', closeDeleteModal);
deleteModalEl.addEventListener('click', (e) => {
  if (e.target === deleteModalEl) closeDeleteModal();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !deleteModalEl.classList.contains('hidden')) closeDeleteModal();
});

btnConfirmDelEl.addEventListener('click', async () => {
  if (!pendingDeleteId) return;
  const deletedId = pendingDeleteId;
  btnConfirmDelEl.disabled = true;
  try {
    const result = await apiRequest(`${API_BASE}/${deletedId}`, { method: 'DELETE' });
    closeDeleteModal();
    showToast(result.pesan || 'Tugas berhasil dihapus.');
    if (String(taskIdInput.value) === String(deletedId)) resetFormMode();
    await loadTasks();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btnConfirmDelEl.disabled = false;
  }
});

// Pencarian Live dengan Debounce (300ms)
searchInputEl.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadTasks, 300);
});

// Filter Status (Event Delegation pada Tombol Filter)
filterGroupEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  currentFilter = btn.dataset.status;
  filterGroupEl.querySelectorAll('.filter-btn').forEach((b) => {
    b.classList.toggle('active', b === btn);
  });
  loadTasks();
});

// Muat Data Awal Saat Halaman Dibuka
loadTasks();