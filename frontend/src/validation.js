// Client-side validation of the auth forms. It only saves pointless requests and gives instant feedback:
// the backend still validates everything, because the API can be called without this frontend.
// The rules mirror backend/src/features/identity/identity.validators.ts.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPPERCASE_PATTERN = /\p{Lu}/u;
const DIGIT_PATTERN = /\d/;
const SPECIAL_CHARACTER_PATTERN = /[!@#$%^&*()_\-+=[{\]};:'",<.>/?\\|`~]/;
const NAME_PATTERN = /^[\p{L}][\p{L}' -]*$/u;
export const MIN_PASSWORD_LENGTH = 8;

function validateEmail(email) {
  if (!email.trim()) return 'Email jest wymagany.';
  if (!EMAIL_PATTERN.test(email.trim())) return 'Niepoprawny adres email.';
  return null;
}

function validateName(value, label) {
  const name = value.trim();
  if (!name) return `${label} jest wymagane.`;
  if (name.length < 2 || name.length > 50) return `${label} musi mieć od 2 do 50 znaków.`;
  if (!NAME_PATTERN.test(name)) return `${label} może zawierać tylko litery, spacje, myślniki i apostrofy.`;
  return null;
}

function validateNewPassword(password) {
  if (!password) return 'Hasło jest wymagane.';
  if (password.length < MIN_PASSWORD_LENGTH) return `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków.`;
  if (password.length > 128) return 'Hasło może mieć najwyżej 128 znaków.';
  if (!UPPERCASE_PATTERN.test(password)) return 'Hasło musi zawierać wielką literę.';
  if (!DIGIT_PATTERN.test(password)) return 'Hasło musi zawierać cyfrę.';
  if (!SPECIAL_CHARACTER_PATTERN.test(password)) return 'Hasło musi zawierać znak specjalny.';
  return null;
}

/** Returns { field: message } for every invalid field; an empty object means the form can be sent. */
function collectErrors(checks) {
  return Object.fromEntries(Object.entries(checks).filter(([, message]) => message));
}

export function validateRegisterForm(form) {
  return collectErrors({
    firstName: validateName(form.firstName, 'Imię'),
    lastName: validateName(form.lastName, 'Nazwisko'),
    email: validateEmail(form.email),
    password: validateNewPassword(form.password),
    confirmPassword: !form.confirmPassword
      ? 'Powtórz hasło.'
      : form.password !== form.confirmPassword
        ? 'Hasła nie są identyczne.'
        : null,
  });
}

export function validateLoginForm({ email, password }) {
  return collectErrors({
    email: validateEmail(email),
    password: password ? null : 'Hasło jest wymagane.',
  });
}
