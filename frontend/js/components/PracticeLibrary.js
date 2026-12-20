(function () {
  const h = React.createElement;
  const { useState, useMemo } = React;
  const Icon = window.CQIcon;
  const DiffBadge = window.CQDiffBadge;

  window.CQPracticeLibrary = function PracticeLibrary({ challenges, onSolveChallenge }) {
    const [search, setSearch] = useState('');
    const [difficulty, setDifficulty] = useState('ALL');
    const [status, setStatus] = useState('ALL');

    const filtered = useMemo(() => {
      return (challenges || []).filter((c) => {
        const matchSearch =
          !search.trim() ||
          c.title.toLowerCase().includes(search.toLowerCase()) ||
          c.category.toLowerCase().includes(search.toLowerCase());
        const matchDiff = difficulty === 'ALL' || c.difficulty.toLowerCase() === difficulty.toLowerCase();
        const matchStatus =
          status === 'ALL' ||
          (status === 'SOLVED' && c.solved) ||
          (status === 'OPEN' && !c.solved);
        return matchSearch && matchDiff && matchStatus;
      });
    }, [challenges, search, difficulty, status]);

    return h(
      'div',
      { className: 'space-y-6 animate-enter pb-10' },
      h(
        'div',
        { className: 'flex flex-col sm:flex-row sm:items-end justify-between gap-4' },
        h(
          'div',
          null,
          h('div', { className: 'text-[11px] font-mono uppercase tracking-widest text-cyan-300 mb-1' }, 'Practice Arena'),
          h('h1', { className: 'text-2xl sm:text-3xl font-bold text-white' }, 'Problem Library'),
          h('p', { className: 'text-xs sm:text-sm text-slate-400 mt-1' }, 'Browse curated C++17 coding challenges across algorithms, strings, DP, and number theory.')
        ),
        h('div', { className: 'text-xs font-mono text-slate-400 bg-slate-900/70 px-3.5 py-2 rounded-xl border border-white/10' },
          `${filtered.length} / ${(challenges || []).length} problems shown`
        )
      ),

      // Filter bar
      h(
        'div',
        { className: 'glass-panel rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center' },
        h(
          'div',
          { className: 'relative flex-1' },
          h(Icon, { name: 'search', size: 15, className: 'absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500' }),
          h('input', {
            type: 'text',
            value: search,
            onChange: (e) => setSearch(e.target.value),
            placeholder: 'Search title or topic (e.g. Palindrome, DP)...',
            className: 'w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400',
          })
        ),
        h(
          'div',
          { className: 'flex flex-wrap gap-2' },
          ['ALL', 'Easy', 'Medium', 'Hard'].map((d) =>
            h(
              'button',
              {
                key: d,
                onClick: () => setDifficulty(d),
                className: `px-3 py-1.5 rounded-xl text-xs font-mono font-semibold border transition-all ${
                  difficulty === d
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45'
                    : 'bg-slate-950/60 text-slate-400 border-white/10 hover:text-white'
                }`,
              },
              d
            )
          ),
          h(
            'select',
            {
              value: status,
              onChange: (e) => setStatus(e.target.value),
              className: 'px-3 py-1.5 rounded-xl bg-slate-950/60 border border-white/10 text-xs font-mono text-slate-200 outline-none',
            },
            h('option', { value: 'ALL' }, 'All Status'),
            h('option', { value: 'SOLVED' }, 'Solved Only'),
            h('option', { value: 'OPEN' }, 'Unsolved Only')
          )
        )
      ),

      // Problem Cards Grid
      h(
        'div',
        { className: 'grid md:grid-cols-2 xl:grid-cols-3 gap-4' },
        filtered.map((c) =>
          h(
            'div',
            {
              key: c.id,
              className: 'glass-panel glass-panel-hover rounded-2xl p-5 flex flex-col justify-between gap-4',
            },
            h(
              'div',
              { className: 'space-y-3' },
              h(
                'div',
                { className: 'flex items-center justify-between gap-2' },
                h('span', { className: 'text-[11px] font-mono text-slate-500' }, `#${String(c.id).padStart(2, '0')} • ${c.category}`),
                c.solved
                  ? h('span', { className: 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/35' },
                      h(Icon, { name: 'check', size: 10 }),
                      'SOLVED'
                    )
                  : h('span', { className: 'px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/5 text-slate-400 border border-white/10' }, 'OPEN')
              ),
              h('h3', { className: 'text-lg font-bold text-white' }, c.title),
              h('p', { className: 'text-xs text-slate-400 leading-relaxed line-clamp-2' }, c.description),
              h(
                'div',
                { className: 'flex items-center flex-wrap gap-2 pt-1' },
                h(DiffBadge, { difficulty: c.difficulty }),
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/10 border border-cyan-400/30 text-cyan-300' }, `${c.points} XP`),
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white/5 border border-white/10 text-slate-400' }, `${c.testCount} tests`),
                c.automated &&
                  h('span', { className: 'px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/15 border border-purple-400/35 text-purple-300 flex items-center gap-1' },
                    h(Icon, { name: 'sparkles', size: 10 }),
                    'AI'
                  )
              )
            ),
            h(
              'button',
              {
                onClick: () => onSolveChallenge(c),
                className: 'w-full py-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-bold flex items-center justify-center gap-2 transition-all',
              },
              h(Icon, { name: 'code', size: 14 }),
              c.solved ? 'Review / Re-submit' : 'Solve in Monaco IDE'
            )
          )
        )
      )
    );
  };
})();
