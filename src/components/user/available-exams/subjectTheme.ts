import {
  BookOpen,
  Braces,
  BrainCircuit,
  Cpu,
  Database,
  Languages,
  Server,
  Sigma,
  type LucideIcon,
} from 'lucide-react';

export interface SubjectTheme {
  id: string;
  Icon?: LucideIcon;
  monogram?: string;
  tileClass: string;
  chipClass: string;
  accentBorderClass: string;
  topAccentClass: string;
}

const SUBJECT_THEMES: Record<string, SubjectTheme> = {
  csharp: {
    id: 'csharp',
    monogram: 'C#',
    tileClass:
      'bg-gradient-to-br from-blue-50 via-blue-100/80 to-indigo-100/75 text-blue-700 ring-blue-200/80',
    chipClass: 'bg-blue-50/90 text-blue-700 border-blue-200/75',
    accentBorderClass: 'hover:border-blue-300/80',
    topAccentClass: 'from-blue-500/80 via-indigo-400/60 to-transparent',
  },
  aspnet: {
    id: 'aspnet',
    Icon: Server,
    tileClass:
      'bg-gradient-to-br from-teal-50 via-emerald-50 to-cyan-100/75 text-teal-700 ring-teal-200/80',
    chipClass: 'bg-teal-50/90 text-teal-700 border-teal-200/75',
    accentBorderClass: 'hover:border-teal-300/80',
    topAccentClass: 'from-teal-500/80 via-emerald-400/60 to-transparent',
  },
  sql: {
    id: 'sql',
    Icon: Database,
    tileClass:
      'bg-gradient-to-br from-violet-50 via-purple-50 to-fuchsia-100/65 text-violet-700 ring-violet-200/80',
    chipClass: 'bg-violet-50/90 text-violet-700 border-violet-200/75',
    accentBorderClass: 'hover:border-violet-300/80',
    topAccentClass: 'from-violet-500/80 via-purple-400/60 to-transparent',
  },
  javascript: {
    id: 'javascript',
    Icon: Braces,
    tileClass:
      'bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-100/80 text-amber-700 ring-amber-200/80',
    chipClass: 'bg-amber-50/90 text-amber-800 border-amber-200/80',
    accentBorderClass: 'hover:border-amber-300/80',
    topAccentClass: 'from-amber-500/80 via-orange-400/60 to-transparent',
  },
  ai: {
    id: 'ai',
    Icon: BrainCircuit,
    tileClass:
      'bg-gradient-to-br from-fuchsia-50 via-pink-50 to-purple-100/70 text-fuchsia-700 ring-fuchsia-200/80',
    chipClass: 'bg-fuchsia-50/90 text-fuchsia-700 border-fuchsia-200/75',
    accentBorderClass: 'hover:border-fuchsia-300/80',
    topAccentClass: 'from-fuchsia-500/80 via-pink-400/60 to-transparent',
  },
  math: {
    id: 'math',
    Icon: Sigma,
    tileClass:
      'bg-gradient-to-br from-indigo-50 via-blue-50 to-violet-100/70 text-indigo-700 ring-indigo-200/80',
    chipClass: 'bg-indigo-50/90 text-indigo-700 border-indigo-200/75',
    accentBorderClass: 'hover:border-indigo-300/80',
    topAccentClass: 'from-indigo-500/80 via-blue-400/60 to-transparent',
  },
  it: {
    id: 'it',
    Icon: Cpu,
    tileClass:
      'bg-gradient-to-br from-sky-50 via-cyan-50 to-blue-100/70 text-sky-700 ring-sky-200/80',
    chipClass: 'bg-sky-50/90 text-sky-700 border-sky-200/75',
    accentBorderClass: 'hover:border-sky-300/80',
    topAccentClass: 'from-sky-500/80 via-cyan-400/60 to-transparent',
  },
  english: {
    id: 'english',
    Icon: Languages,
    tileClass:
      'bg-gradient-to-br from-rose-50 via-pink-50 to-orange-50 text-rose-700 ring-rose-200/80',
    chipClass: 'bg-rose-50/90 text-rose-700 border-rose-200/75',
    accentBorderClass: 'hover:border-rose-300/80',
    topAccentClass: 'from-rose-500/80 via-pink-400/60 to-transparent',
  },
  default: {
    id: 'default',
    Icon: BookOpen,
    tileClass:
      'bg-gradient-to-br from-slate-50 via-slate-100/90 to-slate-200/55 text-slate-600 ring-slate-200/90',
    chipClass: 'bg-slate-100/90 text-slate-600 border-slate-200/80',
    accentBorderClass: 'hover:border-primary/40',
    topAccentClass: 'from-primary/65 via-emerald-400/45 to-transparent',
  },
};

const normalizeCategory = (category?: string | null): string =>
  (category ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export function resolveSubjectTheme(category?: string | null): SubjectTheme {
  const norm = normalizeCategory(category);
  if (!norm) return SUBJECT_THEMES.default;

  if (/(?:^|[\s(/,-])(?:asp\.?net|\.net|dotnet|backend|web\s*api)(?=$|[\s)/,-])/.test(norm)) {
    return SUBJECT_THEMES.aspnet;
  }
  if (/(?:^|[\s(/,-])(?:c#|csharp|c\s*sharp)(?=$|[\s)/,-])/.test(norm)) {
    return SUBJECT_THEMES.csharp;
  }
  if (/\bsql\b|\bdatabase\b|\bcsdl\b|\bmysql\b|\bpostgres\b|\bmongodb\b|\bco so du lieu\b/.test(norm)) {
    return SUBJECT_THEMES.sql;
  }
  if (/\bjavascript\b|\btypescript\b|\bjs\b|\bts\b|\breact\b|\bfrontend\b|\bhtml\b|\bcss\b|\bweb\b/.test(norm)) {
    return SUBJECT_THEMES.javascript;
  }
  if (/\bai\b|\bmachine learning\b|\bdeep learning\b|\bllm\b|\btri tue nhan tao\b|\bpython\b|\bdata\b/.test(norm)) {
    return SUBJECT_THEMES.ai;
  }
  if (/\btoan\b|\bmath\b|\blogic\b|\btu duy\b|\bthuat toan\b|\balgorithm\b/.test(norm)) {
    return SUBJECT_THEMES.math;
  }
  if (/(?:^|[\s(/,-])(?:cntt|it|mang|network|he thong|system|security|bao mat|devops|java|c\+\+)(?=$|[\s)/,-])/.test(norm)) {
    return SUBJECT_THEMES.it;
  }
  if (/\btieng anh\b|\benglish\b|\btoeic\b|\bielts\b|\bngoai ngu\b/.test(norm)) {
    return SUBJECT_THEMES.english;
  }

  return SUBJECT_THEMES.default;
}
