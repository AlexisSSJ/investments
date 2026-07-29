export type AuthError =
  | { kind: 'invalid_credentials'; message: string }
  | { kind: 'email_in_use'; message: string }
  | { kind: 'weak_password'; message: string }
  | { kind: 'rate_limited'; message: string }
  | { kind: 'unknown'; message: string }

export function mapAuthError(err: unknown): AuthError {
  const message = err instanceof Error ? err.message : String(err)

  if (/already registered/i.test(message)) {
    return { kind: 'email_in_use', message: 'Este correo ya está registrado.' }
  }
  if (/invalid login credentials/i.test(message)) {
    return { kind: 'invalid_credentials', message: 'Correo o contraseña incorrectos.' }
  }
  if (/password/i.test(message) && /at least|short|6 characters/i.test(message)) {
    return { kind: 'weak_password', message: 'La contraseña debe tener al menos 6 caracteres.' }
  }
  if (/rate limit/i.test(message)) {
    return { kind: 'rate_limited', message: 'Demasiados intentos. Espera un momento.' }
  }
  return { kind: 'unknown', message: 'Algo salió mal. Intenta de nuevo.' }
}
