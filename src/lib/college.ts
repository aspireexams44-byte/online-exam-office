export const PROGRAM_LEVELS = ['Inter', 'BS'] as const;
export type ProgramLevel = (typeof PROGRAM_LEVELS)[number];

export const COLLEGE_PARTS = ['Part 1', 'Part 2'] as const;
export type CollegePart = (typeof COLLEGE_PARTS)[number];

export const BS_SEMESTERS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
  'Semester 8',
] as const;
export type BSSemester = (typeof BS_SEMESTERS)[number];

export const ALL_PARTS_AND_SEMESTERS: readonly string[] = [
  ...COLLEGE_PARTS,
  ...BS_SEMESTERS,
];

export const COLLEGE_PROGRAMS = [
  'FSC Pre Engg',
  'FSC Pre Medical',
  'ICS Jinnah',
  'ICS Iqbal',
  'FA IT',
  'ICOM',
] as const;
export type CollegeProgram = (typeof COLLEGE_PROGRAMS)[number];

export const BS_PROGRAMS = [
  'English',
  'Math',
  'Physics',
  'Chemistry',
  'IT',
  'CS',
  'SE',
  'Bridging English',
  'Zoology',
  'Botany',
] as const;
export type BSProgram = (typeof BS_PROGRAMS)[number];

export const ALL_PROGRAMS: readonly string[] = [
  ...COLLEGE_PROGRAMS,
  ...BS_PROGRAMS,
];

export const COLLEGE_SECTIONS = ['Boys', 'Girls'] as const;
export type CollegeSection = (typeof COLLEGE_SECTIONS)[number];

export const PROGRAM_SUBJECTS: Record<CollegeProgram, readonly string[]> = {
  'FSC Pre Engg': [
    'English',
    'Urdu',
    'Islamiat / Pak Studies',
    'Mathematics',
    'Physics',
    'Chemistry',
  ],
  'FSC Pre Medical': [
    'English',
    'Urdu',
    'Islamiat / Pak Studies',
    'Biology',
    'Physics',
    'Chemistry',
  ],
  'ICS Jinnah': [
    'English',
    'Urdu',
    'Islamiat / Pak Studies',
    'Mathematics',
    'Computer Science',
    'Physics',
  ],
  'ICS Iqbal': [
    'English',
    'Urdu',
    'Islamiat / Pak Studies',
    'Mathematics',
    'Computer Science',
    'Statistics',
  ],
  'FA IT': [
    'English',
    'Urdu',
    'Islamiat / Pak Studies',
    'Information Technology',
    'Economics',
    'Education',
  ],
  ICOM: [
    'English',
    'Urdu',
    'Islamiat / Pak Studies',
    'Principles of Accounting',
    'Principles of Economics',
    'Principles of Commerce',
    'Business Math & Statistics',
  ],
};

export function getSubjectsForProgram(program?: string): string[] {
  if (program && program in PROGRAM_SUBJECTS) {
    return [...PROGRAM_SUBJECTS[program as CollegeProgram]];
  }
  const set = new Set<string>();
  Object.values(PROGRAM_SUBJECTS).forEach((list) =>
    list.forEach((sub) => set.add(sub))
  );
  return Array.from(set);
}

export const QUICK_TOTAL_MARKS = [20, 25, 30, 50, 75, 100] as const;

export const BS_TERMS = ['Mids'] as const;
export const DEFAULT_BS_TERM = 'Mids';

export const EXAM_TERM_GROUPS = [
  {
    label: 'Periodic Tests',
    options: [
      'Periodic Test 1',
      'Periodic Test 2',
      'Periodic Test 3',
      'Periodic Test 4',
      'Periodic Test 5',
      'Periodic Test 6',
      'Periodic Test 7',
      'Periodic Test 8',
      'Periodic Test 9',
      'Periodic Test 10',
    ],
  },
  {
    label: 'Send Up Exams',
    options: ['Send Up Exams', 'Resend Up Exams'],
  },
  {
    label: 'Test Series',
    options: [
      'Test Series 1',
      'Test Series 2',
      'Test Series 3',
      'Test Series 4',
      'Test Series 5',
      'Test Series 6',
      'Test Series 7',
      'Test Series 8',
      'Test Series 9',
      'Test Series 10',
    ],
  },
  {
    label: 'Pre Board',
    options: ['Pre Board'],
  },
  {
    label: 'BS Exams',
    options: ['Mids'],
  },
] as const;

export const EXAM_TERMS: readonly string[] = EXAM_TERM_GROUPS.flatMap(
  (g) => [...g.options]
);

export const DEFAULT_EXAM_TERM = 'Periodic Test 1';

export function isBSProgram(program?: string): boolean {
  const clean = (program || '').trim();
  if (!clean) return false;
  if (/^BS\s+/i.test(clean)) return true;
  return BS_PROGRAMS.some((p) => p.toLowerCase() === clean.toLowerCase());
}

export function isBSClass(className?: string): boolean {
  const raw = (className || '').trim();
  if (!raw) return false;
  return /^BS\s+/i.test(raw) || /Semester\s*[1-8]/i.test(raw);
}

/**
 * Passing criteria:
 * - BS (Mids): 50%
 * - Inter Part 1: 40%
 * - Inter Part 2: 33%
 */
export function getPassingPercentage(className?: string, partOverride?: string): number {
  const rawClass = (className || '').trim();
  const rawPart = (partOverride || '').trim();

  if (isBSClass(rawClass) || /^Semester\s*[1-8]/i.test(rawPart)) {
    return 50;
  }

  const part = rawPart || parseClassName(rawClass).part;
  if (/^Part\s*1$/i.test(part) || /Part\s*1/i.test(rawClass)) {
    return 40;
  }
  if (/^Part\s*2$/i.test(part) || /Part\s*2/i.test(rawClass)) {
    return 33;
  }
  return 33;
}

export function calculatePassingMarks(
  maxMarks: number,
  className?: string,
  partOverride?: string
): number {
  const pct = getPassingPercentage(className, partOverride);
  return Math.ceil((maxMarks * pct) / 100);
}

export function formatClassName(
  part: string,
  program: string,
  section?: string
): string {
  const cleanPart = (part || '').trim();
  const cleanProgram = (program || '').trim();
  const cleanSection = (section || '').trim();

  if (/^Semester\s*[1-8]/i.test(cleanPart) || /^BS\s+/i.test(cleanProgram) || (!cleanSection && isBSProgram(cleanProgram))) {
    const bsProg = cleanProgram.replace(/^BS\s+/i, '').trim();
    return `BS ${bsProg} - ${cleanPart}`;
  }

  return cleanSection
    ? `${cleanPart} - ${cleanProgram} (${cleanSection})`
    : `${cleanPart} - ${cleanProgram}`;
}

export interface ParsedClassInfo {
  level: ProgramLevel;
  part: string;
  program: string;
  section: string;
}

export function parseClassName(className: string): ParsedClassInfo {
  const raw = (className || '').trim();

  // Matches BS format: "BS English - Semester 1" or "BS CS - Semester 4"
  const bsMatch = raw.match(/^BS\s+(.+?)\s*[-–]\s*(Semester\s*[1-8])$/i);
  if (bsMatch) {
    return {
      level: 'BS',
      part: normalizeBSSemester(bsMatch[2]) || bsMatch[2].trim(),
      program: normalizeBSProgram(bsMatch[1]) || bsMatch[1].trim(),
      section: '',
    };
  }

  // Matches Inter format: "Part 1 - FSC Pre Engg (Boys)"
  const match = raw.match(/^(Part\s*[12])\s*[-–]\s*(.+?)\s*\((Boys|Girls)\)$/i);
  if (match) {
    return {
      level: 'Inter',
      part: normalizePart(match[1]) || match[1],
      program: normalizeProgram(match[2]) || match[2],
      section: normalizeSection(match[3]) || match[3],
    };
  }

  if (isBSClass(raw)) {
    return {
      level: 'BS',
      part: normalizeBSSemester(raw) || '',
      program: normalizeBSProgram(raw) || raw,
      section: '',
    };
  }

  return {
    level: 'Inter',
    part: normalizePart(raw) || '',
    program: normalizeProgram(raw) || raw,
    section: normalizeSection(raw) || '',
  };
}

export function normalizeBSSemester(input: string): BSSemester | '' {
  const s = (input || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = s.match(/(?:semester|sem)?([1-8])/);
  if (match) {
    return `Semester ${match[1]}` as BSSemester;
  }
  return '';
}

export function normalizeBSProgram(input: string): BSProgram | '' {
  const s = (input || '').toLowerCase().replace(/^bs\s+/i, '').replace(/[^a-z0-9]+/g, ' ').trim();
  if (!s) return '';
  if (s.includes('bridging')) return 'Bridging English';
  if (s === 'english' || s.includes('eng')) return 'English';
  if (s === 'math' || s.includes('mathematics')) return 'Math';
  if (s === 'physics' || s.includes('phy')) return 'Physics';
  if (s === 'chemistry' || s.includes('chem')) return 'Chemistry';
  if (s === 'se' || s.includes('software')) return 'SE';
  if (s === 'cs' || s.includes('computer')) return 'CS';
  if (s === 'it' || s.includes('information')) return 'IT';
  if (s.includes('zoology') || s === 'zoo') return 'Zoology';
  if (s.includes('botany') || s === 'bot') return 'Botany';
  return '';
}

export function normalizePart(input: string): CollegePart | '' {
  const s = (input || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return '';
  if (s === '1' || s === 'i' || s === 'part1' || s === 'p1' || s === '11' || s === '1styear' || s.includes('part1')) {
    return 'Part 1';
  }
  if (s === '2' || s === 'ii' || s === 'part2' || s === 'p2' || s === '12' || s === '2ndyear' || s.includes('part2')) {
    return 'Part 2';
  }
  return '';
}

export function normalizeProgram(input: string): CollegeProgram | '' {
  const s = (input || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!s) return '';
  if (s.includes('pre engg') || s.includes('pre engineering') || s.includes('preeng') || (s.includes('fsc') && s.includes('eng'))) {
    return 'FSC Pre Engg';
  }
  if (s.includes('pre med') || (s.includes('fsc') && s.includes('med'))) {
    return 'FSC Pre Medical';
  }
  if (s.includes('jinnah')) {
    return 'ICS Jinnah';
  }
  if (s.includes('iqbal')) {
    return 'ICS Iqbal';
  }
  if (s.includes('fa it') || s === 'fait' || s.includes('fa i t') || (s.includes('fa') && s.includes('it'))) {
    return 'FA IT';
  }
  if (s.includes('icom') || s.includes('i com')) {
    return 'ICOM';
  }
  return '';
}

export function normalizeSection(input: string): CollegeSection | '' {
  const s = (input || '').toLowerCase().trim();
  if (!s) return '';
  if (s === 'b' || s === 'boy' || s === 'boys' || s === 'male' || s === 'm' || s.includes('boys')) {
    return 'Boys';
  }
  if (s === 'g' || s === 'girl' || s === 'girls' || s === 'female' || s === 'f' || s.includes('girls')) {
    return 'Girls';
  }
  return '';
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDisplayDate(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getAllClassOptions(): string[] {
  const list: string[] = [];
  for (const part of COLLEGE_PARTS) {
    for (const prog of COLLEGE_PROGRAMS) {
      for (const sec of COLLEGE_SECTIONS) {
        list.push(formatClassName(part, prog, sec));
      }
    }
  }
  for (const prog of BS_PROGRAMS) {
    for (const sem of BS_SEMESTERS) {
      list.push(formatClassName(sem, prog, ''));
    }
  }
  return list;
}
