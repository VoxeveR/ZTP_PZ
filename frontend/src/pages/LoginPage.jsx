import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { apiPost } from '../api/client';
import FormField from '../components/FormField';
import { validateLoginForm } from '../validation';

function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    const next = { ...form, [event.target.name]: event.target.value };
    setForm(next);
    // After the first submit attempt the messages follow what the user types.
    if (submitted) setFieldErrors(validateLoginForm(next));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitted(true);

    // Invalid data: show the messages and send no request.
    const errors = validateLoginForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setLoading(true);
    try {
      // The backend answers with the user and sets the auth_token cookie.
      const { user } = await apiPost('/auth/login', { email: form.email.trim(), password: form.password });
      toast.success(`Witaj, ${user.firstName}!`);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page auth-page">
      <section className="card">
        <h1>Logowanie</h1>
        <form onSubmit={handleSubmit} noValidate>
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            error={fieldErrors.email}
          />
          <FormField
            label="Hasło"
            name="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={handleChange}
            error={fieldErrors.password}
          />
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? 'Logowanie...' : 'Zaloguj się'}
          </button>
        </form>
        <p className="muted">
          Nie masz konta? <Link to="/register">Zarejestruj się</Link>
        </p>
      </section>
    </main>
  );
}

export default LoginPage;
