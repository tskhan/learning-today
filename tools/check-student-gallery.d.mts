// Types for check-student-gallery.mjs, so the portal's TypeScript tests can import it.
export function roundHalfEven(x: number): number;
export const OVERALL_WEIGHTS: { concept: number; design: number; usability: number; uniqueness: number };
export function overallOf(scores: { concept: number; design: number; usability: number; uniqueness: number }): number;
export function competitionRanks(scores: number[]): number[];
export function checkGallery(input: { gallery: string; index?: string | null; readme?: string | null }): {
  problems: string[];
  summary: string;
};
