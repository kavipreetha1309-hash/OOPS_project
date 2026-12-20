// Port of C++ AIChallengeGenerator from oopsproject.cpp with expanded templates
export interface GeneratedChallenge {
  title: string;
  description: string;
  constraints: string;
  starterCode: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  category: string;
  points: number;
  timeLimitMs: number;
  memoryLimitKb: number;
  testCases: Array<{ input: string; expected: string; isSample: boolean }>;
}

const TEMPLATES: GeneratedChallenge[] = [
  {
    title: 'Sum of 1 to N',
    description: 'Read an integer N and print the sum of all integers from 1 to N inclusive.',
    constraints: '1 <= N <= 10^9\nUse 64-bit integer arithmetic.',
    starterCode: '#include <iostream>\nusing namespace std;\nint main() {\n    long long n;\n    if (cin >> n) {\n        \n    }\n    return 0;\n}\n',
    difficulty: 'Easy',
    category: 'Loops & Math',
    points: 50,
    timeLimitMs: 2000,
    memoryLimitKb: 262144,
    testCases: [
      { input: '5\n', expected: '15\n', isSample: true },
      { input: '10\n', expected: '55\n', isSample: true },
      { input: '1\n', expected: '1\n', isSample: false },
      { input: '100\n', expected: '5050\n', isSample: false },
      { input: '1000000\n', expected: '500000500000\n', isSample: false },
    ],
  },
  {
    title: 'Even or Odd',
    description: 'Read an integer N and print EVEN if it is even, or ODD if it is odd.',
    constraints: '-10^9 <= N <= 10^9',
    starterCode: '#include <iostream>\nusing namespace std;\nint main() {\n    long long n;\n    if (cin >> n) {\n        \n    }\n    return 0;\n}\n',
    difficulty: 'Easy',
    category: 'Conditionals',
    points: 40,
    timeLimitMs: 2000,
    memoryLimitKb: 262144,
    testCases: [
      { input: '4\n', expected: 'EVEN\n', isSample: true },
      { input: '7\n', expected: 'ODD\n', isSample: true },
      { input: '0\n', expected: 'EVEN\n', isSample: false },
      { input: '-19\n', expected: 'ODD\n', isSample: false },
    ],
  },
  {
    title: 'Palindrome Check',
    description: 'Read a string word and print YES if it is a palindrome, otherwise NO.',
    constraints: '1 <= |S| <= 10^5',
    starterCode: '#include <iostream>\n#include <string>\n#include <algorithm>\nusing namespace std;\nint main() {\n    string s;\n    if (cin >> s) {\n        \n    }\n    return 0;\n}\n',
    difficulty: 'Medium',
    category: 'Strings',
    points: 60,
    timeLimitMs: 2000,
    memoryLimitKb: 262144,
    testCases: [
      { input: 'racecar\n', expected: 'YES\n', isSample: true },
      { input: 'hello\n', expected: 'NO\n', isSample: true },
      { input: 'madam\n', expected: 'YES\n', isSample: false },
      { input: 'mitcodequest\n', expected: 'NO\n', isSample: false },
    ],
  },
  {
    title: 'Maximum Subarray Sum',
    description: 'Read N followed by N integers. Output the largest contiguous subarray sum using Kadane’s algorithm.',
    constraints: '1 <= N <= 10^5, -10^9 <= A[i] <= 10^9',
    starterCode: '#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\nint main() {\n    int n; if (!(cin >> n)) return 0;\n    vector<long long> a(n);\n    for (auto &x : a) cin >> x;\n    \n    return 0;\n}\n',
    difficulty: 'Hard',
    category: 'Dynamic Programming',
    points: 110,
    timeLimitMs: 2000,
    memoryLimitKb: 262144,
    testCases: [
      { input: '5\n-2 1 -3 4 -1\n', expected: '4\n', isSample: true },
      { input: '4\n5 4 -1 7\n', expected: '15\n', isSample: true },
      { input: '3\n-5 -2 -9\n', expected: '-2\n', isSample: false },
    ],
  },
];

let rotationIdx = 0;

export function generateDailyChallenge(seed?: number): GeneratedChallenge {
  const idx = seed !== undefined ? Math.abs(seed) % TEMPLATES.length : rotationIdx++ % TEMPLATES.length;
  return TEMPLATES[idx];
}
