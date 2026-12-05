export class IdentityDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Registration data breaks a rule (e-mail format, password strength, names). */
export class IdentityValidationError extends IdentityDomainError {}
/** An account with this e-mail already exists. */
export class IdentityConflictError extends IdentityDomainError {}
/** Wrong e-mail or password. */
export class AuthenticationError extends IdentityDomainError {}
/** Correct credentials, but the account is not active. */
export class InactiveAccountError extends IdentityDomainError {}
/** No session, an unknown token, or an expired session. */
export class SessionError extends IdentityDomainError {}
