export const COLLEGE_PARTS = ['Part 1', 'Part 2'] as const;
export type CollegePart = (typeof COLLEGE_PARTS)[number];

export const COLLEGE_PROGRAMS = [
  'FSC Pre Engg',
  'FSC Pre Medical',
  'ICS Jinnah',
  'ICS Iqbal',
  'FA IT',
  'ICOM',
] as const;
export type CollegeProgram = (typeof COLLEGE_PROGRAMS)[number];

export const COLLEGE_SECTIONS = ['Boys', 'Girls'] as const;
export type CollegeSection = (typeof COLLEGE_SECTIONS)[number];

export const QUICK_TOTAL_MARKS = [20, 25, 30, 50, 75, 100] as const;

export function formatClassName(
  part: string,
  program: string,
  section: string
): string {
  return `${part.trim()} - ${program.trim()} (${section.trim()})`;
}

export interface ParsedClassInfo {
  part: string;
  program: string;
  section: string;
}

export function parseClassName(className: string): ParsedClassInfo {
  const raw = (className || '').trim();
  // Matches "Part 1 - FSC Pre Engg (Boys)"
  const match = raw.match(/^(Part\s*[12])\s*[-–]\s*(.+?)\s*\((Boys|Girls)\)$/i);
  if (match) {
    return {
      part: normalizePart(match[1]) || match[1],
      program: normalizeProgram(match[2]) || match[2],
      section: normalizeSection(match[3]) || match[3],
    };
  }
  return {
    part: normalizePart(raw) || '',
    program: normalizeProgram(raw) || raw,
    section: normalizeSection(raw) || '',
  };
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
  return list;
}
