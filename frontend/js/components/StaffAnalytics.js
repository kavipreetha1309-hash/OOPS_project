(function () {
  const h = React.createElement;
  const { useState, useEffect, useRef } = React;
  const Icon = window.CQIcon;
  const DiffBadge = window.CQDiffBadge;
  const VerdictBadge = window.CQVerdictBadge;

  function ChartBox({ config, height = 240 }) {
    const canvasRef = useRef(null);
    const chartRef = useRef(null);

    useEffect(() => {
      if (!window.Chart || !canvasRef.current || !config) return;
      if (chartRef.current) chartRef.current.destroy();
      chartRef.current = new window.Chart(canvasRef.current, config);
      return () => {
        if (chartRef.current) {
          chartRef.current.destroy();
          chartRef.current = null;
        }
      };
    }, [JSON.stringify(config)]);

    if (!window.Chart) {
      return h('div', { className: 'text-xs font-mono text-slate-500 py-10 text-center' }, 'Charts require Chart.js CDN (offline fallback active).');
    }
    return h('div', { style: { height: `${height}px`, position: 'relative' } }, h('canvas', { ref: canvasRef }));
  }

  window.CQStaffAnalytics = function StaffAnalytics({ onRefreshAll }) {
    const [tab, setTab] = useState('overview'); // overview | students | submissions | create
    const [analytics, setAnalytics] = useState(null);
    const [students, setStudents] = useState([]);
    const [allSubs, setAllSubs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState('');
    const [genLoading, setGenLoading] = useState(false);

    // Manual Challenge Form
    const [form, setForm] = useState({
      title: '',
      description: '',
      difficulty: 'Medium',
      category: 'Algorithms',
      points: 75,
      timeLimit: 2,
      constraints: '1 <= N <= 10^5',
      starterCode: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution here\n    \n    return 0;\n}\n',
      testCases: [{ input: '5', expected: '10' }],
    });

    const loadData = async () => {
      setLoading(true);
      try {
        const [a, st, sb] = await Promise.all([
          window.CQApi.staffAnalytics(),
          window.CQApi.staffStudents(),
          window.CQApi.allSubmissions(),
        ]);
        setAnalytics(a);
        setStudents(st);
        setAllSubs(sb);
      } catch (err) {
        setNotice(`Error: ${err.message}`);
      } finally {
        setLoading(false);
      }
    };

    useEffect(() => {
      loadData();
    }, []);

    const handleAIGenerate = async () => {
      setGenLoading(true);
      setNotice('');
      try {
        const created = await window.CQApi.generateChallenge();
        setNotice(`AI Challenge published immediately: "${created.title}" (#${created.id}, ${created.points} XP)`);
        await loadData();
        if (onRefreshAll) onRefreshAll();
      } catch (err) {
        setNotice(`AI generation failed: ${err.message}`);
      } finally {
        setGenLoading(false);
      }
    };

    const handleCreateManual = async (e) => {
      e.preventDefault();
      setNotice('');
      try {
        const created = await window.CQApi.createChallenge({
          ...form,
          points: Number(form.points),
          timeLimit: Number(form.timeLimit),
        });
        setNotice(`Published Challenge #${created.id}: "${created.title}" to Student View!`);
        setForm({
          title: '',
          description: '',
          difficulty: 'Medium',
          category: 'Algorithms',
          points: 75,
          timeLimit: 2,
          constraints: '1 <= N <= 10^5',
          starterCode: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your solution here\n    \n    return 0;\n}\n',
          testCases: [{ input: '', expected: '' }],
        });
        await loadData();
        if (onRefreshAll) onRefreshAll();
      } catch (err) {
        setNotice(`Error: ${err.message}`);
      }
    };

    const volumeConfig = analytics
      ? {
          type: 'line',
          data: {
            labels: analytics.dailyVolume.map((d) => d.label),
            datasets: [
              {
                label: 'Total Submissions',
                data: analytics.dailyVolume.map((d) => d.total),
                borderColor: '#10B981',
                backgroundColor: 'rgba(16, 185, 129, 0.16)',
                fill: true,
                tension: 0.38,
                borderWidth: 2.5,
                pointBackgroundColor: '#10B981',
              },
              {
                label: 'Accepted',
                data: analytics.dailyVolume.map((d) => d.accepted),
                borderColor: '#00D4FF',
                backgroundColor: 'rgba(0, 212, 255, 0.08)',
                fill: true,
                tension: 0.38,
                borderWidth: 2,
                pointBackgroundColor: '#00D4FF',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#CBD5E1', font: { family: 'JetBrains Mono', size: 11 } } } },
            scales: {
              x: { ticks: { color: '#94A3B8', font: { family: 'JetBrains Mono', size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
              y: { beginAtZero: true, ticks: { color: '#94A3B8', precision: 0, font: { family: 'JetBrains Mono', size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
            },
          },
        }
      : null;

    const errorConfig = analytics
      ? {
          type: 'doughnut',
          data: {
            labels: analytics.errorBreakdown.map((e) => e.label),
            datasets: [
              {
                data: analytics.errorBreakdown.map((e) => e.count),
                backgroundColor: analytics.errorBreakdown.map((e) => e.color),
                borderColor: '#080D1C',
                borderWidth: 3,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '64%',
            plugins: { legend: { position: 'right', labels: { color: '#CBD5E1', font: { family: 'JetBrains Mono', size: 11 }, padding: 12 } } },
          },
        }
      : null;

    const successConfig = analytics
      ? {
          type: 'bar',
          data: {
            labels: analytics.challengeStats.map((c) => `#${c.id} ${c.title.slice(0, 14)}`),
            datasets: [
              {
                label: 'Success Rate %',
                data: analytics.challengeStats.map((c) => c.successRate),
                backgroundColor: analytics.challengeStats.map((c) =>
                  c.successRate >= 70 ? 'rgba(16,185,129,0.75)' : c.successRate >= 45 ? 'rgba(245,158,11,0.75)' : 'rgba(244,63,94,0.75)'
                ),
                borderRadius: 8,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: '#94A3B8', font: { family: 'JetBrains Mono', size: 10 } }, grid: { display: false } },
              y: { beginAtZero: true, max: 100, ticks: { color: '#94A3B8', callback: (v) => `${v}%`, font: { family: 'JetBrains Mono', size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
            },
          },
        }
      : null;

    const inputCls =
      'w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-white/10 text-xs font-mono text-white placeholder-slate-500 outline-none focus:border-emerald-400';

    return h(
      'div',
      { className: 'space-y-6 animate-enter pb-12' },

      // Top Staff Header
      h(
        'div',
        { className: 'flex flex-col lg:flex-row lg:items-end justify-between gap-4' },
        h(
          'div',
          null,
          h('div', { className: 'text-[11px] font-mono uppercase tracking-widest text-emerald-400 mb-1 flex items-center gap-1.5' },
            h(Icon, { name: 'shield', size: 12 }),
            'Staff Telemetry Command'
          ),
          h('h1', { className: 'text-2xl sm:text-3xl font-bold text-white' }, 'Staff Analytics Suite'),
          h('p', { className: 'text-xs sm:text-sm text-slate-400 mt-1' }, 'Monitor submission velocity, error distributions, student mastery, and publish new daily challenges.')
        ),
        h(
          'div',
          { className: 'flex flex-wrap gap-2.5' },
          h(
            'button',
            {
              onClick: handleAIGenerate,
              disabled: genLoading,
              className: 'px-4 py-2.5 rounded-xl neon-btn text-xs flex items-center gap-2',
            },
            genLoading
              ? h('span', { className: 'w-3.5 h-3.5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin' })
              : h(Icon, { name: 'sparkles', size: 14 }),
            'AI Generate Daily Challenge'
          ),
          h(
            'button',
            {
              onClick: loadData,
              className: 'px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-mono text-slate-200 flex items-center gap-1.5',
            },
            h(Icon, { name: 'rotate', size: 13 }),
            'Sync'
          )
        )
      ),

      notice &&
        h(
          'div',
          { className: 'px-4 py-3 rounded-2xl bg-emerald-500/12 border border-emerald-400/35 text-emerald-200 text-xs font-mono flex items-center justify-between gap-2' },
          h('span', null, notice),
          h('button', { onClick: () => setNotice(''), className: 'text-emerald-300 hover:text-white' }, h(Icon, { name: 'x', size: 14 }))
        ),

      // Sub-navigation tabs
      h(
        'div',
        { className: 'flex flex-wrap gap-2 border-b border-white/10 pb-3' },
        [
          { id: 'overview', label: 'Analytics Charts', icon: 'chart' },
          { id: 'students', label: 'Student Directory', icon: 'users' },
          { id: 'submissions', label: 'All Submissions', icon: 'terminal' },
          { id: 'create', label: 'Create Challenge', icon: 'plus' },
        ].map((t) =>
          h(
            'button',
            {
              key: t.id,
              onClick: () => setTab(t.id),
              className: `px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
                tab === t.id
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45 shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                  : 'bg-slate-900/60 text-slate-400 border-white/10 hover:text-white'
              }`,
            },
            h(Icon, { name: t.icon, size: 14 }),
            t.label
          )
        )
      ),

      loading && !analytics
        ? h('div', { className: 'py-20 text-center font-mono text-sm text-emerald-300 animate-pulse' }, 'Loading telemetry data...')
        : tab === 'overview' && analytics
        ? h(
            'div',
            { className: 'space-y-6' },
            // KPI Row
            h(
              'div',
              { className: 'grid grid-cols-2 lg:grid-cols-4 gap-4' },
              [
                { label: 'Total Students', value: analytics.kpis.totalStudents, icon: 'users', sub: `${analytics.kpis.totalChallenges} active challenges` },
                { label: 'Total Submissions', value: analytics.kpis.totalSubmissions, icon: 'terminal', sub: `${analytics.kpis.avgAttemptsPerStudent} avg / student` },
                { label: 'Global Pass Rate', value: `${analytics.kpis.passRate}%`, icon: 'checkCircle', sub: 'ACCEPTED / total runs' },
                { label: 'XP Awarded', value: analytics.kpis.totalPointsAwarded, icon: 'zap', sub: `${analytics.kpis.totalSolvedEntries} solves recorded` },
              ].map((k) =>
                h(
                  'div',
                  { key: k.label, className: 'glass-panel glass-panel-hover rounded-2xl p-5 space-y-2 border-emerald-500/20' },
                  h(
                    'div',
                    { className: 'flex items-center justify-between' },
                    h('span', { className: 'text-[11px] font-mono uppercase tracking-wider text-slate-400' }, k.label),
                    h('div', { className: 'p-2 rounded-lg bg-emerald-500/12 border border-emerald-400/30 text-emerald-300' }, h(Icon, { name: k.icon, size: 14 }))
                  ),
                  h('div', { className: 'text-3xl font-bold font-mono text-white' }, k.value),
                  h('div', { className: 'text-[11px] text-slate-500' }, k.sub)
                )
              )
            ),

            // Charts Grid
            h(
              'div',
              { className: 'grid lg:grid-cols-12 gap-5' },
              h(
                'div',
                { className: 'lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6' },
                h('h3', { className: 'text-sm font-bold text-white mb-1' }, 'Submission Volume (Last 7 Days)'),
                h('p', { className: 'text-[11px] text-slate-400 mb-4' }, 'Daily submission attempts vs. accepted solutions.'),
                h(ChartBox, { config: volumeConfig, height: 250 })
              ),
              h(
                'div',
                { className: 'lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6' },
                h('h3', { className: 'text-sm font-bold text-white mb-1' }, 'Common Error Breakdown'),
                h('p', { className: 'text-[11px] text-slate-400 mb-4' }, 'Verdict distribution across WA, TLE, CE, RE, and AC.'),
                h(ChartBox, { config: errorConfig, height: 250 })
              )
            ),

            h(
              'div',
              { className: 'glass-panel rounded-3xl p-5 sm:p-6' },
              h('h3', { className: 'text-sm font-bold text-white mb-1' }, 'Challenge Success Rates'),
              h('p', { className: 'text-[11px] text-slate-400 mb-4' }, 'Identify bottlenecks where students struggle most.'),
              h(ChartBox, { config: successConfig, height: 240 })
            )
          )
        : tab === 'students'
        ? h(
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
                    h('th', { className: 'px-5 py-3.5' }, 'ID'),
                    h('th', { className: 'px-5 py-3.5' }, 'Student'),
                    h('th', { className: 'px-5 py-3.5' }, 'Email'),
                    h('th', { className: 'px-5 py-3.5' }, 'Attempts'),
                    h('th', { className: 'px-5 py-3.5' }, 'Solved'),
                    h('th', { className: 'px-5 py-3.5' }, 'Points'),
                    h('th', { className: 'px-5 py-3.5' }, 'Success %')
                  )
                ),
                h(
                  'tbody',
                  { className: 'divide-y divide-white/5 font-mono' },
                  students.map((st) =>
                    h(
                      'tr',
                      { key: st.user.id, className: 'hover:bg-white/5' },
                      h('td', { className: 'px-5 py-3.5 text-emerald-300' }, st.user.id),
                      h('td', { className: 'px-5 py-3.5 font-sans font-semibold text-white' }, st.user.fullName),
                      h('td', { className: 'px-5 py-3.5 text-slate-400' }, st.user.email),
                      h('td', { className: 'px-5 py-3.5 text-slate-300' }, st.attempts),
                      h('td', { className: 'px-5 py-3.5 text-slate-200' }, st.user.solvedChallenges),
                      h('td', { className: 'px-5 py-3.5 text-emerald-300 font-bold' }, st.user.points),
                      h('td', { className: 'px-5 py-3.5' },
                        h('div', { className: 'flex items-center gap-2' },
                          h('div', { className: 'w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden' },
                            h('div', { className: 'h-full bg-emerald-400 rounded-full', style: { width: `${Math.min(100, st.successRate)}%` } })
                          ),
                          h('span', { className: 'text-slate-200' }, `${st.successRate}%`)
                        )
                      )
                    )
                  )
                )
              )
            )
          )
        : tab === 'submissions'
        ? h(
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
                    h('th', { className: 'px-5 py-3.5' }, '#'),
                    h('th', { className: 'px-5 py-3.5' }, 'Student'),
                    h('th', { className: 'px-5 py-3.5' }, 'Challenge'),
                    h('th', { className: 'px-5 py-3.5' }, 'Verdict'),
                    h('th', { className: 'px-5 py-3.5' }, 'Tests'),
                    h('th', { className: 'px-5 py-3.5' }, 'Runtime'),
                    h('th', { className: 'px-5 py-3.5' }, 'Time')
                  )
                ),
                h(
                  'tbody',
                  { className: 'divide-y divide-white/5 font-mono' },
                  allSubs.map((s) =>
                    h(
                      'tr',
                      { key: s.id, className: 'hover:bg-white/5' },
                      h('td', { className: 'px-5 py-3 text-slate-500' }, `#${s.id}`),
                      h('td', { className: 'px-5 py-3 text-emerald-300' }, s.username),
                      h('td', { className: 'px-5 py-3 font-sans font-semibold text-white' }, s.challengeTitle),
                      h('td', { className: 'px-5 py-3' }, h(VerdictBadge, { verdict: s.verdict })),
                      h('td', { className: 'px-5 py-3 text-slate-300' }, `${s.passed}/${s.total}`),
                      h('td', { className: 'px-5 py-3 text-cyan-300' }, s.runtimeMs > 0 ? `${s.runtimeMs} ms` : '—'),
                      h('td', { className: 'px-5 py-3 text-slate-500 whitespace-nowrap' }, `${s.date} ${s.time}`)
                    )
                  )
                )
              )
            )
          )
        : // Create Manual Challenge Form
          h(
            'form',
            { onSubmit: handleCreateManual, className: 'glass-panel rounded-3xl p-6 sm:p-8 space-y-5 max-w-3xl' },
            h(
              'div',
              null,
              h('h2', { className: 'text-xl font-bold text-white' }, 'Publish New Daily Challenge'),
              h('p', { className: 'text-xs text-slate-400 mt-1' }, 'New challenges go live immediately as the Student Challenge of the Day.')
            ),
            h(
              'div',
              { className: 'grid sm:grid-cols-2 gap-4' },
              h('div', { className: 'sm:col-span-2' },
                h('label', { className: 'block text-[11px] font-mono uppercase text-slate-400 mb-1' }, 'Challenge Title'),
                h('input', { type: 'text', required: true, value: form.title, onChange: (e) => setForm({ ...form, title: e.target.value }), placeholder: 'e.g. Binary Search Target', className: inputCls })
              ),
              h('div', { className: 'sm:col-span-2' },
                h('label', { className: 'block text-[11px] font-mono uppercase text-slate-400 mb-1' }, 'Problem Statement'),
                h('textarea', { rows: 3, required: true, value: form.description, onChange: (e) => setForm({ ...form, description: e.target.value }), placeholder: 'Describe input, output, and task clearly...', className: inputCls })
              ),
              h('div', null,
                h('label', { className: 'block text-[11px] font-mono uppercase text-slate-400 mb-1' }, 'Difficulty'),
                h('select', { value: form.difficulty, onChange: (e) => setForm({ ...form, difficulty: e.target.value }), className: inputCls },
                  h('option', { value: 'Easy' }, 'Easy'),
                  h('option', { value: 'Medium' }, 'Medium'),
                  h('option', { value: 'Hard' }, 'Hard')
                )
              ),
              h('div', null,
                h('label', { className: 'block text-[11px] font-mono uppercase text-slate-400 mb-1' }, 'Category'),
                h('input', { type: 'text', value: form.category, onChange: (e) => setForm({ ...form, category: e.target.value }), className: inputCls })
              ),
              h('div', null,
                h('label', { className: 'block text-[11px] font-mono uppercase text-slate-400 mb-1' }, 'XP Points'),
                h('input', { type: 'number', min: 10, value: form.points, onChange: (e) => setForm({ ...form, points: e.target.value }), className: inputCls })
              ),
              h('div', null,
                h('label', { className: 'block text-[11px] font-mono uppercase text-slate-400 mb-1' }, 'Time Limit (sec)'),
                h('input', { type: 'number', min: 1, max: 10, value: form.timeLimit, onChange: (e) => setForm({ ...form, timeLimit: e.target.value }), className: inputCls })
              )
            ),

            // Test Cases Builder
            h(
              'div',
              { className: 'space-y-3 pt-2' },
              h(
                'div',
                { className: 'flex items-center justify-between' },
                h('label', { className: 'text-xs font-mono uppercase tracking-wider text-emerald-300' }, 'Test Cases'),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => setForm({ ...form, testCases: [...form.testCases, { input: '', expected: '' }] }),
                    className: 'px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-mono flex items-center gap-1',
                  },
                  h(Icon, { name: 'plus', size: 12 }),
                  'Add Case'
                )
              ),
              form.testCases.map((tc, i) =>
                h(
                  'div',
                  { key: i, className: 'grid sm:grid-cols-12 gap-2.5 items-start p-3 rounded-2xl bg-slate-950/55 border border-white/10' },
                  h('textarea', {
                    rows: 2,
                    value: tc.input,
                    onChange: (e) => {
                      const next = [...form.testCases];
                      next[i] = { ...next[i], input: e.target.value };
                      setForm({ ...form, testCases: next });
                    },
                    placeholder: `Input #${i + 1}`,
                    className: `${inputCls} sm:col-span-5`,
                  }),
                  h('textarea', {
                    rows: 2,
                    required: true,
                    value: tc.expected,
                    onChange: (e) => {
                      const next = [...form.testCases];
                      next[i] = { ...next[i], expected: e.target.value };
                      setForm({ ...form, testCases: next });
                    },
                    placeholder: `Expected #${i + 1}`,
                    className: `${inputCls} sm:col-span-6`,
                  }),
                  h(
                    'button',
                    {
                      type: 'button',
                      disabled: form.testCases.length <= 1,
                      onClick: () => setForm({ ...form, testCases: form.testCases.filter((_, idx) => idx !== i) }),
                      className: 'sm:col-span-1 p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 disabled:opacity-30 flex justify-center',
                    },
                    h(Icon, { name: 'trash', size: 14 })
                  )
                )
              )
            ),

            h(
              'button',
              { type: 'submit', className: 'px-6 py-3 rounded-xl neon-btn text-sm flex items-center gap-2' },
              h(Icon, { name: 'send', size: 15 }),
              'Publish Challenge Live'
            )
          )
    );
  };
})();
