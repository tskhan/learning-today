"use client";
import ErrorPage from "./error";
import "./globals.css";

interface GlobalErrorProps {
  error: unknown;
  retry: () => void;
}

/** The same page for when the root layout itself fails; it replaces the layout, so it brings its own <html>. */
export default function GlobalError(props: GlobalErrorProps) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · Batch 91 Portal</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
