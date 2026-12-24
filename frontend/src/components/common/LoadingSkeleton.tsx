import React from 'react';

interface LoadingSkeletonProps {
  variant?: 'card' | 'table' | 'stats' | 'line';
  rows?: number;
}

export function LoadingSkeleton({
  variant = 'card',
  rows = 4,
}: LoadingSkeletonProps) {
  if (variant === 'stats') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-28 animate-pulse rounded bg-sky-100" />
              <div className="h-9 w-9 animate-pulse rounded-xl bg-sky-50" />
            </div>
            <div className="mt-4 h-7 w-20 animate-pulse rounded bg-sky-100" />
            <div className="mt-2 h-3 w-36 animate-pulse rounded bg-sky-50" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="border-b border-sky-100/80 px-5 py-4">
          <div className="h-4 w-44 animate-pulse rounded bg-sky-100" />
        </div>
        <div className="divide-y divide-sky-100/60">
          {Array.from({ length: rows }).map((_, index) => (
            <div
              key={index}
              className="grid grid-cols-4 items-center gap-4 px-5 py-4"
            >
              <div className="h-3.5 w-20 animate-pulse rounded bg-sky-100" />
              <div className="h-3.5 w-32 animate-pulse rounded bg-sky-50" />
              <div className="h-3.5 w-24 animate-pulse rounded bg-sky-50" />
              <div className="ml-auto h-6 w-20 animate-pulse rounded-lg bg-sky-50" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'line') {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="h-3.5 w-full animate-pulse rounded bg-sky-100"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="glass-card rounded-2xl p-6">
      <div className="h-5 w-48 animate-pulse rounded bg-sky-100" />
      <div className="mt-2 h-3.5 w-72 animate-pulse rounded bg-sky-50" />
      <div className="mt-6 space-y-3">
        <div className="h-10 w-full animate-pulse rounded-xl bg-sky-50" />
        <div className="h-10 w-full animate-pulse rounded-xl bg-sky-50" />
      </div>
    </div>
  );
}
