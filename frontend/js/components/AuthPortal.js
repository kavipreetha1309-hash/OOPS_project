(function () {
  const h = React.createElement;
  const { useState, useEffect } = React;
  const Icon = window.CQIcon;

  window.CQAuthPortal = function AuthPortal({ onAuthSuccess, serverStatus }) {
    const [role, setRole] = useState('STUDENT');
    const [mode, setMode] = useState('login');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [secretKey, setSecretKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
      document.body.className =
        role === 'STAFF'
          ? 'theme-staff antialiased selection:bg-emerald-400/30 selection:text-emerald-200'
          : 'theme-student antialiased selection:bg-cyan-400/30 selection:text-cyan-200';
    }, [role]);

    const isStaff = role === 'STAFF';

    const handleSubmit = async (e) => {
      e.preventDefault();
      setError('');
      setLoading(true);
      try {
        let data;
        if (mode === 'login') {
          data = await window.CQApi.login({ username, password, role });
        } else {
          data = await window.CQApi.register({
            role: role.toLowerCase(),
            username,
            password,
            fullName,
            email,
            secretKey,
          });
        }
        window.CQApi.setToken(data.token);
        onAuthSuccess(data.user, data.rank || 0);
      } catch (err) {
        setError(err.message || 'Authentication failed.');
      } finally {
        setLoading(false);
      }
    };

    const inputCls =
      'w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-white/10 text-sm text-white placeholder-slate-500 outline-none transition-all font-mono focus:border-[var(--accent)] focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.22)]';

    return h(
      'div',
      { className: 'min-h-screen flex items-center justify-center px-4 py-10' },
      h(
        'div',
        { className: 'w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center animate-enter' },

        // Left: Hero Cyber-Academic Showcase
        h(
          'div',
          { className: 'lg:col-span-6 space-y-6' },
          h(
            'div',
            { className: 'inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-slate-900/65 text-[11px] font-mono text-slate-300' },
            h('span', { className: `w-2 h-2 rounded-full ${serverStatus === 'ok' ? 'bg-emerald-400 live-dot' : 'bg-amber-400'}` }),
            serverStatus === 'ok' ? 'C++17 Real Compiler Judge • Ready' : 'Initializing backend server...'
          ),
          h(
            'div',
            { className: 'space-y-3' },
            h(
              'h1',
              { className: 'text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]' },
              'MIT ',
              h('span', { className: 'neon-text' }, 'Code Quest'),
              h('br'),
              h('span', { className: 'text-2xl sm:text-3xl text-slate-300 font-semibold' }, 'Cyber-Academic Judge Platform')
            ),
            h(
              'p',
              { className: 'text-slate-400 text-sm sm:text-base leading-relaxed max-w-lg' },
              'Upgraded from our OOP C++ console engine into a high-performance web IDE powered by a native C++17 HTTP backend, real g++ judging, live diff terminal, gamified streaks, and staff analytics.'
            )
          ),

          // Feature badges
          h(
            'div',
            { className: 'grid grid-cols-2 gap-3 max-w-lg' },
            [
              { icon: 'code', title: 'Monaco C++ IDE', desc: 'VS Code engine + autocomplete' },
              { icon: 'terminal', title: 'Real-Time Diff', desc: 'AC / WA / TLE / CE / RE logs' },
              { icon: 'trophy', title: 'Live Leaderboard', desc: 'First Blood & Fastest badges' },
              { icon: 'chart', title: 'Staff Analytics', desc: 'Success rates & error charts' },
            ].map((f) =>
              h(
                'div',
                { key: f.title, className: 'glass-panel rounded-2xl p-3.5 flex items-start gap-3' },
                h(
                  'div',
                  { className: `p-2 rounded-lg border ${isStaff ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'}` },
                  h(Icon, { name: f.icon, size: 15 })
                ),
                h(
                  'div',
                  null,
                  h('div', { className: 'text-xs font-bold text-white' }, f.title),
                  h('div', { className: 'text-[11px] text-slate-400 mt-0.5' }, f.desc)
                )
              )
            )
          ),

        // Right: Glass Auth Card
        h(
          'div',
          { className: 'lg:col-span-6' },
          h(
            'div',
            { className: 'glass-panel neon-border rounded-3xl p-6 sm:p-8 max-w-md mx-auto' },
            // Role Switcher
            h(
              'div',
              { className: 'grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-950/75 border border-white/10 mb-6' },
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => { setRole('STUDENT'); setError(''); },
                  className: `py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                    !isStaff
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-[0_0_18px_rgba(0,212,255,0.2)]'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`,
                },
                h(Icon, { name: 'user', size: 14 }),
                'Student Portal'
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => { setRole('STAFF'); setError(''); },
                  className: `py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                    isStaff
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_18px_rgba(16,185,129,0.2)]'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`,
                },
                h(Icon, { name: 'shield', size: 14 }),
                'Staff / Admin'
              )
            ),

            // Mode header
            h(
              'div',
              { className: 'mb-5' },
              h('h2', { className: 'text-xl font-bold text-white' },
                mode === 'login'
                  ? isStaff ? 'Staff Console Sign In' : 'Student Arena Sign In'
                  : isStaff ? 'Register Staff Account' : 'Create Student Account'
              ),
              h('p', { className: 'text-xs text-slate-400 mt-1' },
                mode === 'login'
                  ? 'Authenticate with the C++ backend to sync XP, submissions, and analytics.'
                  : isStaff ? 'Staff registration requires the secret configured on the server.' : 'Start solving C++ challenges and climb the leaderboard.'
              )
            ),

            error &&
              h(
                'div',
                { className: 'mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-300 text-xs font-mono flex items-center gap-2' },
                h(Icon, { name: 'alert', size: 14 }),
                error
              ),

            h(
              'form',
              { onSubmit: handleSubmit, className: 'space-y-3.5' },
              mode === 'register' && isStaff &&
                h(
                  'div',
                  null,
                  h('label', { className: 'block text-[11px] font-mono uppercase tracking-wider text-emerald-300 mb-1' }, 'Staff Secret Key'),
                  h('input', {
                    type: 'password',
                    value: secretKey,
                    onChange: (e) => setSecretKey(e.target.value),
                    placeholder: 'Server-configured secret',
                    required: true,
                    className: inputCls,
                  })
                ),
              mode === 'register' &&
                h(
                  'div',
                  null,
                  h('label', { className: 'block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1' }, 'Full Name'),
                  h('input', {
                    type: 'text',
                    value: fullName,
                    onChange: (e) => setFullName(e.target.value),
                    placeholder: 'Kavya Nair',
                    required: true,
                    className: inputCls,
                  })
                ),
              mode === 'register' &&
                h(
                  'div',
                  null,
                  h('label', { className: 'block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1' }, 'Academic Email'),
                  h('input', {
                    type: 'email',
                    value: email,
                    onChange: (e) => setEmail(e.target.value),
                    placeholder: 'student@mit.edu',
                    required: true,
                    className: inputCls,
                  })
                ),
              h(
                'div',
                null,
                h('label', { className: 'block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1' }, 'Username'),
                h('input', {
                  type: 'text',
                  value: username,
                  onChange: (e) => setUsername(e.target.value),
                  placeholder: isStaff ? 'admin' : 'kavya',
                  required: true,
                  className: inputCls,
                })
              ),
              h(
                'div',
                null,
                h('label', { className: 'block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1' }, 'Password'),
                h('input', {
                  type: 'password',
                  value: password,
                  onChange: (e) => setPassword(e.target.value),
                  placeholder: '••••••••',
                  required: true,
                  className: inputCls,
                })
              ),
              h(
                'button',
                {
                  type: 'submit',
                  disabled: loading,
                  className: 'w-full py-3 rounded-xl neon-btn text-sm flex items-center justify-center gap-2 mt-2',
                },
                loading
                  ? [
                      h('span', { key: 's', className: 'w-4 h-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin' }),
                      'Authenticating...',
                    ]
                  : [
                      h(Icon, { key: 'i', name: mode === 'login' ? 'zap' : 'sparkles', size: 15 }),
                      mode === 'login' ? `Enter ${isStaff ? 'Staff Suite' : 'Code Arena'}` : 'Create Account',
                    ]
              )
            ),

            h(
              'div',
              { className: 'mt-5 text-center text-xs text-slate-400' },
              mode === 'login' ? "Don't have an account? " : 'Already registered? ',
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); },
                  className: 'font-semibold neon-text hover:underline',
                },
                mode === 'login' ? 'Register now' : 'Sign in instead'
              )
            )
          )
        )
      )
    );
  };
})();
