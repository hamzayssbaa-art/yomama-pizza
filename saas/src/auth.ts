import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { COOKIE_NAME, JWT_SECRET } from './config.ts';
import { one, type Role, type UserRow } from './db.ts';

export type Session = {
  id: number;
  email: string;
  role: Role;
  tenantId: number | null;
  name: string;
};

declare global {
  namespace Express {
    interface Request {
      session?: Session;
    }
  }
}

export function signSession(user: UserRow) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, tenantId: user.tenant_id, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function readSession(req: Request): Session | undefined {
  const token = req.cookies?.[COOKIE_NAME] || bearer(req);
  if (!token) return;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as Session;
    const user = one<UserRow>('SELECT * FROM users WHERE id = ?', payload.id);
    if (!user) return;
    return { id: user.id, email: user.email, role: user.role, tenantId: user.tenant_id, name: user.name };
  } catch {
    return;
  }
}

function bearer(req: Request) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return;
  return h.slice(7);
}

export function attachSession(req: Request, _res: Response, next: NextFunction) {
  req.session = readSession(req);
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session) return res.status(401).json({ error: 'Sign in required' });
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.session) return res.status(401).json({ error: 'Sign in required' });
    if (!roles.includes(req.session.role)) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}

/** Tenant staff may only touch their own tenant. Super-admin may pass tenantId. */
export function scopedTenantId(req: Request, requested?: number | null) {
  const s = req.session;
  if (!s) return null;
  if (s.role === 'superadmin') return requested ?? s.tenantId;
  return s.tenantId;
}
