import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AuthClaims {
  sub: string;       // UUID
  externalId: string;
  username: string;
  role: 'STUDENT' | 'STAFF';
}

export interface AuthedRequest extends Request {
  user?: AuthClaims;
}

export function signToken(claims: AuthClaims): string {
  return jwt.sign(claims, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.slice(7).trim();
  try {
    req.user = jwt.verify(token, env.JWT_SECRET) as AuthClaims;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      req.user = jwt.verify(header.slice(7).trim(), env.JWT_SECRET) as AuthClaims;
    } catch {
      req.user = undefined;
    }
  }
  return next();
}

export function requireStaff(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role !== 'STAFF') {
    return res.status(403).json({ error: 'Staff/Admin privilege required' });
  }
  return next();
}
