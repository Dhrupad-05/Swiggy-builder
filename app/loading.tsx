export default function LoadingPage() {
  return (
    <main aria-busy="true" aria-label="Loading Swiggy Campus">
      <div className="brand">
        <i />
        Swiggy <em>Campus</em>
      </div>
      <div className="loading" role="status" aria-label="Loading">
        <span />
        <span />
        <span />
      </div>
    </main>
  );
}
