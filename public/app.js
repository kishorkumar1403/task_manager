const $ = (s) => document.querySelector(s);
const authForm = $('#auth'), taskForm = $('#task');
let token = localStorage.getItem('token'), tasks = [], socket;

async function api(url, method = 'GET', body) {
  const res = await fetch(`/api/${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) {
    if (res.status === 401 && token) logout();
    throw new Error(data.error);
  }
  return data;
}

async function load() {
  tasks = await api('tasks');
  render();
}

function el(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text; // textContent prevents HTML injection
  return node;
}

function render() {
  const q = $('#search').value.toLowerCase();
  document.querySelectorAll('#board section').forEach((section) => {
    const items = tasks.filter((t) => t.status === section.dataset.status &&
      `${t.title} ${t.description}`.toLowerCase().includes(q));
    section.querySelector('ul').replaceChildren(...items.map((t) => {
      const li = el('li', '');
      li.append(el('strong', t.title));
      if (t.description) li.append(el('p', t.description));
      if (t.due) li.append(el('p', `Due ${t.due}`));
      const edit = el('button', 'Edit'), del = el('button', 'Delete');
      edit.className = del.className = 'plain';
      edit.onclick = () => {
        for (const key of ['id', 'title', 'description', 'status', 'due']) taskForm.elements[key].value = t[key];
        $('#save').textContent = 'Save changes';
        taskForm.scrollIntoView();
      };
      del.onclick = async () => {
        if (!confirm(`Delete "${t.title}"?`)) return;
        try { await api(`tasks/${t.id}`, 'DELETE'); await load(); }
        catch (err) { alert(err.message); }
      };
      li.append(edit, del);
      return li;
    }));
  });
}

function show() {
  authForm.hidden = !!token;
  $('#app').hidden = !token;
  if (!token) return;
  $('#who').textContent = localStorage.getItem('email');
  socket = io({ auth: { token } });
  socket.on('tasks:changed', load);
  socket.on('connect', load); // also resyncs after a reconnect
}

function logout() {
  localStorage.clear();
  token = null;
  tasks = [];
  socket?.disconnect();
  taskForm.reset();
  render();
  show();
}

authForm.onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api(e.submitter?.value || 'login', 'POST', Object.fromEntries(new FormData(authForm)));
    token = data.token;
    localStorage.setItem('token', token);
    localStorage.setItem('email', data.email);
    authForm.reset();
    authForm.querySelector('.error').textContent = '';
    show();
  } catch (err) {
    authForm.querySelector('.error').textContent = err.message;
  }
};

taskForm.onsubmit = async (e) => {
  e.preventDefault();
  const { id, ...body } = Object.fromEntries(new FormData(taskForm));
  try {
    await api(id ? `tasks/${id}` : 'tasks', id ? 'PUT' : 'POST', body);
    taskForm.reset();
    await load();
  } catch (err) {
    taskForm.querySelector('.error').textContent = err.message;
  }
};
taskForm.onreset = () => {
  taskForm.elements.id.value = '';
  $('#save').textContent = 'Add task';
  taskForm.querySelector('.error').textContent = '';
};
$('#search').oninput = render;
$('#logout').onclick = logout;
show();
