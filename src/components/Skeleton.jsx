import { Skeleton } from '@/components/ui/skeleton';

export function SkeletonCard() {
  return (
    <div className="surface-card rounded-[20px] p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-[13px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-2/3 rounded-full" />
          <Skeleton className="h-2.5 w-1/3 rounded-full" />
        </div>
        <Skeleton className="h-3 w-14 rounded-full" />
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 4 }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

export function SkeletonPage() {
  return (
    <div role="status" aria-label="Loading page" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-3 w-20 rounded-full" />
        <Skeleton className="h-7 w-44 rounded-full" />
        <Skeleton className="h-3 w-56 rounded-full" />
      </div>
      <div className="surface-hero h-[168px] rounded-[22px]" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-[68px] rounded-[18px]" />
        <Skeleton className="h-[68px] rounded-[18px]" />
      </div>
      <SkeletonGrid count={3} />
    </div>
  );
}