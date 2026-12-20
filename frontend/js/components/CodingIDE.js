(function () {
  const h = React.createElement;
  const { useState, useEffect, useRef } = React;
  const Icon = window.CQIcon;
  const DiffBadge = window.CQDiffBadge;

  const DEFAULT_TEMPLATE = `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // Write your C++17 solution here

    return 0;
}
`;

  function registerMonacoEnhancements(monaco) {
    if (window.__cqMonacoEnhanced) return;
    window.__cqMonacoEnhanced = true;

    monaco.editor.defineTheme('cyber-academic-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
        { token: 'keyword', foreground: '00D4FF', fontStyle: 'bold' },
        { token: 'type', foreground: 'A855F7' },
        { token: 'string', foreground: '34D399' },
        { token: 'number', foreground: 'F59E0B' },
        { token: 'delimiter', foreground: '94A3B8' },
      ],
      colors: {
        'editor.background': '#070C18',
        'editor.foreground': '#E2E8F0',
        'editorLineNumber.foreground': '#334155',
        'editorLineNumber.activeForeground': '#00D4FF',
        'editor.lineHighlightBackground': '#0F1B33',
        'editor.selectionBackground': '#00D4FF33',
        'editorCursor.foreground': '#00D4FF',
        'editorIndentGuide.background': '#1E293B',
      },
    });

    monaco.languages.registerCompletionItemProvider('cpp', {
      provideCompletionItems: function (model, position) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        const K = monaco.languages.CompletionItemKind;
        const R = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
        return {
          suggestions: [
            { label: 'cout', kind: K.Snippet, insertText: 'cout << ${1:value} << "\\n";', insertTextRules: R, documentation: 'Print to stdout with newline', range },
            { label: 'cin', kind: K.Snippet, insertText: 'cin >> ${1:var};', insertTextRules: R, documentation: 'Read from stdin', range },
            { label: 'vector', kind: K.Class, insertText: 'vector<${1:int}> ${2:v}(${3:n});', insertTextRules: R, documentation: 'Dynamic array std::vector', range },
            { label: 'fori', kind: K.Snippet, insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n    $0\n}', insertTextRules: R, documentation: 'Standard indexed for loop', range },
            { label: 'fastio', kind: K.Snippet, insertText: 'ios::sync_with_stdio(false);\ncin.tie(nullptr);', insertTextRules: R, documentation: 'Disable C/C++ stdio sync for fast I/O', range },
            { label: 'main', kind: K.Snippet, insertText: 'int main() {\n    $0\n    return 0;\n}', insertTextRules: R, documentation: 'Entry point function', range },
            { label: 'sort', kind: K.Function, insertText: 'sort(${1:v}.begin(), ${1:v}.end());', insertTextRules: R, documentation: 'Sort container ascending', range },
            { label: 'll', kind: K.Keyword, insertText: 'long long ', documentation: '64-bit signed integer', range },
          ],
        };
      },
    });
  }

  window.CQCodingIDE = function CodingIDE({ challenges, activeChallenge, setActiveChallenge, onSubmissionDone }) {
    const [code, setCode] = useState(DEFAULT_TEMPLATE);
    const [monacoReady, setMonacoReady] = useState(false);
    const [monacoFailed, setMonacoFailed] = useState(false);
    const [fontSize, setFontSize] = useState(14);
    const [mobilePane, setMobilePane] = useState('editor'); // 'problem' | 'editor'
    const [terminalOpen, setTerminalOpen] = useState(false);
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingMode, setLoadingMode] = useState('submit');

    const hostRef = useRef(null);
    const editorRef = useRef(null);
    const codeRef = useRef(code);
    codeRef.current = code;

    // Load challenge template whenever challenge changes
    useEffect(() => {
      if (!activeChallenge) return;
      const nextCode = activeChallenge.starterCode || DEFAULT_TEMPLATE;
      setCode(nextCode);
      if (editorRef.current && editorRef.current.getValue() !== nextCode) {
        editorRef.current.setValue(nextCode);
      }
    }, [activeChallenge && activeChallenge.id]);

    // Initialize Monaco Editor
    useEffect(() => {
      let mounted = true;
      window.loadMonaco((monaco) => {
        if (!mounted) return;
        if (!monaco || !hostRef.current) {
          setMonacoFailed(true);
          return;
        }
        registerMonacoEnhancements(monaco);
        if (editorRef.current) return;
        const instance = monaco.editor.create(hostRef.current, {
          value: codeRef.current,
          language: 'cpp',
          theme: 'cyber-academic-dark',
          fontSize,
          fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
          fontLigatures: true,
          automaticLayout: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          padding: { top: 14, bottom: 14 },
          roundedSelection: true,
          cursorBlinking: 'phase',
          cursorSmoothCaretAnimation: 'on',
          bracketPairColorization: { enabled: true },
          quickSuggestions: true,
          tabSize: 4,
        });
        instance.onDidChangeModelContent(() => {
          setCode(instance.getValue());
        });
        editorRef.current = instance;
        setMonacoReady(true);
      });
      return () => {
        mounted = false;
        if (editorRef.current) {
          editorRef.current.dispose();
          editorRef.current = null;
        }
      };
    }, []);

    useEffect(() => {
      if (editorRef.current) {
        editorRef.current.updateOptions({ fontSize });
      }
    }, [fontSize]);

    const handleReset = () => {
      const tpl = (activeChallenge && activeChallenge.starterCode) || DEFAULT_TEMPLATE;
      setCode(tpl);
      if (editorRef.current) editorRef.current.setValue(tpl);
    };

    const runAction = async (mode) => {
      if (!activeChallenge || loading) return;
      const source = editorRef.current ? editorRef.current.getValue() : code;
      setLoading(true);
      setLoadingMode(mode);
      setTerminalOpen(true);
      try {
        const res =
          mode === 'run'
            ? await window.CQApi.runSample(activeChallenge.id, source)
            : await window.CQApi.submitSolution(activeChallenge.id, source);
        setResult(res);
        if (mode === 'submit' && onSubmissionDone) {
          onSubmissionDone(res);
        }
      } catch (err) {
        setResult({
          mode,
          submission: {
            challengeId: activeChallenge.id,
            verdict: 'COMPILE_ERROR',
            passed: 0,
            total: activeChallenge.testCount || 0,
            runtimeMs: 0,
            errorMessage: err.message || 'Unable to reach judge server.',
            testResults: [],
          },
        });
      } finally {
        setLoading(false);
      }
    };

    if (!activeChallenge) {
      return h('div', { className: 'glass-panel rounded-2xl p-10 text-center text-slate-400' }, 'Select a challenge to launch the IDE.');
    }

    return h(
      'div',
      { className: 'space-y-3 animate-enter pb-10' },
      // Mobile/tablet pane switcher
      h(
        'div',
        { className: 'flex lg:hidden items-center gap-2' },
        h(
          'button',
          {
            onClick: () => setMobilePane('problem'),
            className: `flex-1 py-2 rounded-xl text-xs font-semibold border ${mobilePane === 'problem' ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' : 'bg-slate-900/60 text-slate-400 border-white/10'}`,
          },
          'Problem Spec'
        ),
        h(
          'button',
          {
            onClick: () => setMobilePane('editor'),
            className: `flex-1 py-2 rounded-xl text-xs font-semibold border ${mobilePane === 'editor' ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' : 'bg-slate-900/60 text-slate-400 border-white/10'}`,
          },
          'Code Editor'
        )
      ),

      // Main split IDE container
      h(
        'div',
        { className: 'grid lg:grid-cols-12 gap-4', style: { minHeight: 'calc(100vh - 11.5rem)' } },

        // Left Problem Statement Pane
        h(
          'div',
          { className: `${mobilePane === 'problem' ? 'flex' : 'hidden'} lg:flex lg:col-span-5 xl:col-span-4 flex-col glass-panel rounded-2xl overflow-hidden` },
          // Problem selector header
          h(
            'div',
            { className: 'px-4 py-3 border-b border-white/10 bg-slate-950/50 flex items-center justify-between gap-2' },
            h(
              'select',
              {
                value: activeChallenge.id,
                onChange: (e) => {
                  const found = challenges.find((c) => c.id === Number(e.target.value));
                  if (found) setActiveChallenge(found);
                },
                className: 'w-full bg-slate-900/80 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:border-cyan-400',
              },
              challenges.map((c) =>
                h('option', { key: c.id, value: c.id }, `#${c.id} — ${c.title} ${c.solved ? '✓' : ''}`)
              )
            )
          ),

          // Problem body
          h(
            'div',
            { className: 'p-5 space-y-5 overflow-y-auto flex-1' },
            h(
              'div',
              { className: 'space-y-2.5' },
              h(
                'div',
                { className: 'flex items-center flex-wrap gap-2' },
                h(DiffBadge, { difficulty: activeChallenge.difficulty }),
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-white/5 border border-white/10 text-slate-300' }, activeChallenge.category),
                h('span', { className: 'px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/10 border border-cyan-400/30 text-cyan-300' }, `${activeChallenge.points} XP`),
                activeChallenge.solved &&
                  h('span', { className: 'px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center gap-1' },
                    h(Icon, { name: 'check', size: 11 }),
                    'Solved'
                  )
              ),
              h('h2', { className: 'text-xl font-bold text-white leading-snug' }, activeChallenge.title),
              h('div', { className: 'flex items-center gap-4 text-[11px] font-mono text-slate-400' },
                h('span', { className: 'flex items-center gap-1' }, h(Icon, { name: 'clock', size: 12 }), `${activeChallenge.timeLimit}s limit`),
                h('span', { className: 'flex items-center gap-1' }, h(Icon, { name: 'cpu', size: 12 }), `${activeChallenge.testCount} tests`),
                h('span', null, `Attempts: ${activeChallenge.attempts || 0}`)
              )
            ),

            h(
              'div',
              { className: 'space-y-2' },
              h('h3', { className: 'text-[11px] font-mono uppercase tracking-wider text-cyan-300' }, 'Problem Description'),
              h('p', { className: 'text-sm text-slate-300 leading-relaxed whitespace-pre-line' }, activeChallenge.description)
            ),

            activeChallenge.constraints &&
              h(
                'div',
                { className: 'p-3.5 rounded-xl bg-slate-950/60 border border-white/10 space-y-1.5' },
                h('h3', { className: 'text-[11px] font-mono uppercase tracking-wider text-purple-300' }, 'Constraints'),
                h('pre', { className: 'text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed' }, activeChallenge.constraints)
              ),

            activeChallenge.samples &&
              activeChallenge.samples.length > 0 &&
              h(
                'div',
                { className: 'space-y-2.5' },
                h('h3', { className: 'text-[11px] font-mono uppercase tracking-wider text-emerald-300' }, 'Sample Test Cases'),
                activeChallenge.samples.map((s, idx) =>
                  h(
                    'div',
                    { key: idx, className: 'rounded-xl bg-slate-950/65 border border-white/10 overflow-hidden font-mono text-xs' },
                    h('div', { className: 'px-3 py-1 bg-white/5 text-[10px] text-slate-400 border-b border-white/5' }, `Example ${idx + 1}`),
                    h(
                      'div',
                      { className: 'grid grid-cols-2 divide-x divide-white/10' },
                      h('div', { className: 'p-2.5' },
                        h('div', { className: 'text-[10px] text-slate-500 mb-1' }, 'Input'),
                        h('pre', { className: 'text-slate-200 whitespace-pre-wrap' }, s.input)
                      ),
                      h('div', { className: 'p-2.5' },
                        h('div', { className: 'text-[10px] text-slate-500 mb-1' }, 'Output'),
                        h('pre', { className: 'text-emerald-300 whitespace-pre-wrap' }, s.output)
                      )
                    )
                  )
                )
              ),

            h('div', { className: 'text-[11px] font-mono text-slate-500 pt-1' }, 'Submit a complete C++17 program with main(), reading from cin and writing to cout.')
          )
        ),

        // Right Monaco Editor Pane
        h(
          'div',
          { className: `${mobilePane === 'editor' ? 'flex' : 'hidden'} lg:flex lg:col-span-7 xl:col-span-8 flex-col glass-panel rounded-2xl overflow-hidden` },
          // Editor toolbar
          h(
            'div',
            { className: 'px-4 py-2.5 border-b border-white/10 bg-slate-950/60 flex items-center justify-between gap-2 flex-wrap' },
            h(
              'div',
              { className: 'flex items-center gap-2.5' },
              h(
                'div',
                { className: 'flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-xs font-mono font-semibold' },
                h(Icon, { name: 'code', size: 13 }),
                'solution.cpp'
              ),
              h('span', { className: 'hidden sm:inline text-[11px] font-mono text-slate-500' },
                monacoReady ? 'Monaco • C++17' : monacoFailed ? 'Fallback Editor • C++17' : 'Loading Monaco...'
              )
            ),
            h(
              'div',
              { className: 'flex items-center gap-2' },
              h(
                'select',
                {
                  value: fontSize,
                  onChange: (e) => setFontSize(Number(e.target.value)),
                  className: 'bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-[11px] font-mono text-slate-300 outline-none',
                  title: 'Editor font size',
                },
                [12, 13, 14, 15, 16, 18].map((sz) => h('option', { key: sz, value: sz }, `${sz}px`))
              ),
              h(
                'button',
                {
                  onClick: handleReset,
                  title: 'Reset to starter template',
                  className: 'p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-colors',
                },
                h(Icon, { name: 'rotate', size: 14 })
              )
            )
          ),

          // Editor Canvas
          h(
            'div',
            { className: 'relative flex-1 bg-[#070C18]', style: { minHeight: '390px' } },
            !monacoFailed && h('div', { ref: hostRef, className: 'monaco-host' }),
            monacoFailed &&
              h('textarea', {
                value: code,
                onChange: (e) => setCode(e.target.value),
                spellCheck: false,
                className: 'w-full h-full p-4 fallback-editor',
                style: { minHeight: '390px', fontSize: `${fontSize}px` },
              })
          ),

          // Action bar
          h(
            'div',
            { className: 'px-4 py-3 border-t border-white/10 bg-slate-950/75 flex items-center justify-between gap-3 flex-wrap' },
            h(
              'button',
              {
                onClick: () => setTerminalOpen(!terminalOpen),
                className: 'px-3 py-2 rounded-xl text-xs font-mono text-slate-300 border border-white/10 bg-white/5 hover:bg-white/10 flex items-center gap-1.5 transition-colors',
              },
              h(Icon, { name: 'terminal', size: 14 }),
              terminalOpen ? 'Hide Terminal' : 'Show Terminal',
              result &&
                result.submission &&
                h('span', { className: `w-2 h-2 rounded-full ${result.submission.verdict === 'ACCEPTED' ? 'bg-emerald-400' : 'bg-rose-400'}` })
            ),

            h(
              'div',
              { className: 'flex items-center gap-2.5' },
              h(
                'button',
                {
                  onClick: () => runAction('run'),
                  disabled: loading,
                  className: 'px-4 py-2 rounded-xl text-xs font-bold border border-cyan-400/35 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 flex items-center gap-2 transition-all',
                },
                loading && loadingMode === 'run'
                  ? h('span', { className: 'w-3.5 h-3.5 border-2 border-cyan-300/30 border-t-cyan-300 rounded-full animate-spin' })
                  : h(Icon, { name: 'play', size: 13 }),
                'Run Sample'
              ),
              h(
                'button',
                {
                  onClick: () => runAction('submit'),
                  disabled: loading,
                  className: 'px-5 py-2 rounded-xl text-xs neon-btn flex items-center gap-2',
                },
                loading && loadingMode === 'submit'
                  ? [
                      h('span', { key: 's', className: 'w-3.5 h-3.5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin' }),
                      'Judging...',
                    ]
                  : [
                      h(Icon, { key: 'i', name: 'send', size: 13 }),
                      'Submit Solution',
                    ]
              )
            )
          )
        )
      ),

      // Sliding Result Terminal
      h(window.CQResultTerminal, {
        open: terminalOpen,
        setOpen: setTerminalOpen,
        result,
        loading,
        loadingMode,
      })
    );
  };
})();
