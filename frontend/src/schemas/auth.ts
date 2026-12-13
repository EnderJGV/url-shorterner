import { z } from 'zod'

const email = z.string().trim().pipe(z.email('Confira o e-mail.'))

export const loginSchema = z.object({
  name: z.string(),
  email,
  password: z.string().min(1, 'Digite sua senha.'),
})

// Mesmas regras de Register, em src/app/schemas.py
export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Digite seu nome.').max(80, 'Use até 80 caracteres.'),
  email,
  password: z.string().min(8, 'Use pelo menos 8 caracteres.').max(128, 'Use até 128 caracteres.'),
})

export type AuthValues = z.infer<typeof registerSchema>

export const forgotSchema = z.object({ email })

export const newPasswordSchema = z
  .object({ password: registerSchema.shape.password, confirm: z.string() })
  .refine((values) => values.password === values.confirm, { message: 'As senhas não são iguais.', path: ['confirm'] })
