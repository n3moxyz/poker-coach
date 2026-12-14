/**
 * Module Status Service
 *
 * Centralized logic for calculating module status based on user progress.
 * This prevents divergence between different parts of the codebase.
 */

export type ModuleStatus = 'LOCKED' | 'UNLOCKED' | 'IN_PROGRESS' | 'COMPLETED' | 'MASTERED';

const COMPLETION_ACCURACY = 70;
const MASTERY_ACCURACY = 80;

interface UserProgress {
  status: string;
  correctAnswers: number;
  totalAnswers: number;
}

interface CalculateStatusParams {
  userProgress: UserProgress | null | undefined;
  isUnlocked: boolean;
}

export const MASTERY_MINIMUM = 20;
export const COMPLETION_MINIMUM = 10;

// Keep earned milestones. A later mistake must not allow another bonus.
export function calculateModuleStatus({ userProgress, isUnlocked }: CalculateStatusParams): ModuleStatus {
  if (!isUnlocked) return 'LOCKED';
  if (!userProgress?.totalAnswers) return 'UNLOCKED';
  const { status, correctAnswers, totalAnswers } = userProgress;
  const accuracy = correctAnswers * 100 / totalAnswers;
  if (status === 'MASTERED' || (totalAnswers >= MASTERY_MINIMUM && accuracy >= MASTERY_ACCURACY)) return 'MASTERED';
  if (status === 'COMPLETED' || (totalAnswers >= COMPLETION_MINIMUM && accuracy >= COMPLETION_ACCURACY)) return 'COMPLETED';
  return 'IN_PROGRESS';
}
