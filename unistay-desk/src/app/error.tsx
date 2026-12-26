"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main" className="setup-page">
      <p className="eyebrow">SOMETHING NEEDS ATTENTION</p>
      <h1>We couldn’t load this page.</h1>
      <p className="muted">
        Check the Supabase connection and migrations, then try again. No error
        details or resident data are shown here.
      </p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
