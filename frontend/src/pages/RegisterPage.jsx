import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { apiPost } from '../api/client';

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
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await apiPost('/auth/register', form);
      toast.success('Konto zostało utworzone. Możesz się zalogować.');
      navigate('/login');
    } catch (err) {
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
            <label key={field.name}>
              {field.label}
              <input
                name={field.name}
                type={field.type}
                value={form[field.name]}
                onChange={handleChange}
                autoComplete={field.autoComplete}
              />
            </label>
          ))}
          <p className="hint">Hasło: min. 8 znaków, wielka litera, cyfra i znak specjalny.</p>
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
