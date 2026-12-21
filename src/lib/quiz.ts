/** How many questions one round has. */
export const QUESTION_COUNT = 10;

/** What a quiz round draws from. */
export type QuizMode =
  | { kind: "level" }
  | { kind: "category"; categoryId: number }
  | { kind: "question"; questionId: string };
