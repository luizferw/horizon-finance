import { Skeleton } from "@/components/ui/skeleton";

/** Today's shape while the forecast runs: the hero card and the next 14 days. */
export default function OverviewLoading() {
  return (
    <div className="flex flex-col gap-3 px-4 pt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-4 lg:px-0 lg:pt-[92px]" aria-busy aria-label="Loading">
      <Skeleton className="h-[420px] rounded-[24px] lg:h-[476px]" />
      <Skeleton className="h-56 rounded-[24px]" />
    </div>
  );
}
