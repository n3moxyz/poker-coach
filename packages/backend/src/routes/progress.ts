import { practiceQuestion } from '../lib/practiceQuestion.js';
import { createHash } from 'node:crypto';
import { calculateModuleStatus, MASTERY_MINIMUM } from '../services/moduleStatusService.js';
import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { calculateXp, hasAnsweredToday, updateUserXp } from '../services/xpService.js';
import { updateStreak, getStreak } from '../services/streakService.js';
import { checkAndAwardAchievements } from '../services/achievementService.js';
import { ensureUserExists } from '../services/userService.js';
import prisma from '../lib/prisma.js';

const router = Router();

// Get user's overall progress
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.auth!.userId;

    // Ensure user exists before creating related records
    await ensureUserExists(userId);

    // Get or create user stats
    let stats = await prisma.userStats.findUnique({
      where: { userId },
    });

    if (!stats) {
      stats = await prisma.userStats.create({
        data: { userId },
      });
    }

    // Fetch streak, module progress, and module count in parallel
    const [streak, moduleProgress, totalModules] = await Promise.all([
      getStreak(prisma, userId),
      prisma.userProgress.findMany({
        where: { userId },
        include: { module: true },
      }),
      prisma.module.count(),
    ]);

    const masteredCount = moduleProgress.filter((p) => p.status === 'MASTERED').length;

    res.json({
      stats: {
        totalXp: stats.totalXp,
        level: stats.level,
        xpToNextLevel: Math.floor(100 * Math.pow(stats.level + 1, 1.5)) - stats.totalXp,
        totalQuestions: stats.totalQuestions,
        totalCorrect: stats.totalCorrect,
        accuracy:
          stats.totalQuestions > 0
            ? Math.round((stats.totalCorrect / stats.totalQuestions) * 100)
            : 0,
      },
      streak: {
        current: streak.currentStreak,
        longest: streak.longestStreak,
        freezes: streak.streakFreezes,
        isActiveToday: streak.isActiveToday,
      },
      modules: {
        total: totalModules,
        mastered: masteredCount,
        inProgress: moduleProgress.filter((p) => p.status === 'IN_PROGRESS').length,
      },
    });
  } catch (error) {
    console.error('Error fetching progress:', error);
    res.status(500).json({ error: 'Failed to fetch progress' });
  }
});

// Serialize a player's awards. A retry after a lost response reuses the answer ID.
router.post('/answer', requireAuth, async (req, res) => {
  try {
    const userId = req.auth!.userId;
    const { questionId, answer, timeSpent, attemptId } = req.body;
    if (typeof questionId !== 'string' || typeof answer !== 'string' || !answer ||
        (attemptId !== undefined && (typeof attemptId !== 'string' || !/^[\w-]{1,80}$/.test(attemptId))) ||
        (timeSpent !== undefined && (!Number.isSafeInteger(timeSpent) || timeSpent < 0 || timeSpent > 2147483647))) {
      res.status(400).json({ error: 'Invalid answer' });
      return;
    }

    const storedQuestion = await prisma.question.findUnique({ where: { id: questionId }, include: { module: true } });
    if (!storedQuestion || storedQuestion.isPlacementTest) {
      res.status(404).json({ error: 'Practice question not found' });
      return;
    }
    const question = practiceQuestion(storedQuestion);
    const content = question.content as { options?: string[]; players?: { name: string }[] };
    const choices = question.type === 'HAND_COMPARE' ? ['hand1', 'hand2']
      : question.type === 'PLAY_FOLD' ? ['Play', 'Fold']
      : question.type === 'MULTIWAY_SHOWDOWN' ? content.players?.map(p => p.name)
      : content.options;
    if (!choices?.includes(answer)) {
      res.status(400).json({ error: 'Choose an available answer' });
      return;
    }

    await ensureUserExists(userId);
    const id = attemptId ? createHash('sha256').update(JSON.stringify([userId, attemptId])).digest('hex') : undefined;
    const result = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const stats = await tx.userStats.findUnique({ where: { userId } });
      if ((stats?.totalXp ?? 0) < question.module.unlockRequirement) return { error: 'Module locked', status: 403 };

      const previous = id ? await tx.userAnswer.findUnique({ where: { id } }) : null;
      if (previous && (previous.questionId !== questionId || previous.answer !== answer)) {
        return { error: 'This attempt already has a different answer', status: 409 };
      }

      const isCorrect = answer.toLowerCase() === question.correctAnswer.toLowerCase();
      const streak = previous ? await getStreak(tx, userId) : await updateStreak(tx, userId);
      const xp = isCorrect ? calculateXp({
        difficulty: question.difficulty,
        currentStreak: streak.currentStreak,
        isFirstToday: !await hasAnsweredToday(tx, userId),
      }) : { totalXp: 0, breakdown: { base: 0, difficultyBonus: 0, streakBonus: 0, dailyBonus: 0 } };
      const earned = previous?.xpEarned ?? xp.totalXp;
      if (previous) xp.breakdown.dailyBonus = Math.max(0, earned - (xp.totalXp - xp.breakdown.dailyBonus));

      const moduleId = question.moduleId;
      const where = { userId_moduleId: { userId, moduleId } };
      const progress = await tx.userProgress.upsert({
        where, create: { userId, moduleId, status: 'UNLOCKED' }, update: {},
      });
      let masteryBonus = 0;
      if (!previous) {
        await tx.userAnswer.create({ data: { id, userId, questionId, answer, timeSpent, isCorrect, xpEarned: earned } });
        progress.totalAnswers++;
        if (isCorrect) progress.correctAnswers++;
        const status = calculateModuleStatus({ userProgress: progress, isUnlocked: true });
        if (status === 'MASTERED' && progress.status !== 'MASTERED') masteryBonus = question.module.masteryXpBonus;
        progress.status = status;
        progress.masteryScore = progress.correctAnswers * 100 / progress.totalAnswers;
        await tx.userProgress.update({ where, data: {
          totalAnswers: progress.totalAnswers, correctAnswers: progress.correctAnswers,
          status, masteryScore: progress.masteryScore,
          currentStreak: isCorrect ? { increment: 1 } : 0,
        } });
        await updateUserXp(tx, userId, earned + masteryBonus);
        await tx.userStats.update({ where: { userId }, data: {
          totalQuestions: { increment: 1 }, totalCorrect: { increment: Number(isCorrect) },
        } });
      }

      const achievements = previous ? [] : await checkAndAwardAchievements(tx, userId);
      const updated = await tx.userStats.findUniqueOrThrow({ where: { userId } });
      return {
        isCorrect, correctAnswer: question.correctAnswer, explanation: question.explanation,
        xp: { earned, breakdown: xp.breakdown, masteryBonus, total: updated.totalXp },
        streak: {
          current: streak.currentStreak, freezeUsed: 'freezeUsed' in streak && streak.freezeUsed,
          newFreezeEarned: 'newFreezeEarned' in streak && streak.newFreezeEarned,
        },
        moduleProgress: {
          status: progress.status, masteryScore: progress.masteryScore, achievedMastery: masteryBonus > 0,
          questionsAnswered: progress.totalAnswers,
          questionsToMastery: Math.max(0, MASTERY_MINIMUM - progress.totalAnswers),
        },
        levelUp: updated.level > (stats?.level ?? 1) ? { newLevel: updated.level } : null,
        achievements,
      };
    });
    if ('error' in result) res.status(result.status!).json({ error: result.error });
    else res.json(result);
  } catch (error) {
    console.error('Error submitting answer:', error);
    res.status(500).json({ error: 'Failed to submit answer' });
  }
});

// Complete a practice session
router.post('/complete-session', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.auth!.userId;
    const { moduleSlug, correctCount, totalCount } = req.body;

    if (!moduleSlug || correctCount === undefined || totalCount === undefined) {
      res.status(400).json({ error: 'moduleSlug, correctCount, and totalCount are required' });
      return;
    }

    // Get the module
    const module = await prisma.module.findUnique({
      where: { slug: moduleSlug },
    });

    if (!module) {
      res.status(404).json({ error: 'Module not found' });
      return;
    }

    // Get current progress
    const progress = await prisma.userProgress.findUnique({
      where: {
        userId_moduleId: { userId, moduleId: module.id },
      },
    });

    if (!progress) {
      res.status(404).json({ error: 'No progress found for this module' });
      return;
    }

    // Practice writes already committed. A client summary cannot grant a milestone.
    const newStatus = progress.status;
    const sessionAccuracy = totalCount > 0 ? (correctCount / totalCount) * 100 : 0;

    res.json({
      status: newStatus,
      sessionAccuracy: Math.round(sessionAccuracy),
      correctCount,
      totalCount,
    });
  } catch (error) {
    console.error('Error completing session:', error);
    res.status(500).json({ error: 'Failed to complete session' });
  }
});

export default router;
