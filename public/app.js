const API = '/api';

const state = {
  token: localStorage.getItem('accessToken') || null,
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  statusTimer: null,
};

const $ = (id) => document.getElementById(id);

function showStatus(msg, isError = false) {
  const el = $('statusMsg');
  el.textContent = msg;
  el.className = isError ? 'status error' : 'status';
  el.classList.remove('hidden');

  if (state.statusTimer) clearTimeout(state.statusTimer);
  state.statusTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 4500);
}

async function withLoading(btn, task) {
  if (!btn) return task();
  const prevText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Please wait...';
  try {
    return await task();
  } finally {
    btn.disabled = false;
    btn.textContent = prevText;
  }
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
}

async function loadClinicInfo() {
  try {
    const res = await apiFetch('/clinic');
    const c = res.data;
    $('clinicTitle').textContent = `${c.name} (${c.code})`;
    $('clinicSubtitle').textContent = `${c.department} — ${c.address}`;
  } catch {
    $('clinicSubtitle').textContent = 'Queue & Prescription System';
  }
}

function setAuth(user, accessToken) {
  state.user = user;
  state.token = accessToken;
  if (user && accessToken) {
    localStorage.setItem('user', JSON.stringify(user));
    localStorage.setItem('accessToken', accessToken);
  } else {
    localStorage.removeItem('user');
    localStorage.removeItem('accessToken');
  }
  renderAuthView();
}

function renderAuthView() {
  const loggedIn = Boolean(state.token && state.user);
  $('authSection').classList.toggle('hidden', loggedIn);
  $('dashboard').classList.toggle('hidden', !loggedIn);
  $('userBadge').classList.toggle('hidden', !loggedIn);

  if (!loggedIn) return;

  const { name, role, id } = state.user;
  $('userInfo').textContent = `${name} • ${role} • ${id.slice(-6)}`;

  const isStaff = ['doctor', 'receptionist'].includes(role);
  $('patientPanel').classList.toggle('hidden', role !== 'patient');
  $('staffPanel').classList.toggle('hidden', !isStaff);
  $('prescribeForm').classList.toggle('hidden', role !== 'doctor');
  $('analyticsPanel').classList.toggle('hidden', !isStaff);

  if (role === 'patient') {
    loadMyTokens();
    loadMyPrescriptions();
  } else if (isStaff) {
    loadQueue();
  }
}

function statusBadge(status) {
  return `<span class="badge badge-${status}">${status}</span>`;
}

async function loadMyTokens() {
  try {
    const res = await apiFetch('/tokens/my');
    const list = $('myTokensList');
    list.innerHTML = res.data.length ? '' : '<p class="subtitle">No tokens booked yet.</p>';
    res.data.forEach((t) => {
      const div = document.createElement('div');
      div.className = 'item';
      const urgentTag = t.priority === 'urgent' ? ' <span class="badge badge-urgent">urgent</span>' : '';
      const info = document.createElement('div');
      info.innerHTML = `<strong>Token #${t.tokenNumber}</strong> ${statusBadge(t.status)}${urgentTag}<br><span class="subtitle">${t.dateKey} • ID: ${t._id}</span>`;

      const actions = document.createElement('div');
      actions.className = 'row';
      if (t.status === 'waiting') {
        const posBtn = document.createElement('button');
        posBtn.className = 'btn btn-secondary';
        posBtn.type = 'button';
        posBtn.textContent = 'Position';
        posBtn.onclick = () =>
          withLoading(posBtn, async () => {
            try {
              const p = await apiFetch(`/tokens/${t._id}/position`);
              showStatus(
                `Token #${t.tokenNumber}: Position ${p.data.positionInQueue}, Ahead: ${p.data.patientsAhead}, Est. Wait: ${p.data.estimatedWaitMinutes} mins`
              );
            } catch (e) {
              showStatus(e.message, true);
            }
          });
        actions.appendChild(posBtn);
      }
      if (['waiting', 'called'].includes(t.status)) {
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'btn btn-danger';
        cancelBtn.type = 'button';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = () =>
          withLoading(cancelBtn, async () => {
            try {
              await apiFetch(`/tokens/${t._id}/cancel`, { method: 'PATCH' });
              showStatus(`Token #${t.tokenNumber} cancelled`);
              loadMyTokens();
            } catch (e) {
              showStatus(e.message, true);
            }
          });
        actions.appendChild(cancelBtn);
      }
      div.append(info, actions);
      list.appendChild(div);
    });
  } catch (err) {
    showStatus(err.message, true);
  }
}

async function loadMyPrescriptions() {
  try {
    const res = await apiFetch('/prescriptions/my');
    const list = $('myPresList');
    list.innerHTML = res.data.length ? '' : '<p class="subtitle">No prescriptions yet.</p>';
    res.data.forEach((p) => {
      const meds = p.medicines.map((m) => `${m.name} (${m.dosage}, ${m.frequency})`).join('; ');
      const div = document.createElement('div');
      div.className = 'item';
      div.innerHTML = `<div><strong>${p.diagnosis}</strong> — Dr. ${p.doctor?.name || ''}<br><span class="subtitle">${meds}</span></div>`;
      list.appendChild(div);
    });
  } catch (err) {
    showStatus(err.message, true);
  }
}

async function loadQueue() {
  try {
    const res = await apiFetch('/tokens/queue');
    const list = $('queueList');
    list.innerHTML = res.data.length ? '' : '<p class="subtitle">Queue is empty.</p>';
    res.data.forEach((t) => {
      const div = document.createElement('div');
      div.className = 'item';
      const urgentTag = t.priority === 'urgent' ? ' <span class="badge badge-urgent">urgent</span>' : '';
      const info = document.createElement('div');
      info.innerHTML = `<strong>#${t.tokenNumber}</strong> — ${t.patient?.name || 'Patient'} ${statusBadge(t.status)}${urgentTag}<br><span class="subtitle">Token ID: ${t._id}</span>`;

      const actions = document.createElement('div');
      actions.className = 'row';
      if (t.status === 'called') {
        const startBtn = document.createElement('button');
        startBtn.className = 'btn';
        startBtn.type = 'button';
        startBtn.textContent = 'Start Consult';
        startBtn.onclick = () =>
          withLoading(startBtn, () => changeTokenStatus(t._id, 'in-consultation'));
        actions.appendChild(startBtn);
      }
      if (t.status === 'in-consultation') {
        const doneBtn = document.createElement('button');
        doneBtn.className = 'btn btn-secondary';
        doneBtn.type = 'button';
        doneBtn.textContent = 'Complete';
        doneBtn.onclick = () =>
          withLoading(doneBtn, () => changeTokenStatus(t._id, 'completed'));
        actions.appendChild(doneBtn);
      }
      div.append(info, actions);
      list.appendChild(div);
    });
  } catch (err) {
    showStatus(err.message, true);
  }
}

async function changeTokenStatus(tokenId, status) {
  try {
    await apiFetch(`/tokens/${tokenId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showStatus(`Token updated to ${status}`);
    if (status === 'in-consultation') {
      $('presTokenId').value = tokenId;
    }
    loadQueue();
  } catch (err) {
    showStatus(err.message, true);
  }
}

// Event Listeners
$('tabLogin').onclick = () => {
  $('tabLogin').classList.add('active');
  $('tabRegister').classList.remove('active');
  $('loginForm').classList.remove('hidden');
  $('registerForm').classList.add('hidden');
};

$('tabRegister').onclick = () => {
  $('tabRegister').classList.add('active');
  $('tabLogin').classList.remove('active');
  $('registerForm').classList.remove('hidden');
  $('loginForm').classList.add('hidden');
};

$('regRole').onchange = (e) => {
  const role = e.target.value;
  const isStaffRole = role === 'doctor' || role === 'receptionist';
  $('staffCodeWrap').classList.toggle('hidden', !isStaffRole);
  $('regStaffCode').required = isStaffRole;
  $('specWrap').classList.toggle('hidden', role !== 'doctor');
};

$('loginForm').onsubmit = (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  withLoading(btn, async () => {
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: $('loginEmail').value,
          password: $('loginPassword').value,
        }),
      });
      setAuth(res.data.user, res.data.accessToken);
      showStatus('Logged in successfully');
    } catch (err) {
      showStatus(err.message, true);
    }
  });
};

$('registerForm').onsubmit = (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  withLoading(btn, async () => {
    try {
      const res = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: $('regName').value,
          email: $('regEmail').value,
          password: $('regPassword').value,
          role: $('regRole').value,
          staffCode: $('regStaffCode').value || undefined,
          specialization: $('regSpec').value || undefined,
        }),
      });
      setAuth(res.data.user, res.data.accessToken);
      showStatus('Registered and logged in');
    } catch (err) {
      showStatus(err.message, true);
    }
  });
};

$('logoutBtn').onclick = async () => {
  try {
    await apiFetch('/auth/logout', { method: 'POST' });
  } catch {
    // ignore logout error if token expired
  }
  setAuth(null, null);
  showStatus('Logged out');
};

$('refreshMyTokensBtn').onclick = () => withLoading($('refreshMyTokensBtn'), loadMyTokens);
$('refreshMyPresBtn').onclick = () => withLoading($('refreshMyPresBtn'), loadMyPrescriptions);
$('loadQueueBtn').onclick = () => withLoading($('loadQueueBtn'), loadQueue);

$('bookTokenForm').onsubmit = (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  withLoading(btn, async () => {
    try {
      const res = await apiFetch('/tokens', {
        method: 'POST',
        body: JSON.stringify({
          priority: $('bookPriority').value,
          reason: $('bookReason').value,
        }),
      });
      showStatus(`Booked Token #${res.data.tokenNumber}`);
      e.target.reset();
      loadMyTokens();
    } catch (err) {
      showStatus(err.message, true);
    }
  });
};

$('callNextBtn').onclick = () =>
  withLoading($('callNextBtn'), async () => {
    try {
      const res = await apiFetch('/tokens/call-next', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showStatus(res.message);
      loadQueue();
    } catch (err) {
      showStatus(err.message, true);
    }
  });

$('prescribeForm').onsubmit = (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  withLoading(btn, async () => {
    try {
      await apiFetch('/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          tokenId: $('presTokenId').value,
          diagnosis: $('presDiagnosis').value,
          medicines: [
            {
              name: $('presMedName').value,
              dosage: $('presMedDosage').value,
              frequency: $('presMedFreq').value,
              durationDays: Number($('presMedDays').value),
            },
          ],
          notes: $('presNotes').value,
        }),
      });
      showStatus('Prescription created and token completed');
      e.target.reset();
      loadQueue();
    } catch (err) {
      showStatus(err.message, true);
    }
  });
};

$('loadAnalyticsBtn').onclick = () =>
  withLoading($('loadAnalyticsBtn'), async () => {
    try {
      const [summary, trends] = await Promise.all([
        apiFetch('/analytics/summary'),
        apiFetch('/analytics/daily-trends'),
      ]);
      $('analyticsOut').textContent = JSON.stringify(
        { summary: summary.data, dailyTrends: trends.data },
        null,
        2
      );
    } catch (err) {
      showStatus(err.message, true);
    }
  });

// Boot sequence with smooth splash fade-out
async function init() {
  const minDelay = new Promise((r) => setTimeout(r, 400));
  await Promise.all([loadClinicInfo(), minDelay]);
  renderAuthView();

  const splash = $('splashLoader');
  splash.classList.add('fade-out');
  setTimeout(() => splash.classList.add('hidden'), 350);
}

init();
