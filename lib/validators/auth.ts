import { z } from 'zod'

export const LoginSchema = z.object({
  email: z.string().trim().email('Correo inválido').max(255).transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Contraseña requerida').refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    'La contraseña no puede superar 72 bytes',
  ),
}).strict()

export type LoginInput = z.infer<typeof LoginSchema>

export const RegisterSchema = z.object({
  distributorName: z.string().trim().min(2).max(255),
  name: z.string().trim().min(2).max(255),
  email: z.string().trim().email().max(255).transform((value) => value.toLowerCase()),
  password: z.string().min(12).refine((value) => new TextEncoder().encode(value).length <= 72),
  confirmPassword: z.string(),
}).strict().refine((data) => data.password === data.confirmPassword, {
  message: 'Las contraseñas no coinciden',
  path: ['confirmPassword'],
})

export type RegisterInput = z.infer<typeof RegisterSchema>
