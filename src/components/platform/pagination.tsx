import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function buildPageHref(
  basePath: string,
  params: Record<string, string | number | undefined | null>,
  page: number,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      search.set(key, String(value));
    }
  }
  search.set("page", String(page));
  return `${basePath}?${search.toString()}`;
}

export function Pagination({
  basePath,
  params,
  page,
  pages,
  total,
  pageSize,
}: {
  basePath: string;
  params: Record<string, string | number | undefined | null>;
  page: number;
  pages: number;
  total: number;
  pageSize: number;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const linkClass =
    "inline-flex size-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-muted transition hover:border-white/25 hover:text-foreground";
  const disabledClass = "pointer-events-none opacity-40";

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-subtle" aria-live="polite">
        Showing {from}–{to} of {total} · page {page} of {pages}
      </p>
      <div className="flex items-center gap-1.5">
        <Link
          href={buildPageHref(basePath, params, Math.max(1, page - 1))}
          aria-label="Previous page"
          aria-disabled={page <= 1}
          className={cn(linkClass, page <= 1 && disabledClass)}
        >
          <ChevronLeft className="size-4" />
        </Link>
        {Array.from({ length: pages }, (_, i) => i + 1)
          .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 2)
          .reduce<Array<number | "…">>((acc, p, idx, arr) => {
            if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
            acc.push(p);
            return acc;
          }, [])
          .map((item, idx) =>
            item === "…" ? (
              <span key={`gap-${idx}`} className="px-1 text-xs text-subtle">…</span>
            ) : (
              <Link
                key={item}
                href={buildPageHref(basePath, params, item)}
                aria-current={item === page ? "page" : undefined}
                className={cn(
                  linkClass,
                  "min-w-8 px-2 text-xs font-semibold tabular-nums",
                  item === page && "border-violet-400/40 bg-violet-500/15 text-violet-100 hover:text-violet-100",
                )}
              >
                {item}
              </Link>
            ),
          )}
        <Link
          href={buildPageHref(basePath, params, Math.min(pages, page + 1))}
          aria-label="Next page"
          aria-disabled={page >= pages}
          className={cn(linkClass, page >= pages && disabledClass)}
        >
          <ChevronRight className="size-4" />
        </Link>
      </div>
    </nav>
  );
}
