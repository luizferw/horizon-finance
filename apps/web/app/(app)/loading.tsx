import { Skeleton } from "@/components/ui/skeleton";

/** A quiet placeholder in the shape of a screen: title, then two cards. */
export default function AppLoading() {
  return (
    <div className="flex flex-col gap-3 px-4 pt-3 lg:gap-4 lg:px-0 lg:pt-0" aria-busy aria-label="Loading">
      <Skeleton className="mx-1 mb-2 h-10 w-44 bg-transparent" />
      <Skeleton className="h-64 rounded-[24px]" />
      <Skeleton className="h-40 rounded-[24px]" />
    </div>
  );
}
