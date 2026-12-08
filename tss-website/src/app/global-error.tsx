"use client";

// The root layout itself failed, so there are no providers, styles or
// language here: plain HTML in both languages.
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="pl">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f4ee", color: "#1d1d1b", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: 16, textAlign: "center" }}>
        <main>
          <title>Two Steps Studio</title>
          <h1 style={{ fontSize: 28, marginBottom: 8 }}>Coś się zepsuło / Something broke</h1>
          <p style={{ marginBottom: 24 }}>Spróbuj ponownie za chwilę. / Try again in a moment.</p>
          <button onClick={() => retry()} style={{ padding: "10px 20px", borderRadius: 12, border: "2px solid #1d1d1b", background: "#1bbdbd", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
            Spróbuj ponownie / Try again
          </button>
        </main>
      </body>
    </html>
  );
}
