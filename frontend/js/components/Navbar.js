(function () {
  const h = React.createElement;
  const { useState } = React;
  const Icon = window.CQIcon;

  window.CQNavbar = function Navbar({ user, view, setView, onLogout, serverStatus }) {
    const [mobileOpen, setMobileOpen] = useState(false);
    const isStaff = user && user.role === 'STAFF';

    const studentTabs = [
      { id: 'dashboard', label: 'Dashboard', icon: 'home' },
      { id: 'ide', label: 'IDE Arena', icon: 'code' },
      { id: 'library', label: 'Problems', icon: 'book' },
      { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
      { id: 'history', label: 'History', icon: 'history' },
    ];

    const staffTabs = [
      { id: 'staff', label: 'Analytics Suite', icon: 'chart' },
      { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
      { id: 'library', label: 'Problems', icon: 'book' },
      { id: 'ide', label: 'Test Judge', icon: 'code' },
    ];

    const tabs = isStaff ? staffTabs : studentTabs;
    const accentText = isStaff ? 'text-emerald-400' : 'text-cyan-400';
    const activePill = isStaff
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 shadow-[0_0_16px_rgba(0,212,255,0.2)]';

    return h(
      'header',
      { className: 'sticky top-0 z-40 border-b border-white/10 bg-[#050814]/80 backdrop-blur-xl' },
      h(
        'div',
        { className: 'max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4' },
        // Brand
        h(
          'button',
          {
            onClick: () => setView(isStaff ? 'staff' : 'dashboard'),
            className: 'flex items-center gap-3 text-left group shrink-0',
          },
          h(
            'div',
            {
              className: `w-9 h-9 rounded-xl flex items-center justify-center border ${
                isStaff
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
                  : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300 shadow-[0_0_20px_rgba(0,212,255,0.28)]'
              } group-hover:scale-105 transition-transform`,
            },
            h(Icon, { name: 'terminal', size: 18 })
          ),
          h(
            'div',
            { className: 'leading-tight' },
            h('div', { className: 'text-sm sm:text-base font-bold tracking-tight text-white flex items-center gap-2' },
              'MIT CODE QUEST',
              h('span', { className: `hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded border ${isStaff ? 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10' : 'border-cyan-400/40 text-cyan-300 bg-cyan-500/10'}` }, isStaff ? 'STAFF' : 'v2.0')
            ),
            h('div', { className: 'text-[10px] font-mono text-slate-400 flex items-center gap-1.5' },
              h('span', { className: `w-1.5 h-1.5 rounded-full ${serverStatus === 'ok' ? 'bg-emerald-400 live-dot' : 'bg-amber-400'}` }),
              serverStatus === 'ok' ? 'g++17 Judge Online' : 'Connecting...'
            )
          )
        ),

        // Desktop nav
        h(
          'nav',
          { className: 'hidden lg:flex items-center gap-1.5 bg-slate-950/60 p-1 rounded-xl border border-white/10' },
          tabs.map((t) =>
            h(
              'button',
              {
                key: t.id,
                onClick: () => setView(t.id),
                className: `px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                  view === t.id
                    ? activePill
                    : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
                }`,
              },
              h(Icon, { name: t.icon, size: 14 }),
              t.label
            )
          )
        ),

        // Right controls
        h(
          'div',
          { className: 'flex items-center gap-2.5' },
          !isStaff &&
            h(
              'div',
              { className: 'hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-900/70 border border-white/10 text-xs font-mono' },
              h('span', { className: 'flex items-center gap-1 text-amber-300', title: 'Daily Streak' },
                h(Icon, { name: 'flame', size: 13 }),
                user.streak || 0
              ),
              h('span', { className: 'w-px h-3.5 bg-white/10' }),
              h('span', { className: 'flex items-center gap-1 text-cyan-300', title: 'Total XP Points' },
                h(Icon, { name: 'zap', size: 13 }),
                `${user.points || 0} XP`
              )
            ),

          h(
            'div',
            { className: 'hidden md:flex items-center gap-2.5 pl-1' },
            h(
              'div',
              { className: 'text-right leading-tight' },
              h('div', { className: 'text-xs font-semibold text-white' }, user.fullName),
              h('div', { className: `text-[10px] font-mono ${accentText}` }, isStaff ? `ADMIN • ${user.id}` : `LVL ${user.level || 1} • ${user.id}`)
            ),
            h(
              'button',
              {
                onClick: onLogout,
                title: 'Sign out',
                className: 'p-2 rounded-lg border border-white/10 text-slate-400 hover:text-rose-300 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors',
              },
              h(Icon, { name: 'logout', size: 15 })
            )
          ),

          // Mobile menu button
          h(
            'button',
            {
              onClick: () => setMobileOpen(!mobileOpen),
              className: 'lg:hidden p-2 rounded-lg border border-white/10 text-slate-200 hover:bg-white/5',
              'aria-label': 'Toggle navigation',
            },
            h(Icon, { name: mobileOpen ? 'x' : 'menu', size: 18 })
          )
        )
      ),

      // Mobile drawer
      mobileOpen &&
        h(
          'div',
          { className: 'lg:hidden border-t border-white/10 bg-[#070B18]/95 backdrop-blur-xl px-4 py-3 space-y-1.5 animate-enter' },
          tabs.map((t) =>
            h(
              'button',
              {
                key: t.id,
                onClick: () => {
                  setView(t.id);
                  setMobileOpen(false);
                },
                className: `w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2.5 border ${
                  view === t.id ? activePill : 'border-transparent text-slate-300 hover:bg-white/5'
                }`,
              },
              h(Icon, { name: t.icon, size: 16 }),
              t.label
            )
          ),
          h(
            'div',
            { className: 'pt-2 mt-2 border-t border-white/10 flex items-center justify-between' },
            h(
              'div',
              null,
              h('div', { className: 'text-sm font-semibold text-white' }, user.fullName),
              h('div', { className: `text-[11px] font-mono ${accentText}` }, `${user.points || 0} XP • ${user.streak || 0}d streak`)
            ),
            h(
              'button',
              {
                onClick: onLogout,
                className: 'px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-300 border border-rose-500/35 bg-rose-500/10 flex items-center gap-1.5',
              },
              h(Icon, { name: 'logout', size: 13 }),
              'Sign Out'
            )
          )
        )
    );
  };
})();
