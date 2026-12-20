(function () {
  const h = React.createElement;
  const Icon = window.CQIcon;
  const DiffBadge = window.CQDiffBadge;
  const VerdictBadge = window.CQVerdictBadge;

  window.CQStudentDashboard = function StudentDashboard({
    user,
    meta,
    todayChallenge,
    challenges,
    submissions,
    onSolveChallenge,
    onNavigate,
  }) {
    const level = user.level || 1;
    const levelXp = user.levelXp || 0;
    const nextLevelXp = user.nextLevelXp || 150;
    const xpPercent = Math.min(100, Math.round((levelXp / nextLevelXp) * 100));
    const solvedTotal = user.solvedChallenges || 0;
    const challengeTotal = (challenges && challenges.length) || meta.totalChallenges || 6;
    const streak = user.streak || 0;

    // 7-day streak visualizer dots
    const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const activeCount = Math.min(7, Math.max(0, streak));

    return h(
      'div',
      { className: 'space-y-6 animate-enter pb-10' },

      // Greeting & XP Bar Row
      h(
        'div',
        { className: 'grid lg:grid-cols-12 gap-5' },
        // Welcome + XP Progress Card
        h(
          'div',
          { className: 'lg:col-span-8 glass-panel neon-border rounded-3xl p-6 sm:p-7 relative overflow-hidden' },
          h('div', { className: 'absolute -top-24 -right-24 w-64 h-64 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none' }),
          h(
            'div',
            { className: 'relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6' },
            h(
              'div',
              null,
              h('div', { className: 'text-[11px] font-mono uppercase tracking-widest text-cyan-300 mb-1.5 flex items-center gap-1.5' },
                h(Icon, { name: 'sparkles', size: 12 }),
                'Student Command Center'
              ),
              h('h1', { className: 'text-2xl sm:text-3xl font-bold text-white tracking-tight' },
                'Welcome back, ',
                h('span', { className: 'neon-text' }, user.fullName.split(' ')[0]),
                '!'
              ),
              h('p', { className: 'text-xs sm:text-sm text-slate-400 mt-1' },
                `Student ID ${user.id} • Rank #${meta.rank || '-'} of ${meta.totalStudents || '-'} active coders`
              )
            ),
            h(
              'div',
              { className: 'flex items-center gap-3 bg-slate-950/65 border border-white/10 rounded-2xl px-4 py-3 shrink-0' },
              h(
                'div',
                { className: 'w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/25 to-purple-500/25 border border-cyan-400/40 flex items-center justify-center font-mono font-bold text-lg text-cyan-200' },
                `L${level}`
              ),
              h(
                'div',
                null,
                h('div', { className: 'text-[10px] font-mono uppercase tracking-wider text-slate-400' }, 'Total Score'),
                h('div', { className: 'text-xl font-bold font-mono text-white' }, `${user.points || 0} `, h('span', { className: 'text-xs text-cyan-300' }, 'XP'))
              )
            )
          ),

          // XP Progress Bar
          h(
            'div',
            { className: 'relative space-y-2' },
            h(
              'div',
              { className: 'flex items-center justify-between text-xs font-mono' },
              h('span', { className: 'text-slate-300' }, `Level ${level} Progress`),
              h('span', { className: 'text-cyan-300' }, `${levelXp} / ${nextLevelXp} XP (${xpPercent}%)`)
            ),
            h(
              'div',
              { className: 'h-3 rounded-full bg-slate-950/80 border border-white/10 overflow-hidden' },
              h('div', { className: 'h-full rounded-full xp-bar-fill transition-all duration-700', style: { width: `${Math.max(4, xpPercent)}%` } })
            ),
            h('div', { className: 'flex items-center justify-between text-[11px] font-mono text-slate-500' },
              h('span', null, `${nextLevelXp - levelXp} XP needed to reach Level ${level + 1}`),
              h('span', null, `${solvedTotal}/${challengeTotal} Challenges Solved`)
            )
          )
        ),

        // Daily Streak Card
        h(
          'div',
          { className: 'lg:col-span-4 glass-panel rounded-3xl p-6 flex flex-col justify-between relative overflow-hidden' },
          h('div', { className: 'absolute -bottom-16 -right-16 w-48 h-48 rounded-full bg-amber-500/12 blur-3xl pointer-events-none' }),
          h(
            'div',
            { className: 'relative flex items-start justify-between' },
            h(
              'div',
              null,
              h('div', { className: 'text-[11px] font-mono uppercase tracking-widest text-amber-300 mb-1' }, 'Daily Streak'),
              h('div', { className: 'text-4xl font-bold font-mono text-white flex items-baseline gap-2' },
                streak,
                h('span', { className: 'text-sm text-amber-300 font-semibold' }, streak === 1 ? 'DAY' : 'DAYS')
              )
            ),
            h(
              'div',
              { className: 'w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shadow-[0_0_24px_rgba(245,158,11,0.22)]' },
              h(Icon, { name: 'flame', size: 24 })
            )
          ),
          h(
            'div',
            { className: 'relative mt-5' },
            h(
              'div',
              { className: 'grid grid-cols-7 gap-1.5' },
              days.map((d, i) => {
                const lit = i >= 7 - activeCount;
                return h(
                  'div',
                  {
                    key: i,
                    className: `h-9 rounded-xl flex items-center justify-center text-[11px] font-mono font-bold border transition-all ${
                      lit
                        ? 'bg-amber-500/20 border-amber-400/45 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                        : 'bg-slate-950/60 border-white/10 text-slate-600'
                    }`,
                  },
                  d
                );
              })
            ),
            h('p', { className: 'text-[11px] text-slate-400 mt-3' },
              streak >= 7 ? 'Streak Master badge unlocked! Keep solving daily.' : 'Solve a challenge today to keep your flame alive.'
            )
          )
        )
      ),

      // Featured Challenge of the Day
      todayChallenge &&
        h(
          'div',
          { className: 'glass-panel glass-panel-hover rounded-3xl p-6 sm:p-7 border-cyan-500/30 relative overflow-hidden' },
          h('div', { className: 'absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent' }),
          h(
            'div',
            { className: 'flex flex-col lg:flex-row lg:items-center justify-between gap-6' },
            h(
              'div',
              { className: 'space-y-3 max-w-2xl' },
              h(
                'div',
                { className: 'flex items-center flex-wrap gap-2' },
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 uppercase tracking-wider' },
                  'Challenge of the Day'
                ),
                h(DiffBadge, { difficulty: todayChallenge.difficulty }),
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white/5 border border-white/10 text-slate-300' }, todayChallenge.category),
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-purple-500/15 border border-purple-400/35 text-purple-200' }, `+${todayChallenge.points} XP`),
                todayChallenge.solved &&
                  h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center gap-1' },
                    h(Icon, { name: 'check', size: 11 }),
                    'Completed'
                  )
              ),
              h('h2', { className: 'text-2xl font-bold text-white' }, `#${todayChallenge.id} — ${todayChallenge.title}`),
              h('p', { className: 'text-sm text-slate-300 leading-relaxed' }, todayChallenge.description),
              h(
                'div',
                { className: 'flex items-center gap-5 text-xs font-mono text-slate-400 pt-1' },
                h('span', { className: 'flex items-center gap-1.5' }, h(Icon, { name: 'clock', size: 13 }), `${todayChallenge.timeLimit}s / test`),
                h('span', { className: 'flex items-center gap-1.5' }, h(Icon, { name: 'cpu', size: 13 }), `${todayChallenge.testCount} test cases`),
                h('span', null, `Your attempts: ${todayChallenge.attempts || 0}`)
              )
            ),
            h(
              'div',
              { className: 'flex sm:flex-row lg:flex-col gap-2.5 shrink-0' },
              h(
                'button',
                {
                  onClick: () => onSolveChallenge(todayChallenge),
                  className: 'px-6 py-3 rounded-xl neon-btn text-sm flex items-center justify-center gap-2',
                },
                h(Icon, { name: 'code', size: 16 }),
                todayChallenge.solved ? 'Open in IDE' : 'Solve Challenge'
              ),
              h(
                'button',
                {
                  onClick: () => onNavigate('library'),
                  className: 'px-6 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors',
                },
                h(Icon, { name: 'book', size: 14 }),
                'Browse Library'
              )
            )
          )
        ),

      // Quick Stats Row
      h(
        'div',
        { className: 'grid grid-cols-2 lg:grid-cols-4 gap-4' },
        [
          { label: 'Global Rank', value: `#${meta.rank || '-'}`, sub: `of ${meta.totalStudents || '-'} students`, icon: 'trophy', color: 'text-amber-300 bg-amber-500/10 border-amber-400/30' },
          { label: 'Problems Solved', value: `${solvedTotal}/${challengeTotal}`, sub: `${Math.round((solvedTotal / Math.max(1, challengeTotal)) * 100)}% complete`, icon: 'checkCircle', color: 'text-emerald-300 bg-emerald-500/10 border-emerald-400/30' },
          { label: 'Accuracy Rate', value: `${meta.accuracy || 0}%`, sub: `${user.totalSubmissions || 0} total attempts`, icon: 'zap', color: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/30' },
          { label: 'Current Level', value: `LVL ${level}`, sub: `${nextLevelXp - levelXp} XP to next`, icon: 'award', color: 'text-purple-300 bg-purple-500/10 border-purple-400/30' },
        ].map((st) =>
          h(
            'div',
            { key: st.label, className: 'glass-panel glass-panel-hover rounded-2xl p-4 sm:p-5 space-y-3' },
            h(
              'div',
              { className: 'flex items-center justify-between' },
              h('span', { className: 'text-[11px] font-mono uppercase tracking-wider text-slate-400' }, st.label),
              h('div', { className: `p-2 rounded-lg border ${st.color}` }, h(Icon, { name: st.icon, size: 15 }))
            ),
            h(
              'div',
              null,
              h('div', { className: 'text-2xl font-bold font-mono text-white' }, st.value),
              h('div', { className: 'text-[11px] text-slate-500 mt-0.5' }, st.sub)
            )
          )
        )
      ),

      // Recent Submissions Preview
      h(
        'div',
        { className: 'glass-panel rounded-3xl p-5 sm:p-6' },
        h(
          'div',
          { className: 'flex items-center justify-between mb-4' },
          h(
            'h3',
            { className: 'text-base font-bold text-white flex items-center gap-2' },
            h(Icon, { name: 'history', size: 16, className: 'text-cyan-400' }),
            'Recent Submissions'
          ),
          h(
            'button',
            {
              onClick: () => onNavigate('history'),
              className: 'text-xs font-mono text-cyan-300 hover:underline flex items-center gap-1',
            },
            'View all',
            h(Icon, { name: 'chevronRight', size: 13 })
          )
        ),
        !submissions || submissions.length === 0
          ? h('div', { className: 'text-sm text-slate-500 py-6 text-center font-mono' }, 'No submissions yet — launch the IDE and solve your first C++ problem!')
          : h(
              'div',
              { className: 'table-scroll' },
              h(
                'table',
                { className: 'w-full text-left text-xs' },
                h(
                  'thead',
                  { className: 'text-[11px] font-mono uppercase tracking-wider text-slate-400 border-b border-white/10' },
                  h(
                    'tr',
                    null,
                    h('th', { className: 'py-2.5 pr-4' }, 'Challenge'),
                    h('th', { className: 'py-2.5 pr-4' }, 'Verdict'),
                    h('th', { className: 'py-2.5 pr-4' }, 'Tests'),
                    h('th', { className: 'py-2.5 pr-4' }, 'Runtime'),
                    h('th', { className: 'py-2.5 text-right' }, 'Date')
                  )
                ),
                h(
                  'tbody',
                  { className: 'divide-y divide-white/5 font-mono' },
                  submissions.slice(0, 5).map((s) =>
                    h(
                      'tr',
                      { key: s.id, className: 'hover:bg-white/5 transition-colors' },
                      h('td', { className: 'py-3 pr-4 font-sans font-semibold text-white' }, s.challengeTitle),
                      h('td', { className: 'py-3 pr-4' }, h(VerdictBadge, { verdict: s.verdict })),
                      h('td', { className: 'py-3 pr-4 text-slate-300' }, `${s.passed}/${s.total}`),
                      h('td', { className: 'py-3 pr-4 text-cyan-300' }, s.runtimeMs > 0 ? `${s.runtimeMs} ms` : '—'),
                      h('td', { className: 'py-3 text-right text-slate-500' }, `${s.date} ${s.time}`)
                    )
                  )
                )
              )
            )
      )
    );
  };
})();
