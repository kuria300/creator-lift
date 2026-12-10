import z from 'zod'
import { strongPassword } from './PassSchema'

const email = z
  .string()
  .trim()
  .min(1, { message: "Email is required" })
  .email({ message: "Invalid email address" })

// login stays lenient: older accounts may have passwords made before the strong rules existed
export const LoginSchema = z.object({
  email,
  password: z.string().min(1, { message: "Password is required" }),
})

export const SignupSchema = z
  .object({
    // same rule as the backend's Userserializer.validate_username
    username: z
      .string()
      .trim()
      .regex(/^[a-zA-Z][a-zA-Z0-9_]{4,14}$/, { message: "Username must start with a letter and be 5–15 letters, numbers or _" }),
    email,
    password: strongPassword,
    confirmPassword: z.string().min(1, { message: "Please confirm your password" }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export const ForgotPasswordSchema = z.object({ email })

export const ResetPasswordSchema = z
  .object({
    newPassword: strongPassword,
    confirmNewPassword: z.string().min(1, { message: "Please confirm your new password" }),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  })
