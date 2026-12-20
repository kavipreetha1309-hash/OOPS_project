(function () {
  const h = React.createElement;
  const { useState, useEffect, useCallback } = React;

  function App() {
    const [booting, setBooting] = useState(true);
    const [serverStatus, setServerStatus] = useState('checking');
    const [user, setUser] = useState(null);
    const [meta, setMeta] = useState({ rank: 0, totalStudents: 0, totalChallenges: 0, accuracy: 0 });
    const [view, setView] = useState('dashboard');
    const [challenges, setChallenges] = useState([]);
    const [todayChallenge, setTodayChallenge] = useState(null);
    const [activeChallenge, setActiveChallenge] = useState(null);
    const [leaderboard, setLeaderboard] = useState([]);
    const [submissions, setSubmissions] = useState([]);

    const applyTheme = (u) => {
      if (u && u.role === 'STAFF') {
        document.body.className = 'theme-staff antialiased selection:bg-emerald-400/30 selection:text-emerald-200';
      } else {
        document.body.className = 'theme-student antialiased selection:bg-cyan-400/30 selection:text-cyan-200';
      }
    };

    const loadAllWorkspaceData = useCallback(async (currentUser) => {
      const targetUser = currentUser || user;
      if (!targetUser) return;
      try {
        const [meData, chList, today, lb] = await Promise.all([
          window.CQApi.me(),
          window.CQApi.challenges(),
          window.CQApi.todayChallenge().catch(() => null),
          window.CQApi.leaderboard(),
        ]);
        setUser(meData.user);
        setMeta({
          rank: meData.rank,
          totalStudents: meData.totalStudents,
          totalChallenges: meData.totalChallenges,
          accuracy: meData.accuracy,
        });
        setChallenges(chList);
        setTodayChallenge(today || chList[0] || null);
        setLeaderboard(lb);
        setActiveChallenge((prev) => {
          if (prev) {
            const refreshed = chList.find((c) => c.id === prev.id);
            if (refreshed) return refreshed;
          }
          return today || chList[0] || null;
        });

        if (targetUser.role === 'STUDENT') {
          const subs = await window.CQApi.mySubmissions();
          setSubmissions(subs);
        }
      } catch (err) {
        if (err.status === 401) {
          window.CQApi.setToken('');
          setUser(null);
        }
      }
    }, [user]);

    useEffect(() => {
      (async () => {
        try {
          const hl = await window.CQApi.health();
          setServerStatus(hl.status === 'ok' ? 'ok' : 'down');
        } catch {
          setServerStatus('down');
        }

        if (window.CQApi.getToken()) {
          try {
            const meData = await window.CQApi.me();
            setUser(meData.user);
            applyTheme(meData.user);
            setView(meData.user.role === 'STAFF' ? 'staff' : 'dashboard');
            await loadAllWorkspaceData(meData.user);
          } catch {
            window.CQApi.setToken('');
          }
        }
        setBooting(false);
      })();
    }, []);

    const handleAuthSuccess = async (loggedUser, rank) => {
      setUser(loggedUser);
      setMeta((m) => ({ ...m, rank }));
      applyTheme(loggedUser);
      setView(loggedUser.role === 'STAFF' ? 'staff' : 'dashboard');
      await loadAllWorkspaceData(loggedUser);
    };

    const handleLogout = async () => {
      try { await window.CQApi.logout(); } catch {}
      window.CQApi.setToken('');
      setUser(null);
      setSubmissions([]);
      applyTheme(null);
    };

    const handleSolveChallenge = (challenge) => {
      setActiveChallenge(challenge);
      setView('ide');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSubmissionDone = async (res) => {
      if (res && res.user) setUser(res.user);
      await loadAllWorkspaceData(res && res.user ? res.user : user);
    };

    if (booting) {
      return h(
        'div',
        { className: 'min-h-screen flex flex-col items-center justify-center gap-4' },
        h('div', { className: 'w-11 h-11 rounded-2xl border-2 border-cyan-400/25 border-t-cyan-400 animate-spin' }),
        h('div', { className: 'text-xs font-mono uppercase tracking-widest text-cyan-300' }, 'Initializing MIT Code Quest...')
      );
    }

    if (!user) {
      return h(window.CQAuthPortal, { onAuthSuccess: handleAuthSuccess, serverStatus });
    }

    return h(
      'div',
      { className: 'min-h-screen flex flex-col' },
      h(window.CQNavbar, {
        user,
        view,
        setView: (v) => {
          setView(v);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
        onLogout: handleLogout,
        serverStatus,
      }),
      h(
        'main',
        { className: 'flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-6' },
        view === 'dashboard' &&
          h(window.CQStudentDashboard, {
            user,
            meta,
            todayChallenge,
            challenges,
            submissions,
            onSolveChallenge: handleSolveChallenge,
            onNavigate: setView,
          }),
        view === 'ide' &&
          h(window.CQCodingIDE, {
            challenges,
            activeChallenge: activeChallenge || todayChallenge || challenges[0],
            setActiveChallenge,
            onSubmissionDone: handleSubmissionDone,
          }),
        view === 'library' &&
          h(window.CQPracticeLibrary, {
            challenges,
            onSolveChallenge: handleSolveChallenge,
          }),
        view === 'leaderboard' &&
          h(window.CQLeaderboard, {
            entries: leaderboard,
            currentUser: user,
            onRefresh: () => loadAllWorkspaceData(user),
          }),
        view === 'history' &&
          h(window.CQSubmissionHistory, {
            submissions,
            onRefresh: () => loadAllWorkspaceData(user),
          }),
        view === 'staff' &&
          h(window.CQStaffAnalytics, {
            onRefreshAll: () => loadAllWorkspaceData(user),
          })
      ),
      h(
        'footer',
        { className: 'border-t border-white/5 py-4 text-center text-[11px] font-mono text-slate-500' },
        'MIT Code Quest • C++17 Native HTTP Judge + Cyber-Academic Web Platform'
      )
    );
  }

  const root = ReactDOM.createRoot(document.getElementById('root'));
  root.render(h(App));
})();
