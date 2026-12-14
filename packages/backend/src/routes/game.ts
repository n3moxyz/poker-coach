import { createHash } from 'node:crypto';
import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { updateUserXp } from '../services/xpService.js';
import { getStreak, updateStreak } from '../services/streakService.js';
import { checkAndAwardAchievements } from '../services/achievementService.js';
import { ensureUserExists } from '../services/userService.js';
import {
  calculateGameXp,
  hasPlayedToday,
  getGameStats,
  getHandHistory,
  getHandById,
} from '../services/gameService.js';
import { analyzeStreet, generateHandSummary } from '../services/coachingService.js';
import prisma from '../lib/prisma.js';

const router = Router();

// Complete a hand and award XP
router.post('/complete-hand', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.auth!.userId;
    const {
      playerCount,
      difficulty,
      smallBlind,
      bigBlind,
      handHistory,
      result,
      chipsDelta,
      overallGrade,
      duration,
    } = req.body;

    if (!playerCount || !difficulty || !handHistory || !result) {
      res.status(400).json({
        error: 'playerCount, difficulty, handHistory, and result are required',
      });
      return;
    }

    await ensureUserExists(userId);

    const id = typeof handHistory.id === 'string'
      ? createHash('sha256').update(JSON.stringify([userId, handHistory.id])).digest('hex')
      : undefined;
    const response = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const previous = id ? await tx.pokerHand.findUnique({ where: { id } }) : null;
      const streak = previous ? await getStreak(tx, userId) : await updateStreak(tx, userId);
      const xp = calculateGameXp(difficulty, overallGrade || 'C', !await hasPlayedToday(tx, userId), streak.currentStreak);
      if (previous) xp.breakdown.daily = Math.max(0, previous.xpEarned - (xp.xp - xp.breakdown.daily));
      const hand = previous ?? await tx.pokerHand.create({
        data: {
          id, userId, playerCount, difficulty, smallBlind: smallBlind || 1, bigBlind: bigBlind || 2,
          handHistory, result, chipsDelta: chipsDelta || 0, xpEarned: xp.xp,
          overallGrade: overallGrade || null, duration: duration || null,
        },
      });
      const xpUpdate = previous ? null : await updateUserXp(tx, userId, hand.xpEarned);
      const achievements = previous ? [] : await checkAndAwardAchievements(tx, userId);
      return {
        handId: hand.id, xpEarned: hand.xpEarned, breakdown: xp.breakdown,
        streak: { current: streak.currentStreak, freezeUsed: 'freezeUsed' in streak && streak.freezeUsed, newFreezeEarned: 'newFreezeEarned' in streak && streak.newFreezeEarned },
        levelUp: xpUpdate?.leveledUp ? { newLevel: xpUpdate.level } : null,
        achievements,
      };
    });
    res.json(response);
  } catch (error) {
    console.error('Error completing hand:', error);
    res.status(500).json({ error: 'Failed to complete hand' });
  }
});

// Get a single hand with full handHistory JSON
router.get('/hand/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.auth!.userId;
    const hand = await getHandById(prisma, userId, req.params.id);

    if (!hand) {
      res.status(404).json({ error: 'Hand not found' });
      return;
    }

    res.json(hand);
  } catch (error) {
    console.error('Error fetching hand:', error);
    res.status(500).json({ error: 'Failed to fetch hand' });
  }
});

// Get game history
router.get('/history', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.auth!.userId;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    const { hands, total } = await getHandHistory(prisma, userId, limit, offset);

    res.json({ hands, total, limit, offset });
  } catch (error) {
    console.error('Error fetching game history:', error);
    res.status(500).json({ error: 'Failed to fetch game history' });
  }
});

// Get game stats
router.get('/stats', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.auth!.userId;
    const stats = await getGameStats(prisma, userId);
    res.json(stats);
  } catch (error) {
    console.error('Error fetching game stats:', error);
    res.status(500).json({ error: 'Failed to fetch game stats' });
  }
});

// Per-street coaching analysis
router.post('/coach', requireAuth, async (req: Request, res: Response) => {
  try {
    const { handHistory, street, playerAction, playerCards, communityCards, potSize, position, quality } = req.body;

    if (!handHistory || !street || !playerAction) {
      res.status(400).json({
        error: 'handHistory, street, and playerAction are required',
      });
      return;
    }

    const result = await analyzeStreet(
      { handHistory, street, playerAction, playerCards, communityCards, potSize, position },
      quality === 'sharp' ? 'sharp' : 'standard'
    );

    if (!result) {
      // Fallback when LLM unavailable
      res.json({
        grade: 'B',
        analysis: 'Coaching analysis is currently unavailable. Keep practicing!',
        optimalPlay: playerAction,
        concepts: [],
      });
      return;
    }

    res.json(result);
  } catch (error) {
    console.error('Error getting coaching:', error);
    res.status(500).json({ error: 'Failed to get coaching' });
  }
});

// End-of-hand summary
router.post('/hand-summary', requireAuth, async (req: Request, res: Response) => {
  try {
    const { handHistory, quality } = req.body;

    if (!handHistory) {
      res.status(400).json({ error: 'handHistory is required' });
      return;
    }

    const result = await generateHandSummary(
      handHistory,
      quality === 'sharp' ? 'sharp' : 'standard'
    );

    if (!result) {
      // Fallback when LLM unavailable
      res.json({
        overallGrade: 'B',
        streetAnalysis: [],
        keyLessons: ['Coaching summary is currently unavailable.'],
        coachNote: 'Keep practicing! Your hands are being recorded for review.',
      });
      return;
    }

    res.json(result);
  } catch (error) {
    console.error('Error generating hand summary:', error);
    res.status(500).json({ error: 'Failed to generate hand summary' });
  }
});

export default router;
