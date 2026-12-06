function EmptyState({ title, description, children }) {
  return (
    <div className="empty-state">
      <p>
        <strong>{title}</strong>
      </p>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}

export default EmptyState;
