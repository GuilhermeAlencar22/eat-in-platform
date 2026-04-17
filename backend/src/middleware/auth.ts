import { Request, Response, NextFunction } from 'express'
import { verifyToken, verifyCustomerToken, JwtPayload, CustomerJwtPayload } from '../lib/jwt'

declare global {
  namespace Express {
    interface Request {
      staff?: JwtPayload
      customer?: CustomerJwtPayload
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
    // Reject customer tokens — they share the same JWT_SECRET but must not access staff routes
    if ((payload as unknown as { type?: string }).type === 'customer') {
      return res.status(401).json({ error: 'Token inválido' })
    }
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

export function requireCustomer(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Não autenticado' })
  }
  try {
    const payload = verifyCustomerToken(authHeader.slice(7))
    req.customer = payload
    next()
  } catch {
    return res.status(401).json({ error: 'Token inválido' })
  }
}
