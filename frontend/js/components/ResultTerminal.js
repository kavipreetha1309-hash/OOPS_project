(function () {
  const h = React.createElement;
  const { useState, useEffect } = React;
  const Icon = window.CQIcon;
  const VerdictBadge = window.CQVerdictBadge;

  function renderDiffLines(expected, actual) {
    const expLines = (expected || '').replace(/\r\n/g, '\n').split('\n');
    const actLines = (actual || '').replace(/\r\n/g, '\n').split('\n');
    const maxLen = Math.max(expLines.length, actLines.length);
    const rows = [];
    for (let i = 0; i < maxLen; i++) {
      const e = expLines[i] !== undefined ? expLines[i] : '';
      const a = actLines[i] !== undefined ? actLines[i] : '';
      rows.push({ line: i + 1, expected: e, actual: a, match: e.trim() === a.trim() });
    }
    return rows;
  }

  window.CQResultTerminal = function ResultTerminal({ open, setOpen, result, loading, loadingMode }) {
    const [selectedIdx, setSelectedIdx] = useState(0);
    const [tab, setTab] = useState('cases'); // 'cases' | 'logs'

    useEffect(() => {
      if (result && result.submission && Array.isArray(result.submission.testResults)) {
        const firstFail = result.submission.testResults.findIndex((t) => t.status !== 'PASSED');
        setSelectedIdx(firstFail >= 0 ? firstFail : 0);
        setTab(result.submission.verdict === 'COMPILE_ERROR' ? 'logs' : 'cases');
      }
    }, [result]);

    if (!open && !loading) return null;

    const sub = result && result.submission;
    const tests = (sub && sub.testResults) || [];
    const activeTest = tests[selectedIdx] || null;
    const isAccepted = sub && sub.verdict === 'ACCEPTED';
    const borderColor = loading
      ? 'border-cyan-400/50'
      : isAccepted
      ? 'border-emerald-400/50'
      : sub && sub.verdict === 'COMPILE_ERROR'
      ? 'border-purple-400/50'
      : sub && sub.verdict === 'TIME_LIMIT_EXCEEDED'
      ? 'border-amber-400/50'
      : 'border-rose-400/50';

    return h(
      'div',
      {
        className: `fixed bottom-0 left-0 right-0 z-50 border-t-2 ${borderColor} bg-[#060A16]/96 backdrop-blur-2xl shadow-[0_-20px_60px_rgba(0,0,0,0.65)] terminal-slide-up`,
        style: { maxHeight: '46vh' },
      },
      // Header bar
      h(
        'div',
        { className: 'px-4 sm:px-6 h-12 border-b border-white/10 flex items-center justify-between gap-3' },
        h(
          'div',
          { className: 'flex items-center gap-3 min-w-0' },
          h(Icon, { name: 'terminal', size: 15, className: isAccepted ? 'text-emerald-400' : 'text-cyan-400' }),
          h('span', { className: 'text-xs font-mono font-bold uppercase tracking-wider text-slate-200 hidden sm:inline' }, 'Judge Terminal'),
          loading
            ? h(
                'span',
                { className: 'inline-flex items-center gap-2 text-xs font-mono text-cyan-300' },
                h('span', { className: 'w-3 h-3 border-2 border-cyan-300/30 border-t-cyan-300 rounded-full animate-spin' }),
                loadingMode === 'run' ? 'Compiling & running sample tests...' : 'Compiling with g++17 & evaluating all tests...'
              )
            : sub &&
              h(
                'div',
                { className: 'flex items-center gap-2.5 flex-wrap' },
                h(VerdictBadge, { verdict: sub.verdict }),
                h('span', { className: 'text-[11px] font-mono text-slate-400' }, `${sub.passed}/${sub.total} passed`),
                sub.runtimeMs > 0 &&
                  h('span', { className: 'text-[11px] font-mono text-cyan-300' }, `${sub.runtimeMs} ms`),
                result.awardedPoints &&
                  h('span', { className: 'text-[11px] font-mono font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/35' }, `+${sub.points} XP!`),
                result.mode === 'run' &&
                  h('span', { className: 'text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/10 text-slate-300' }, 'Sample Run')
              )
        ),

        h(
          'div',
          { className: 'flex items-center gap-2 shrink-0' },
          !loading &&
            sub &&
            h(
              'div',
              { className: 'flex bg-slate-900/80 p-0.5 rounded-lg border border-white/10 text-[11px] font-mono' },
              h(
                'button',
                {
                  onClick: () => setTab('cases'),
                  className: `px-2.5 py-1 rounded-md ${tab === 'cases' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'}`,
                },
                'Diff View'
              ),
              h(
                'button',
                {
                  onClick: () => setTab('logs'),
                  className: `px-2.5 py-1 rounded-md ${tab === 'logs' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'}`,
                },
                'Raw Logs'
              )
            ),
          h(
            'button',
            {
              onClick: () => setOpen(false),
              className: 'p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10',
              title: 'Close terminal',
            },
            h(Icon, { name: 'chevronDown', size: 16 })
          )
        )
      ),

      // Body
      h(
        'div',
        { className: 'p-4 sm:px-6 overflow-y-auto', style: { maxHeight: 'calc(46vh - 3rem)' } },
        loading
          ? h(
              'div',
              { className: 'py-6 space-y-2 font-mono text-xs text-slate-400' },
              h('div', { className: 'text-cyan-400' }, '$ g++ -std=c++17 -O2 -Wall solution.cpp -o solution.exe'),
              h('div', { className: 'animate-pulse text-slate-500' }, '> Executing sandboxed process with strict time limit...')
            )
          : !sub
          ? h('div', { className: 'text-xs font-mono text-slate-500 py-4' }, 'No output yet.')
          : tab === 'logs' || sub.verdict === 'COMPILE_ERROR'
          ? h(
              'div',
              { className: 'space-y-3 font-mono text-xs' },
              h('div', { className: 'text-slate-400' }, `$ judge --challenge-id=${sub.challengeId} --verdict=${sub.verdict} --mode=${result.mode}`),
              sub.errorMessage
                ? h(
                    'pre',
                    { className: 'p-3.5 rounded-xl bg-rose-950/35 border border-rose-500/35 text-rose-200 whitespace-pre-wrap overflow-x-auto leading-relaxed' },
                    sub.errorMessage
                  )
                : h(
                    'div',
                    { className: 'p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/35 text-emerald-300' },
                    `✓ All ${sub.passed}/${sub.total} test cases passed in max ${sub.runtimeMs} ms. ${result.alreadySolved && result.mode === 'submit' ? '(Already solved previously — no duplicate XP awarded.)' : ''}`
                  ),
              tests.map((t) =>
                h(
                  'div',
                  { key: t.index, className: 'flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900/60 border border-white/5' },
                  h('span', { className: t.status === 'PASSED' ? 'text-emerald-300' : 'text-rose-300' },
                    `${t.status === 'PASSED' ? '[PASS]' : `[${t.status}]`} Test Case #${t.index}${t.isSample ? ' (sample)' : ' (hidden)'}`
                  ),
                  h('span', { className: 'text-slate-500' }, `${t.runtimeMs} ms`)
                )
              )
            )
          : h(
              'div',
              { className: 'space-y-3' },
              // Test case pills
              h(
                'div',
                { className: 'flex items-center gap-2 flex-wrap' },
                tests.map((t, idx) =>
                  h(
                    'button',
                    {
                      key: t.index,
                      onClick: () => setSelectedIdx(idx),
                      className: `px-3 py-1.5 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 border transition-all ${
                        idx === selectedIdx
                          ? t.status === 'PASSED'
                            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                            : 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                          : 'bg-slate-900/70 text-slate-400 border-white/10 hover:text-white'
                      }`,
                    },
                    h(Icon, { name: t.status === 'PASSED' ? 'check' : 'x', size: 12 }),
                    `Case #${t.index}`,
                    h('span', { className: 'text-[10px] opacity-70' }, `${t.runtimeMs}ms`)
                  )
                )
              ),

              // Active test case diff panel
              activeTest &&
                h(
                  'div',
                  { className: 'grid md:grid-cols-3 gap-3 font-mono text-xs' },
                  h(
                    'div',
                    { className: 'rounded-xl bg-slate-900/70 border border-white/10 overflow-hidden' },
                    h('div', { className: 'px-3 py-1.5 border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400 bg-white/5' }, 'Input (stdin)'),
                    h('pre', { className: 'p-3 text-slate-200 whitespace-pre-wrap break-all' }, activeTest.input || '(empty)')
                  ),
                  h(
                    'div',
                    { className: 'rounded-xl border border-emerald-500/25 overflow-hidden diff-expected' },
                    h('div', { className: 'px-3 py-1.5 border-b border-emerald-500/20 text-[10px] uppercase tracking-wider text-emerald-300 bg-emerald-500/10' }, 'Expected Output'),
                    h(
                      'div',
                      { className: 'p-2.5 space-y-0.5' },
                      renderDiffLines(activeTest.expected, activeTest.actual).map((row) =>
                        h(
                          'div',
                          { key: row.line, className: 'flex gap-2' },
                          h('span', { className: 'text-emerald-500/60 select-none w-5 text-right shrink-0' }, row.line),
                          h('span', { className: 'text-emerald-200 whitespace-pre-wrap break-all' }, row.expected || ' ')
                        )
                      )
                    )
                  ),
                  h(
                    'div',
                    {
                      className: `rounded-xl border overflow-hidden ${
                        activeTest.status === 'PASSED'
                          ? 'border-emerald-500/25 diff-actual-ok'
                          : 'border-rose-500/35 diff-actual-err'
                      }`,
                    },
                    h(
                      'div',
                      {
                        className: `px-3 py-1.5 border-b text-[10px] uppercase tracking-wider flex items-center justify-between ${
                          activeTest.status === 'PASSED'
                            ? 'border-emerald-500/20 text-emerald-300 bg-emerald-500/10'
                            : 'border-rose-500/25 text-rose-300 bg-rose-500/10'
                        }`,
                      },
                      h('span', null, 'Your Output (Diff)'),
                      h('span', null, activeTest.status)
                    ),
                    h(
                      'div',
                      { className: 'p-2.5 space-y-0.5' },
                      renderDiffLines(activeTest.expected, activeTest.actual).map((row) =>
                        h(
                          'div',
                          { key: row.line, className: `flex gap-2 rounded px-1 ${row.match ? '' : 'bg-rose-500/20'}` },
                          h('span', { className: `${row.match ? 'text-emerald-500/60' : 'text-rose-400'} select-none w-5 text-right shrink-0` }, row.match ? row.line : '!'),
                          h('span', { className: `${row.match ? 'text-emerald-200' : 'text-rose-200 font-semibold'} whitespace-pre-wrap break-all` }, row.actual || '(empty)')
                        )
                      )
                    )
                  )
                )
            )
      )
    );
  };
})();
