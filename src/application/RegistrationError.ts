/** Only registry diagnostics have standalone CLI messages. */
export class RegistrationError extends Error {
  constructor(readonly kind: 'duplicate registration' | 'plugin manifest mismatch', detail: string) {
    super(kind + ': ' + detail);
  }
}
