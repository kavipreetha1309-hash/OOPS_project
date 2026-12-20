(function () {
  const h = React.createElement;
  const Icon = window.CQIcon;

  const BADGE_STYLES = {
    'First Blood': { cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40', icon: 'flame' },
    'Fastest Solution': { cls: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40', icon: 'zap' },
    'Streak Master': { cls: 'bg-amber-500/15 text-amber-300 border-amber-400/40', icon: 'award' },
    'Top Coder': { cls: 'bg-purple-500/15 text-purple-200 border-purple-400/40', icon: 'trophy' },
  };

  function BadgePill({ label }) {
    const cfg = BADGE_STYLES[label] || { cls: 'bg-white/10 text-slate-300 border-white/15', icon: 'award' };
    return h(
      'span',
      { className: `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border whitespace-nowrap ${cfg.cls}` },
      h(Icon, { name: cfg.icon, size: 10 }),
      label
    );
  }

  window.CQLeaderboard = function Leaderboard({ entries, currentUser, onRefresh }) {
    const list = entries || [];
    const top3 = list.slice(0, 3);

    const podiumOrder = top3.length >= 3 ? [top3[1], top3[0], top3[2]] : top3;

    return h(
      'div',
      { className: 'space-y-6 animate-enter pb-10' },
      h(
        'div',
        { className: 'flex flex-col sm:flex-row sm:items-end justify-between gap-4' },
        h(
          'div',
          null,
          h('div', { className: 'text-[11px] font-mono uppercase tracking-widest neon-text mb-1' }, 'RankingRegistry<int> Live'),
          h('h1', { className: 'text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5' },
            h(Icon, { name: 'trophy', size: 26, className: 'text-amber-400' }),
            'Global Leaderboard'
          ),
          h('p', { className: 'text-xs sm:text-sm text-slate-400 mt-1' }, 'Live rankings sorted by XP points, with First Blood and Fastest Solution honors.')
        ),
        h(
          'button',
          {
            onClick: onRefresh,
            className: 'px-4 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono text-slate-200 flex items-center gap-2 self-start sm:self-auto',
          },
          h(Icon, { name: 'rotate', size: 13 }),
          'Refresh Rankings'
        )
      ),

      // Top 3 Glassmorphism Podium
      top3.length > 0 &&
        h(
          'div',
          { className: 'grid md:grid-cols-3 gap-4 items-end' },
          podiumOrder.map((p) => {
            const isFirst = p.rank === 1;
            const ringCls =
              p.rank === 1
                ? 'border-amber-400/50 shadow-[0_0_34px_rgba(245,158,11,0.22)] md:pb-8 md:-mt-3'
                : p.rank === 2
                ? 'border-cyan-400/40 shadow-[0_0_24px_rgba(0,212,255,0.16)]'
                : 'border-purple-400/35 shadow-[0_0_24px_rgba(168,85,247,0.16)]';
            const medalCls =
              p.rank === 1
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                : p.rank === 2
                ? 'bg-slate-400/20 text-slate-200 border-slate-300/40'
                : 'bg-orange-500/20 text-orange-300 border-orange-400/40';

            return h(
              'div',
              { key: p.id, className: `glass-panel glass-panel-hover rounded-3xl p-5 sm:p-6 text-center space-y-3 border ${ringCls}` },
              h(
                'div',
                { className: `w-12 h-12 mx-auto rounded-2xl border flex items-center justify-center font-mono font-bold text-lg ${medalCls}` },
                `#${p.rank}`
              ),
              h(
                'div',
                null,
                h('div', { className: 'text-lg font-bold text-white' }, p.fullName),
                h('div', { className: 'text-[11px] font-mono text-slate-400' }, `@${p.username} • LVL ${p.level}`)
              ),
              h('div', { className: `${isFirst ? 'text-3xl text-amber-300' : 'text-2xl text-cyan-300'} font-bold font-mono` },
                `${p.points} `,
                h('span', { className: 'text-xs text-slate-400' }, 'XP')
              ),
              h('div', { className: 'flex items-center justify-center gap-3 text-[11px] font-mono text-slate-400' },
                h('span', null, `${p.solvedChallenges} solved`),
                h('span', null, '•'),
                h('span', { className: 'text-amber-300 flex items-center gap-1' }, h(Icon, { name: 'flame', size: 11 }), `${p.streak}d`)
              ),
              p.badges &&
                p.badges.length > 0 &&
                h(
                  'div',
                  { className: 'flex flex-wrap justify-center gap-1.5 pt-1' },
                  p.badges.map((b) => h(BadgePill, { key: b, label: b }))
                )
            );
          })
        ),

      // Full Ranking Table
      h(
        'div',
        { className: 'glass-panel rounded-3xl overflow-hidden' },
        h(
          'div',
          { className: 'table-scroll' },
          h(
            'table',
            { className: 'w-full text-left text-xs' },
            h(
              'thead',
              { className: 'bg-slate-950/60 text-[11px] font-mono uppercase tracking-wider text-slate-400 border-b border-white/10' },
              h(
                'tr',
                null,
                h('th', { className: 'px-5 py-3.5' }, 'Rank'),
                h('th', { className: 'px-5 py-3.5' }, 'Coder'),
                h('th', { className: 'px-5 py-3.5' }, 'Points'),
                h('th', { className: 'px-5 py-3.5' }, 'Solved'),
                h('th', { className: 'px-5 py-3.5' }, 'Accuracy'),
                h('th', { className: 'px-5 py-3.5' }, 'Best Time'),
                h('th', { className: 'px-5 py-3.5' }, 'Streak'),
                h('th', { className: 'px-5 py-3.5' }, 'Honors & Badges')
              )
            ),
            h(
              'tbody',
              { className: 'divide-y divide-white/5' },
              list.map((row) => {
                const isMe = currentUser && currentUser.id === row.id;
                return h(
                  'tr',
                  {
                    key: row.id,
                    className={`transition-colors ${
                      isMe ? 'bg-cyan-500/10 hover:bg-cyan-500/15' : 'hover:bg-white/5'
                    }`,
                  },
                  h('td', { className: 'px-5 py-4 font-mono font-bold' },
                    h('span', { className: row.rank <= 3 ? 'text-amber-300 text-sm' : 'text-slate-400' }, `#${row.rank}`)
                  ),
                  h('td', { className: 'px-5 py-4' },
                    h('div', { className: 'flex items-center gap-2.5' },
                      h('div', { className: 'w-8 h-8 rounded-xl bg-slate-800/90 border border-white/10 flex items-center justify-center font-mono font-bold text-xs text-cyan-300' },
                        row.fullName.charAt(0).toUpperCase()
                      ),
                      h('div', null,
                        h('div', { className: 'font-bold text-white flex items-center gap-1.5' },
                          row.fullName,
                          isMe && h('span', { className: 'text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' }, 'YOU')
                        ),
                        h('div', { className: 'text-[10px] font-mono text-slate-500' }, `@${row.username} • ${row.id}`)
                      )
                    )
                  ),
                  h('td', { className: 'px-5 py-4 font-mono font-bold text-cyan-300 text-sm' }, `${row.points} XP`),
                  h('td', { className: 'px-5 py-4 font-mono text-slate-200' }, row.solvedChallenges),
                  h('td', { className: 'px-5 py-4 font-mono text-slate-300' }, `${row.accuracy}%`),
                  h('td', { className: 'px-5 py-4 font-mono text-emerald-300' }, row.bestRuntimeMs > 0 ? `${row.bestRuntimeMs} ms` : '—'),
                  h('td', { className: 'px-5 py-4 font-mono text-amber-300' },
                    h('span', { className: 'inline-flex items-center gap-1' }, h(Icon, { name: 'flame', size: 12 }), `${row.streak}d`)
                  ),
                  h('td', { className: 'px-5 py-4' },
                    h(
                      'div',
                      { className: 'flex flex-wrap gap-1.5' },
                      row.badges && row.badges.length > 0
                        ? row.badges.map((b) => h(BadgePill, { key: b, label: b }))
                        : h('span', { className: 'text-[11px] font-mono text-slate-600' }, '—')
                    )
                  )
                );
              })
            )
          )
        )
      )
    );
  };
})();
