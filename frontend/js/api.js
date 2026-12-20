(function () {
  const TOKEN_KEY = 'mit_cq_token';

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  async function request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const tok = getToken();
    if (tok) headers['Authorization'] = `Bearer ${tok}`;

    const res = await fetch(path, { ...options, headers });
    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = { error: text || 'Invalid server response' }; }

    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  window.CQApi = {
    getToken,
    setToken,
    health: () => request('/api/health'),
    register: (payload) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    me: () => request('/api/auth/me'),
    challenges: () => request('/api/challenges'),
    todayChallenge: () => request('/api/challenges/today'),
    challengeById: (id) => request(`/api/challenges/${id}`),
    createChallenge: (payload) => request('/api/challenges', { method: 'POST', body: JSON.stringify(payload) }),
    generateChallenge: () => request('/api/challenges/generate', { method: 'POST' }),
    runSample: (challengeId, code) =>
      request('/api/submissions/run', { method: 'POST', body: JSON.stringify({ challengeId, code }) }),
    submitSolution: (challengeId, code) =>
      request('/api/submissions', { method: 'POST', body: JSON.stringify({ challengeId, code }) }),
    mySubmissions: () => request('/api/submissions/me'),
    allSubmissions: () => request('/api/submissions'),
    leaderboard: () => request('/api/leaderboard'),
    staffAnalytics: () => request('/api/staff/analytics'),
    staffStudents: () => request('/api/staff/students'),
  };
})();
