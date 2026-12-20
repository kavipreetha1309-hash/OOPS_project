(function () {
  const h = React.createElement;

  const PATHS = {
    terminal: [
      ['polyline', { points: '4 17 10 11 4 5' }],
      ['line', { x1: 12, y1: 19, x2: 20, y2: 19 }],
    ],
    code: [
      ['polyline', { points: '16 18 22 12 16 6' }],
      ['polyline', { points: '8 6 2 12 8 18' }],
    ],
    flame: [
      ['path', { d: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z' }],
    ],
    trophy: [
      ['path', { d: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6' }],
      ['path', { d: 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18' }],
      ['path', { d: 'M4 22h16' }],
      ['path', { d: 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22' }],
      ['path', { d: 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22' }],
      ['path', { d: 'M18 2H6v7a6 6 0 0 0 12 0V2Z' }],
    ],
    zap: [
      ['polygon', { points: '13 2 3 14 12 14 11 22 21 10 12 10 13 2' }],
    ],
    shield: [
      ['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' }],
    ],
    user: [
      ['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }],
      ['circle', { cx: 12, cy: 7, r: 4 }],
    ],
    users: [
      ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
      ['circle', { cx: 9, cy: 7, r: 4 }],
      ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }],
      ['path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }],
    ],
    chart: [
      ['line', { x1: 18, y1: 20, x2: 18, y2: 10 }],
      ['line', { x1: 12, y1: 20, x2: 12, y2: 4 }],
      ['line', { x1: 6, y1: 20, x2: 6, y2: 14 }],
    ],
    book: [
      ['path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }],
      ['path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' }],
    ],
    clock: [
      ['circle', { cx: 12, cy: 12, r: 10 }],
      ['polyline', { points: '12 6 12 12 16 14' }],
    ],
    play: [
      ['polygon', { points: '5 3 19 12 5 21 5 3' }],
    ],
    check: [
      ['polyline', { points: '20 6 9 17 4 12' }],
    ],
    checkCircle: [
      ['circle', { cx: 12, cy: 12, r: 10 }],
      ['path', { d: 'm9 12 2 2 4-4' }],
    ],
    xCircle: [
      ['circle', { cx: 12, cy: 12, r: 10 }],
      ['line', { x1: 15, y1: 9, x2: 9, y2: 15 }],
      ['line', { x1: 9, y1: 9, x2: 15, y2: 15 }],
    ],
    alert: [
      ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' }],
      ['line', { x1: 12, y1: 9, x2: 12, y2: 13 }],
      ['line', { x1: 12, y1: 17, x2: 12.01, y2: 17 }],
    ],
    logout: [
      ['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }],
      ['polyline', { points: '16 17 21 12 16 7' }],
      ['line', { x1: 21, y1: 12, x2: 9, y2: 12 }],
    ],
    sparkles: [
      ['path', { d: 'm12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z' }],
    ],
    plus: [
      ['line', { x1: 12, y1: 5, x2: 12, y2: 19 }],
      ['line', { x1: 5, y1: 12, x2: 19, y2: 12 }],
    ],
    chevronDown: [
      ['polyline', { points: '6 9 12 15 18 9' }],
    ],
    chevronUp: [
      ['polyline', { points: '18 15 12 9 6 15' }],
    ],
    chevronRight: [
      ['polyline', { points: '9 18 15 12 9 6' }],
    ],
    history: [
      ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
      ['path', { d: 'M3 3v5h5' }],
      ['path', { d: 'M12 7v5l4 2' }],
    ],
    home: [
      ['path', { d: 'm3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }],
      ['polyline', { points: '9 22 9 12 15 12 15 22' }],
    ],
    send: [
      ['line', { x1: 22, y1: 2, x2: 11, y2: 13 }],
      ['polygon', { points: '22 2 15 22 11 13 2 9 22 2' }],
    ],
    search: [
      ['circle', { cx: 11, cy: 11, r: 8 }],
      ['line', { x1: 21, y1: 21, x2: 16.65, y2: 16.65 }],
    ],
    rotate: [
      ['path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }],
      ['path', { d: 'M3 3v5h5' }],
    ],
    cpu: [
      ['rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }],
      ['rect', { x: 9, y: 9, width: 6, height: 6 }],
      ['line', { x1: 9, y1: 1, x2: 9, y2: 4 }],
      ['line', { x1: 15, y1: 1, x2: 15, y2: 4 }],
      ['line', { x1: 9, y1: 20, x2: 9, y2: 23 }],
      ['line', { x1: 15, y1: 20, x2: 15, y2: 23 }],
      ['line', { x1: 20, y1: 9, x2: 23, y2: 9 }],
      ['line', { x1: 20, y1: 14, x2: 23, y2: 14 }],
      ['line', { x1: 1, y1: 9, x2: 4, y2: 9 }],
      ['line', { x1: 1, y1: 14, x2: 4, y2: 14 }],
    ],
    menu: [
      ['line', { x1: 3, y1: 6, x2: 21, y2: 6 }],
      ['line', { x1: 3, y1: 12, x2: 21, y2: 12 }],
      ['line', { x1: 3, y1: 18, x2: 21, y2: 18 }],
    ],
    x: [
      ['line', { x1: 18, y1: 6, x2: 6, y2: 18 }],
      ['line', { x1: 6, y1: 6, x2: 18, y2: 18 }],
    ],
    award: [
      ['circle', { cx: 12, cy: 8, r: 6 }],
      ['path', { d: 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11' }],
    ],
    eye: [
      ['path', { d: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z' }],
      ['circle', { cx: 12, cy: 12, r: 3 }],
    ],
    lock: [
      ['rect', { x: 3, y: 11, width: 18, height: 11, rx: 2, ry: 2 }],
      ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }],
    ],
    trash: [
      ['polyline', { points: '3 6 5 6 21 6' }],
      ['path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }],
    ],
  };

  window.CQIcon = function Icon({ name, size = 18, className = '', strokeWidth = 1.9 }) {
    const nodes = PATHS[name] || [];
    return h(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: `shrink-0 ${className}`,
      },
      nodes.map(([tag, props], i) => h(tag, { ...props, key: i }))
    );
  };

  window.CQDiffBadge = function DifficultyBadge({ difficulty }) {
    const d = (difficulty || 'Easy').toLowerCase();
    const cls =
      d === 'hard'
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
        : d === 'medium'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    return h('span', { className: `inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide border ${cls}` }, difficulty || 'Easy');
  };

  window.CQVerdictBadge = function VerdictBadge({ verdict }) {
    const v = (verdict || 'PENDING').toUpperCase();
    const map = {
      ACCEPTED: { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', label: 'ACCEPTED', icon: 'checkCircle' },
      PASSED: { cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', label: 'PASSED', icon: 'checkCircle' },
      WRONG_ANSWER: { cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40', label: 'WRONG ANSWER', icon: 'xCircle' },
      TIME_LIMIT_EXCEEDED: { cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40', label: 'TLE', icon: 'clock' },
      COMPILE_ERROR: { cls: 'bg-purple-500/15 text-purple-300 border-purple-500/40', label: 'COMPILE ERROR', icon: 'alert' },
      RUNTIME_ERROR: { cls: 'bg-orange-500/15 text-orange-300 border-orange-500/40', label: 'RUNTIME ERROR', icon: 'alert' },
    };
    const cfg = map[v] || { cls: 'bg-slate-500/15 text-slate-300 border-slate-500/40', label: v, icon: 'clock' };
    return h(
      'span',
      { className: `inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border ${cfg.cls}` },
      h(window.CQIcon, { name: cfg.icon, size: 12 }),
      cfg.label
    );
  };
})();
