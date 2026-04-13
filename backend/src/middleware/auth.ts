import { Request, Response, NextFunction } from 'express'
import { verifyToken, JwtPayload } from '../lib/jwt'

declare global {
  namespace Express {
    interface Request {
      staff?: JwtPayload
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticação não fornecido' })
  }

  const token = authHeader.slice(7)

  try {
    const payload = verifyToken(token)
    req.staff = payload
    next()
  } catch {
    return res.status(401).json({ error: 'Token inválido ou expirado' })
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.staff) {
      return res.status(401).json({ error: 'Não autenticado' })
    }

    if (!roles.includes(req.staff.role)) {
      return res.status(403).json({ error: 'Permissão insuficiente' })
    }

    next()
  }
}
