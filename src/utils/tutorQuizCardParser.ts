export interface TutorQuizCardData {
  questionId: number;
  resultId?: number | null;
  category?: string;
  level?: string | null;
  content: string;
  imageUrl?: string | null;
  options: Array<{ letter: string; text: string }>;
}

export function parseQuizCardJson(rawJson: string): TutorQuizCardData | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<TutorQuizCardData>;
    if (
      !parsed ||
      typeof parsed.questionId !== 'number' ||
      parsed.questionId <= 0 ||
      typeof parsed.content !== 'string' ||
      !parsed.content.trim() ||
      !Array.isArray(parsed.options) ||
      parsed.options.length < 2
    ) {
      return null;
    }

    const cleanOptions = parsed.options.filter(
      (opt): opt is { letter: string; text: string } =>
        Boolean(
          opt &&
            typeof opt.letter === 'string' &&
            /^[A-D]$/i.test(opt.letter.trim()) &&
            typeof opt.text === 'string' &&
            opt.text.trim().length > 0
        )
    );

    if (cleanOptions.length < 2) return null;

    return {
      questionId: parsed.questionId,
      resultId: typeof parsed.resultId === 'number' ? parsed.resultId : null,
      category: typeof parsed.category === 'string' ? parsed.category : 'Chưa phân loại',
      level: typeof parsed.level === 'string' ? parsed.level : null,
      content: parsed.content,
      imageUrl: typeof parsed.imageUrl === 'string' ? parsed.imageUrl : null,
      options: cleanOptions.map((o) => ({ letter: o.letter.trim().toUpperCase(), text: o.text })),
    };
  } catch {
    return null;
  }
}
