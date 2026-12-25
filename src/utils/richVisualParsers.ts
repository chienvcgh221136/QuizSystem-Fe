export interface ComparisonRow {
  label: string;
  left: string;
  right: string;
}

export interface ComparisonBlockData {
  title?: string;
  leftTitle: string;
  rightTitle: string;
  rows: ComparisonRow[];
}

export interface ChartDatum {
  label: string;
  value: number;
  subLabel?: string;
}

export interface ChartBlockData {
  type: 'cot' | 'tron' | 'tien-do';
  title: string;
  unit?: string;
  data: ChartDatum[];
}

export function parseComparisonBlock(raw: string): ComparisonBlockData | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1) Thử parse JSON trước
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Partial<ComparisonBlockData>;
      if (
        obj &&
        typeof obj.leftTitle === 'string' &&
        typeof obj.rightTitle === 'string' &&
        Array.isArray(obj.rows)
      ) {
        const rows = obj.rows.filter(
          (r): r is ComparisonRow =>
            Boolean(
              r &&
                typeof r.label === 'string' &&
                typeof r.left === 'string' &&
                typeof r.right === 'string'
            )
        );
        if (rows.length > 0) {
          return {
            title: typeof obj.title === 'string' ? obj.title : undefined,
            leftTitle: obj.leftTitle.trim(),
            rightTitle: obj.rightTitle.trim(),
            rows,
          };
        }
      }
    } catch {
      return null;
    }
  }

  // 2) Định dạng gọn dạng pipe:
  // Dòng 1: Tiêu chí | Bên A | Bên B  (hoặc Bên A | Bên B)
  // Các dòng sau: Nhãn | Giá trị A | Giá trị B
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\|?\s*:?-+:?\s*\|/.test(l));

  if (lines.length < 2) return null;

  const splitCols = (line: string): string[] =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  const header = splitCols(lines[0]);
  let leftTitle: string;
  let rightTitle: string;

  if (header.length === 2) {
    [leftTitle, rightTitle] = header;
  } else if (header.length >= 3) {
    leftTitle = header[1];
    rightTitle = header[2];
  } else {
    return null;
  }

  const rows: ComparisonRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCols(lines[i]);
    if (cols.length >= 3) {
      rows.push({ label: cols[0], left: cols[1], right: cols[2] });
    } else if (cols.length === 2) {
      rows.push({ label: `Điểm ${i}`, left: cols[0], right: cols[1] });
    }
  }

  if (rows.length === 0) return null;
  return { leftTitle, rightTitle, rows };
}

export function parseChartBlock(raw: string): ChartBlockData | null {
  try {
    const obj = JSON.parse(raw.trim()) as Partial<ChartBlockData>;
    if (!obj || !Array.isArray(obj.data) || obj.data.length === 0) return null;
    if (obj.type !== 'cot' && obj.type !== 'tron' && obj.type !== 'tien-do') return null;

    const cleanData = obj.data
      .filter(
        (d): d is ChartDatum =>
          Boolean(
            d &&
              typeof d.label === 'string' &&
              d.label.trim().length > 0 &&
              typeof d.value === 'number' &&
              Number.isFinite(d.value) &&
              d.value >= 0
          )
      )
      .slice(0, 12);

    if (cleanData.length === 0) return null;

    return {
      type: obj.type,
      title: typeof obj.title === 'string' ? obj.title : 'Biểu đồ thống kê',
      unit: typeof obj.unit === 'string' ? obj.unit : undefined,
      data: cleanData,
    };
  } catch {
    return null;
  }
}
