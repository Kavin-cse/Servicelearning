import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="setup-page">
      <p className="eyebrow">NOT FOUND</p>
      <h1>This record isn’t available.</h1>
      <p className="muted">Check the link or return to your workspace.</p>
      <Link href="/desk" className="button primary">
        Go to overview
      </Link>
    </main>
  );
}
