import { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { Prisma } from '@prisma/client'

export function errorHandler(err: Error, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Dados inválidos',
      details: err.errors,
    })
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Registro não encontrado' })
    }
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Dado duplicado' })
    }
    console.error('[Prisma]', err.code, err.message)
    return res.status(500).json({ error: 'Erro interno do servidor' })
  }

  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError ||
    err instanceof Prisma.PrismaClientUnknownRequestError
  ) {
    console.error('[Prisma]', err.message)
    return res.status(503).json({ error: 'Serviço temporariamente indisponível' })
  }

  console.error(err)

  return res.status(500).json({
    error: process.env.NODE_ENV === 'production' ? 'Erro interno do servidor' : err.message,
  })
}
