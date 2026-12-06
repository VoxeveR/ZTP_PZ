import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { apiPost } from '../api/client';
import FormField from '../components/FormField';
import { MIN_PASSWORD_LENGTH, validateRegisterForm } from '../validation';

const EMPTY_FORM = { firstName: '', lastName: '', email: '', password: '', confirmPassword: '' };

const FIELDS = [
  { name: 'firstName', label: 'Imię', type: 'text', autoComplete: 'given-name' },
  { name: 'lastName', label: 'Nazwisko', type: 'text', autoComplete: 'family-name' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Hasło', type: 'password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Powtórz hasło', type: 'password', autoComplete: 'new-password' },
];

function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    const next = { ...form, [event.target.name]: event.target.value };
    setForm(next);
    // After the first submit attempt the messages follow what the user types.
    if (submitted) setFieldErrors(validateRegisterForm(next));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitted(true);

    // Invalid data: show the messages and send no request.
    const errors = validateRegisterForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setLoading(true);
    try {
      await apiPost('/auth/register', {
        ...form,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
      });
      toast.success('Konto zostało utworzone. Możesz się zalogować.');
      navigate('/login');
    } catch (err) {
      // E.g. 409 when the e-mail is already registered.
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page auth-page">
      <section className="card">
        <h1>Rejestracja</h1>
        <form onSubmit={handleSubmit} noValidate>
          {FIELDS.map((field) => (
            <FormField
              key={field.name}
              {...field}
              value={form[field.name]}
              onChange={handleChange}
              error={fieldErrors[field.name]}
            />
          ))}
          <p className="hint">
            Hasło: min. {MIN_PASSWORD_LENGTH} znaków, wielka litera, cyfra i znak specjalny.
          </p>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? 'Rejestracja...' : 'Zarejestruj się'}
          </button>
        </form>
        <p className="muted">
          Masz już konto? <Link to="/login">Zaloguj się</Link>
        </p>
      </section>
    </main>
  );
}

export default RegisterPage;
