import jwt from 'jsonwebtoken'
import { env } from '../config/env'

export interface JwtPayload {
  staffId: string
  restaurantId: string
  role: string
}

export interface CustomerJwtPayload {
  customerId: string
  type: 'customer'
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions)
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload
}

export function signCustomerToken(customerId: string): string {
  return jwt.sign({ customerId, type: 'customer' }, env.JWT_SECRET, { expiresIn: '30d' } as jwt.SignOptions)
}

export function verifyCustomerToken(token: string): CustomerJwtPayload {
  const payload = jwt.verify(token, env.JWT_SECRET) as CustomerJwtPayload
  if (payload.type !== 'customer') throw new Error('Invalid token type')
  return payload
}
