(function () {
  const h = React.createElement;
  const { useState } = React;
  const Icon = window.CQIcon;
  const VerdictBadge = window.CQVerdictBadge;

  window.CQSubmissionHistory = function SubmissionHistory({ submissions, onRefresh }) {
    const [selectedSub, setSelectedSub] = useState(null);
    const list = submissions || [];

    return h(
      'div',
      { className: 'space-y-6 animate-enter pb-10' },
      h(
        'div',
        { className: 'flex flex-col sm:flex-row sm:items-end justify-between gap-4' },
        h(
          'div',
          null,
          h('div', { className: 'text-[11px] font-mono uppercase tracking-widest text-cyan-300 mb-1' }, 'Audit Trail'),
          h('h1', { className: 'text-2xl sm:text-3xl font-bold text-white' }, 'Submission History'),
          h('p', { className: 'text-xs sm:text-sm text-slate-400 mt-1' }, 'Review verdicts, execution times, and inspect your submitted C++ source code.')
        ),
        h(
          'button',
          {
            onClick: onRefresh,
            className: 'px-4 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono text-slate-200 flex items-center gap-2 self-start sm:self-auto',
          },
          h(Icon, { name: 'rotate', size: 13 }),
          'Refresh'
        )
      ),

      h(
        'div',
        { className: 'glass-panel rounded-3xl overflow-hidden' },
        list.length === 0
          ? h('div', { className: 'p-12 text-center text-sm font-mono text-slate-500' }, 'No submissions recorded yet.')
          : h(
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
                    h('th', { className: 'px-5 py-3.5' }, '#ID'),
                    h('th', { className: 'px-5 py-3.5' }, 'Challenge'),
                    h('th', { className: 'px-5 py-3.5' }, 'Attempt'),
                    h('th', { className: 'px-5 py-3.5' }, 'Verdict'),
                    h('th', { className: 'px-5 py-3.5' }, 'Tests'),
                    h('th', { className: 'px-5 py-3.5' }, 'Runtime'),
                    h('th', { className: 'px-5 py-3.5' }, 'XP'),
                    h('th', { className: 'px-5 py-3.5' }, 'Timestamp'),
                    h('th', { className: 'px-5 py-3.5 text-right' }, 'Code')
                  )
                ),
                h(
                  'tbody',
                  { className: 'divide-y divide-white/5 font-mono' },
                  list.map((s) =>
                    h(
                      'tr',
                      { key: s.id, className: 'hover:bg-white/5 transition-colors' },
                      h('td', { className: 'px-5 py-3.5 text-slate-500' }, `#${s.id}`),
                      h('td', { className: 'px-5 py-3.5 font-sans font-semibold text-white' }, s.challengeTitle),
                      h('td', { className: 'px-5 py-3.5 text-slate-400' }, `#${s.attempt}`),
                      h('td', { className: 'px-5 py-3.5' }, h(VerdictBadge, { verdict: s.verdict })),
                      h('td', { className: 'px-5 py-3.5 text-slate-300' }, `${s.passed}/${s.total}`),
                      h('td', { className: 'px-5 py-3.5 text-cyan-300' }, s.runtimeMs > 0 ? `${s.runtimeMs} ms` : '—'),
                      h('td', { className: 'px-5 py-3.5 text-emerald-300 font-bold' }, s.points > 0 ? `+${s.points}` : '0'),
                      h('td', { className: 'px-5 py-3.5 text-slate-500 whitespace-nowrap' }, `${s.date} ${s.time}`),
                      h('td', { className: 'px-5 py-3.5 text-right' },
                        h(
                          'button',
                          {
                            onClick: () => setSelectedSub(s),
                            className: 'px-2.5 py-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 inline-flex items-center gap-1',
                          },
                          h(Icon, { name: 'eye', size: 12 }),
                          'View'
                        )
                      )
                    )
                  )
                )
              )
            )
      ),

      // Code Viewer Modal
      selectedSub &&
        h(
          'div',
          {
            className: 'fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4',
            onClick: () => setSelectedSub(null),
          },
          h(
            'div',
            {
              className: 'w-full max-w-3xl glass-panel neon-border rounded-3xl overflow-hidden animate-enter',
              onClick: (e) => e.stopPropagation(),
            },
            h(
              'div',
              { className: 'px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3' },
              h(
                'div',
                { className: 'flex items-center gap-3 flex-wrap' },
                h('h3', { className: 'font-bold text-white' }, `Submission #${selectedSub.id} — ${selectedSub.challengeTitle}`),
                h(VerdictBadge, { verdict: selectedSub.verdict })
              ),
              h(
                'button',
                { onClick: () => setSelectedSub(null), className: 'p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10' },
                h(Icon, { name: 'x', size: 18 })
              )
            ),
            selectedSub.errorMessage &&
              h('div', { className: 'px-5 py-2.5 bg-rose-950/40 border-b border-rose-500/25 text-xs font-mono text-rose-200' }, selectedSub.errorMessage),
            h(
              'pre',
              { className: 'p-5 bg-[#070C18] text-xs font-mono text-slate-200 overflow-auto max-h-[60vh] leading-relaxed' },
              selectedSub.code || '// Source code unavailable for this entry.'
            )
          )
        )
    );
  };
})();
