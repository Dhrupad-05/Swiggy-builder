"use client";
import { useEffect } from "react";
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(
      JSON.stringify({
        event: "client_error",
        digest: error.digest,
        name: error.name,
      }),
    );
  }, [error]);
  return (
    <main className="auth">
      <section className="panel" role="alert">
        <h1>Something went wrong</h1>
        <p>
          This page could not finish loading. Your saved carts are still on the
          server.
        </p>
        <button className="primary" onClick={reset}>
          Try again
        </button>
      </section>
    </main>
  );
}
