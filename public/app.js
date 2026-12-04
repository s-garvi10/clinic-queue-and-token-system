const API = '/api';

const state = {
  token: localStorage.getItem('accessToken') || null,
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  clinics: [],
};

const $ = (id) => document.getElementById(id);

function showStatus(msg, isError = false) {
  const el = $('statusMsg');
  el.textContent = msg;
  el.className = isError ? 'status error' : 'status';
  el.classList.remove('hidden');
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
  $('userInfo').textContent = `${name} (${role}) — ID: ${id}`;

  $('createClinicForm').classList.toggle('hidden', role !== 'admin');
  $('patientPanel').classList.toggle('hidden', role !== 'patient');
  $('staffPanel').classList.toggle(
    'hidden',
    !['doctor', 'receptionist', 'admin'].includes(role)
  );
  $('prescribeForm').classList.toggle('hidden', role !== 'doctor');
  $('adminPanel').classList.toggle('hidden', role !== 'admin');

  loadClinics();
  if (role === 'patient') {
    loadMyTokens();
    loadMyPrescriptions();
  }
}

async function loadClinics() {
  try {
    const res = await apiFetch('/clinics');
    state.clinics = res.data || [];
    const list = $('clinicsList');
    const bookSelect = $('bookClinicSelect');
    const queueSelect = $('queueClinicSelect');

    list.innerHTML = state.clinics.length
      ? ''
      : '<p class="subtitle">No active clinics yet.</p>';
    bookSelect.innerHTML = '';
    queueSelect.innerHTML = '';

    state.clinics.forEach((c) => {
      const div = document.createElement('div');
      div.className = 'item';
      div.innerHTML = `<div><strong>${c.name}</strong> (${c.code}) — ${c.department}<br><span class="subtitle">Doctor: ${c.doctor?.name || 'N/A'} | ID: ${c._id}</span></div>`;
      list.appendChild(div);

      const opt1 = new Option(`${c.name} (${c.code})`, c._id);
      const opt2 = new Option(`${c.name} (${c.code})`, c._id);
      bookSelect.add(opt1);
      queueSelect.add(opt2);
    });
  } catch (err) {
    showStatus(err.message, true);
  }
}

async function loadMyTokens() {
  try {
    const res = await apiFetch('/tokens/my');
    const list = $('myTokensList');
    list.innerHTML = res.data.length ? '' : '<p class="subtitle">No tokens booked.</p>';
    res.data.forEach((t) => {
      const div = document.createElement('div');
      div.className = 'item';
      const info = document.createElement('div');
      info.innerHTML = `<strong>Token #${t.tokenNumber}</strong> [${t.status}] (${t.priority}) — ${t.clinic?.name || ''}<br><span class="subtitle">${t.dateKey} | ID: ${t._id}</span>`;

      const actions = document.createElement('div');
      actions.className = 'row';
      if (t.status === 'waiting') {
        const posBtn = document.createElement('button');
        posBtn.className = 'btn btn-secondary';
        posBtn.textContent = 'Position';
        posBtn.onclick = async () => {
          try {
            const p = await apiFetch(`/tokens/${t._id}/position`);
            showStatus(
              `Token #${t.tokenNumber}: Position ${p.data.positionInQueue}, Ahead: ${p.data.patientsAhead}, Est. Wait: ${p.data.estimatedWaitMinutes} mins`
            );
          } catch (e) {
            showStatus(e.message, true);
          }
        };
        actions.appendChild(posBtn);
      }
      if (['waiting', 'called'].includes(t.status)) {
        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'btn btn-danger';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = async () => {
          try {
            await apiFetch(`/tokens/${t._id}/cancel`, { method: 'PATCH' });
            showStatus(`Token #${t.tokenNumber} cancelled`);
            loadMyTokens();
          } catch (e) {
            showStatus(e.message, true);
          }
        };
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
  const clinicId = $('queueClinicSelect').value;
  if (!clinicId) return;
  try {
    const res = await apiFetch(`/tokens/clinic/${clinicId}/queue`);
    const list = $('queueList');
    list.innerHTML = res.data.length ? '' : '<p class="subtitle">Queue is empty.</p>';
    res.data.forEach((t) => {
      const div = document.createElement('div');
      div.className = 'item';
      const info = document.createElement('div');
      info.innerHTML = `<strong>#${t.tokenNumber}</strong> (${t.priority}) — ${t.patient?.name || 'Patient'} [${t.status}]<br><span class="subtitle">Token ID: ${t._id}</span>`;

      const actions = document.createElement('div');
      actions.className = 'row';
      if (t.status === 'called') {
        const startBtn = document.createElement('button');
        startBtn.className = 'btn';
        startBtn.textContent = 'Start Consult';
        startBtn.onclick = () => changeTokenStatus(t._id, 'in-consultation');
        actions.appendChild(startBtn);
      }
      if (t.status === 'in-consultation') {
        const doneBtn = document.createElement('button');
        doneBtn.className = 'btn btn-secondary';
        doneBtn.textContent = 'Complete';
        doneBtn.onclick = () => changeTokenStatus(t._id, 'completed');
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
  $('specWrap').classList.toggle('hidden', e.target.value !== 'doctor');
};

$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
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
};

$('registerForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: $('regName').value,
        email: $('regEmail').value,
        password: $('regPassword').value,
        role: $('regRole').value,
        specialization: $('regSpec').value || undefined,
      }),
    });
    setAuth(res.data.user, res.data.accessToken);
    showStatus('Registered and logged in');
  } catch (err) {
    showStatus(err.message, true);
  }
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

$('refreshClinicsBtn').onclick = loadClinics;
$('refreshMyTokensBtn').onclick = loadMyTokens;
$('refreshMyPresBtn').onclick = loadMyPrescriptions;
$('loadQueueBtn').onclick = loadQueue;

$('createClinicForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await apiFetch('/clinics', {
      method: 'POST',
      body: JSON.stringify({
        name: $('clinicName').value,
        code: $('clinicCode').value,
        department: $('clinicDept').value,
        doctorId: $('clinicDoctorId').value,
      }),
    });
    showStatus('Clinic created');
    e.target.reset();
    loadClinics();
  } catch (err) {
    showStatus(err.message, true);
  }
};

$('bookTokenForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const res = await apiFetch('/tokens', {
      method: 'POST',
      body: JSON.stringify({
        clinicId: $('bookClinicSelect').value,
        priority: $('bookPriority').value,
        reason: $('bookReason').value,
      }),
    });
    showStatus(`Booked Token #${res.data.tokenNumber}`);
    loadMyTokens();
  } catch (err) {
    showStatus(err.message, true);
  }
};

$('callNextBtn').onclick = async () => {
  const clinicId = $('queueClinicSelect').value;
  if (!clinicId) return;
  try {
    const res = await apiFetch(`/tokens/clinic/${clinicId}/call-next`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    showStatus(res.message);
    loadQueue();
  } catch (err) {
    showStatus(err.message, true);
  }
};

$('prescribeForm').onsubmit = async (e) => {
  e.preventDefault();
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
};

$('loadAnalyticsBtn').onclick = async () => {
  try {
    const [trends, workload] = await Promise.all([
      apiFetch('/analytics/daily-trends'),
      apiFetch('/analytics/doctor-workload'),
    ]);
    $('analyticsOut').textContent = JSON.stringify(
      { dailyTrends: trends.data, doctorWorkload: workload.data },
      null,
      2
    );
  } catch (err) {
    showStatus(err.message, true);
  }
};

renderAuthView();
