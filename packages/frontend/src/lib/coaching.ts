// Rule-based instant coaching feedback for player decisions

import { type Card, handStrength } from './poker';
import { getHandTier, isOpenableFromPosition, getTierLabel, HandTier } from './preflopRanges';
import { detectDraws, analyzeBoardTexture, type DrawInfo } from './handAnalysis';

export type FeedbackGrade = 'Good' | 'Okay' | 'Mistake';

export interface CoachingFeedback {
  grade: FeedbackGrade;
  message: string;
  detail?: string;
  phase?: 'preflop' | 'flop' | 'turn' | 'river';
  playerAction?: string; // What the user did (e.g. "fold", "raise to $20")
}

export interface PlayerAction {
  action: 'fold' | 'check' | 'call' | 'raise' | 'all-in';
  amount: number;
}

export interface CoachingContext {
  holeCards: Card[];
  communityCards: Card[];
  pot: number;
  currentBet: number;
  playerBet: number; // Player's current bet this round
  chips: number;
  phase: 'preflop' | 'flop' | 'turn' | 'river';
  position: 'early' | 'middle' | 'late' | 'blind';
  bigBlind: number;
  numPlayers: number;
}

/** Evaluate a player's action and provide coaching feedback */
export function evaluateAction(action: PlayerAction, ctx: CoachingContext): CoachingFeedback {
  const strength = handStrength(ctx.holeCards, ctx.communityCards);
  const toCall = Math.min(ctx.chips, ctx.currentBet - ctx.playerBet);
  const potOdds = toCall > 0 ? toCall / (ctx.pot + toCall) : 0;

  if (ctx.phase === 'preflop') {
    return evaluatePreflop(action, ctx, strength);
  }

  return evaluatePostflop(action, ctx, strength, toCall, potOdds);
}

function evaluatePreflop(action: PlayerAction, ctx: CoachingContext, strength: number): CoachingFeedback {
  const tier = getHandTier(ctx.holeCards[0], ctx.holeCards[1]);
  const tierName = tier === HandTier.TRASH ? 'weak' : getTierLabel(tier).toLowerCase();
  const shouldPlay = isOpenableFromPosition(ctx.holeCards[0], ctx.holeCards[1], ctx.position);

  if (action.action === 'check') {
    return {
      grade: tier <= HandTier.STRONG ? 'Okay' : 'Good',
      message: 'You checked your big blind and saw the flop for free.',
      detail: tier <= HandTier.STRONG
        ? 'With a strong hand, consider raising for value.'
        : 'When nobody raises, you can see the flop without adding chips.',
    };
  }

  if (action.action === 'fold' && ctx.currentBet === ctx.playerBet) {
    return { grade: 'Mistake', message: 'You could have checked for free and seen the flop.' };
  }

  if (action.action === 'fold' && ctx.currentBet > ctx.bigBlind && tier !== HandTier.PREMIUM) {
    return { grade: 'Okay', message: 'You folded to a raise.', detail: 'A raise narrows the range of hands worth playing. Compare the price with the strength of your cards.' };
  }

  if (action.action === 'fold') {
    if (shouldPlay) {
      return {
        grade: 'Mistake',
        message: `You folded a ${tierName} hand from ${ctx.position} position — this is a mistake.`,
        detail: `Open-raise here. ${tierName} hands should be played from ${ctx.position} in a ${ctx.numPlayers}-player game.`,
      };
    }
    return {
      grade: 'Good',
      message: `Good fold. This ${tierName} hand is too weak for ${ctx.position} position.`,
      detail: `Folding ${tierName} hands from this position saves chips long-term.`,
    };
  }

  if (action.action === 'call') {
    if (!shouldPlay) {
      return {
        grade: 'Mistake',
        message: `You called with a ${tierName} hand from ${ctx.position} — too loose.`,
        detail: `Consider folding. These cards sit outside the usual opening range for this position.`,
      };
    }
    if (tier <= HandTier.STRONG && ctx.currentBet < ctx.playerBet + ctx.chips) {
      return {
        grade: 'Okay',
        message: `You just called with a ${tierName} hand — leaving value on the table.`,
        detail: `Raise for value. With a ${tierName} hand, raising builds the pot and narrows the field.`,
      };
    }
    return {
      grade: 'Good',
      message: `Good call with a ${tierName} hand from ${ctx.position} position.`,
      detail: `Calling keeps the pot small while seeing a flop at a good price.`,
    };
  }

  if (action.action === 'raise' || action.action === 'all-in') {
    if (!shouldPlay) {
      return {
        grade: 'Mistake',
        message: `You raised a ${tierName} hand from ${ctx.position} — too aggressive.`,
        detail: `Fold. Save raises for at least Playable hands or better positions.`,
      };
    }
    const raiseAmount = action.amount - ctx.currentBet;
    return evaluateBetSizing(raiseAmount, { ...ctx, pot: ctx.pot + ctx.currentBet - ctx.playerBet }, strength, 'raise');
  }

  return { grade: 'Okay', message: 'Reasonable play.' };
}

function evaluatePostflop(
  action: PlayerAction, ctx: CoachingContext, strength: number, toCall: number, potOdds: number
): CoachingFeedback {
  const draws = detectDraws(ctx.holeCards, ctx.communityCards);
  const texture = analyzeBoardTexture(ctx.communityCards);
  const hasSignificantDraw = ctx.phase !== 'river' && (draws.flushDraw || draws.oesd);
  const drawDesc = describeDraws(draws);

  if (action.action === 'fold') {
    if (toCall === 0) {
      return {
        grade: 'Mistake',
        message: 'You folded when you could check for free — giving up equity for nothing.',
        detail: 'Check to stay in the hand at no extra cost.',
      };
    }
    if (hasSignificantDraw && strength > potOdds) {
      return {
        grade: 'Mistake',
        message: `You folded with ${drawDesc} (${draws.totalOuts.toFixed(0)} outs) — the pot odds justified continuing.`,
        detail: `Call $${toCall}. With ${draws.totalOuts.toFixed(0)} outs, compare the price at ${(potOdds * 100).toFixed(0)}% pot odds.`,
      };
    }
    if (strength > potOdds + 0.1) {
      return {
        grade: 'Mistake',
        message: `You folded with this hand — you were getting the right price to continue.`,
        detail: `Call $${toCall}. The pot is $${ctx.pot} with pot odds of ${(potOdds * 100).toFixed(0)}%, so consider how often you can win.`,
      };
    }
    if (strength < 0.2 && !hasSignificantDraw) {
      return {
        grade: 'Good',
        message: `Good fold with a weak hand against a bet.`,
        detail: `You need ~${(potOdds * 100).toFixed(0)}% equity to call profitably, and your hand falls short.`,
      };
    }
    return {
      grade: 'Okay',
      message: `You folded with this hand — borderline decision.`,
      detail: `A call could be justified at ${(potOdds * 100).toFixed(0)}% pot odds, but folding is defensible depending on your read.`,
    };
  }

  if (action.action === 'check') {
    if (strength > 0.7 && ctx.position === 'late') {
      return {
        grade: 'Okay',
        message: `You checked a strong hand in late position — missing value.`,
        detail: texture.wetness === 'wet'
          ? 'Bet 60-75% pot. On this wet board, bet to deny draws and build the pot.'
          : 'Bet 50-65% pot for value. Trapping risks giving free cards.',
      };
    }
    if (strength > 0.7) {
      return {
        grade: 'Good',
        message: `Good check with a strong hand from ${ctx.position} position.`,
        detail: `Out of position, checking lets you trap or see what opponents do first.`,
      };
    }
    return {
      grade: 'Good',
      message: `Good check with this hand.`,
      detail: ctx.position === 'late'
        ? 'Checking in position controls the pot with a marginal hand.'
        : 'Checking out of position avoids bloating the pot.',
    };
  }

  if (action.action === 'call') {
    if (hasSignificantDraw && strength >= potOdds) {
      return {
        grade: 'Good',
        message: `Good call with ${drawDesc} (${draws.totalOuts.toFixed(0)} outs) — correct pot odds.`,
        detail: `Your draw may be worth continuing at ${(potOdds * 100).toFixed(0)}% pot odds.`,
      };
    }
    if (strength < potOdds - 0.1) {
      return {
        grade: 'Mistake',
        message: `The call looks expensive for your hand.`,
        detail: `Fold. You need ~${(potOdds * 100).toFixed(0)}% equity to call $${toCall} into a $${ctx.pot} pot.`,
      };
    }
    if (strength > 0.75 && toCall < ctx.pot * 0.5 && toCall < ctx.chips) {
      return {
        grade: 'Okay',
        message: `You flat-called with this hand — leaving value on the table.`,
        detail: `Raise to 2.5-3x the bet. Extract more value from weaker hands and protect against draws.`,
      };
    }
    return {
      grade: 'Good',
      message: `Good call with this hand.`,
      detail: `Pot odds of ${(potOdds * 100).toFixed(0)}% are favorable for your hand strength.`,
    };
  }

  if (action.action === 'raise' || action.action === 'all-in') {
    if (hasSignificantDraw && strength < 0.5) {
      return {
        grade: 'Good',
        message: `Nice semi-bluff with ${drawDesc} (${draws.totalOuts.toFixed(0)} outs).`,
        detail: `You have fold equity plus ~${draws.totalOuts.toFixed(0)} outs if called — two ways to win.`,
      };
    }
    if (strength < 0.25) {
      return {
        grade: 'Okay',
        message: `You bluffed with a weak hand.`,
        detail: texture.wetness === 'dry'
          ? 'This can work on dry boards where opponents fold more. Make sure your story is consistent.'
          : 'Risky on wet boards — opponents often have draws or made hands they won\'t fold.',
      };
    }
    const raiseAmount = action.amount - ctx.currentBet;
    const sizing = evaluateBetSizing(raiseAmount, { ...ctx, pot: ctx.pot + toCall }, strength, toCall ? 'raise' : 'bet');

    if (sizing.grade === 'Good' && texture.wetness === 'wet') {
      sizing.detail = 'Correct sizing. On this wet board, larger bets deny draws and charge opponents.';
    } else if (sizing.grade === 'Good' && texture.wetness === 'dry') {
      sizing.detail = 'Correct sizing. On this dry board, smaller bets work since draws are unlikely.';
    }

    return sizing;
  }

  return { grade: 'Okay', message: 'Reasonable play.' };
}

function evaluateBetSizing(
  amount: number, ctx: CoachingContext, strength: number, type: 'raise' | 'bet'
): CoachingFeedback {
  const potRatio = amount / Math.max(ctx.pot, 1);

  if (potRatio < 0.25 && amount > 0) {
    return {
      grade: 'Okay',
      message: `Your ${type} of $${amount} is too small (${(potRatio * 100).toFixed(0)}% pot) — gives opponents cheap draws.`,
      detail: `${type === 'raise' ? 'Raise' : 'Bet'} 50-75% pot for value, or 33-50% as a bluff.`,
    };
  }
  if (potRatio > 2) {
    if (strength > 0.8) {
      return {
        grade: 'Okay',
        message: `Large overbet (${(potRatio * 100).toFixed(0)}% pot) — you might scare everyone away and miss value.`,
        detail: `Bet 60-100% pot with strong hands to extract maximum value.`,
      };
    }
    return {
      grade: 'Mistake',
      message: `Overbet (${(potRatio * 100).toFixed(0)}% pot) with a ${strength < 0.4 ? 'weak' : 'medium'} hand — risking too much.`,
      detail: `Bet 50-100% pot. Overbets should be reserved for very strong hands or well-timed bluffs.`,
    };
  }
  if (potRatio >= 0.4 && potRatio <= 1.0) {
    return {
      grade: 'Good',
      message: `Good ${type} sizing — $${amount} is ${(potRatio * 100).toFixed(0)}% of the pot.`,
      detail: strength > 0.6
        ? 'This size charges draws and builds the pot with the best hand.'
        : 'Good size that applies pressure and charges draws.',
    };
  }

  return {
    grade: 'Okay',
    message: `${type === 'raise' ? 'Raise' : 'Bet'} of $${amount} (${(potRatio * 100).toFixed(0)}% pot) is reasonable.`,
  };
}

/** Describe active draws in human-readable form */
function describeDraws(draws: DrawInfo): string {
  const parts: string[] = [];
  if (draws.flushDraw) parts.push('a flush draw');
  if (draws.oesd) parts.push('an open-ended straight draw');
  if (draws.gutshot) parts.push('a gutshot straight draw');
  if (draws.backdoorFlush) parts.push('a backdoor flush draw');
  if (parts.length === 0) return 'draws';
  return parts.join(' and ');
}

/** Calculate overall hand grade for summary */
export function calculateHandGrade(feedbacks: CoachingFeedback[]): { grade: FeedbackGrade; score: number } {
  if (feedbacks.length === 0) return { grade: 'Okay', score: 50 };

  const scores = feedbacks.map((f) => {
    switch (f.grade) {
      case 'Good': return 100;
      case 'Okay': return 60;
      case 'Mistake': return 20;
    }
  });

  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;

  let grade: FeedbackGrade;
  if (avg >= 75) grade = 'Good';
  else if (avg >= 45) grade = 'Okay';
  else grade = 'Mistake';

  return { grade, score: Math.round(avg) };
}

export function letterGrade(score: number) {
  return score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : score >= 30 ? 'D' : 'F';
}
