export function AccessDenied({ message }) {
  return (
    <div
      className="rounded-xl border border-base-300 bg-base-200/60 px-6 py-10 max-w-xl"
      data-testid="reports-access-denied"
    >
      <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-base-content">
        Country Lion Reports
      </p>
      <h1 className="mt-3 text-lg font-medium text-error">Access denied</h1>
      <p className="mt-2 text-sm text-base-content/65 leading-relaxed">
        {message
          || 'You do not have permission to open finance reports. Ask a portal admin to turn on Finance reports for your account (Portal access → Feature access).'}
      </p>
    </div>
  );
}

export default AccessDenied;
