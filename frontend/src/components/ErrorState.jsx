function ErrorState({ message = 'Wystąpił błąd.', onRetry }) {
  return (
    <div className="state-box error-box" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="secondary" onClick={onRetry}>
          Spróbuj ponownie
        </button>
      )}
    </div>
  );
}

export default ErrorState;
