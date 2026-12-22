import { lazy, Suspense } from "react";

const Library = lazy(() => import("../library/main"));

export function Dashboard({ baseUrl }: { baseUrl: string }) {
  return (
    <Suspense fallback={<div aria-busy="true" className="skeleton h-96" />}>
      <Library baseUrl={baseUrl} />
    </Suspense>
  );
}
