import Link from "next/link";
export default function NotFound() {
  return (
    <main className="auth">
      <section className="panel">
        <h1>Page not found</h1>
        <p>Open the Campus home page to see your carts.</p>
        <Link className="primary" href="/">
          Go home
        </Link>
      </section>
    </main>
  );
}
