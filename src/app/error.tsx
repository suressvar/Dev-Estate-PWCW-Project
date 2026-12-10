"use client";

export default function RouteError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <h2 className="font-semibold">This page could not load.</h2>
      <p className="mt-1">Try again or select another menu.</p>
      <button type="button" onClick={retry} className="mt-3 rounded-md border border-amber-300 px-3 py-1.5 font-medium">
        Retry
      </button>
    </div>
  );
}
