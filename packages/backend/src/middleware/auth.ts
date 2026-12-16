import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '@clerk/backend';
import '../lib/env.js';
import { playerResolver } from '../lib/playerIdentity.js';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        sessionId: string;
      };
    }
  }
}

const secretKey = process.env.CLERK_SECRET_KEY;
const live = secretKey?.startsWith('sk_live_') ?? false;
const resolvePlayer = playerResolver(process.env.CLERK_PLAYER_LINKS, live);
const origins = ['https://pokercoach.cc', 'https://www.pokercoach.cc'];

async function authenticate(req: Request) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token || !secretKey) return;

  const claims = await verifyToken(token, { secretKey });
  if (live && (claims.iss !== 'https://clerk.pokercoach.cc' ||
      !claims.sid || !claims.azp || !origins.includes(claims.azp))) return;

  return { userId: resolvePlayer(claims.sub), sessionId: claims.sid || '' };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  req.auth = await authenticate(req).catch(() => undefined);
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication failed' });
    return;
  }
  next();
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  req.auth = await authenticate(req).catch(() => undefined);
  next();
}
