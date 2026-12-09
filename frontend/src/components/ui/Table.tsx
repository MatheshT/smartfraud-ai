import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const DataTableContainer: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = "",
}) => (
  <div
    className={`min-w-0 w-full bg-white border border-[#CBD5E1] rounded-[14px] shadow-card overflow-hidden ${className}`}
  >
    <div className="overflow-x-auto">{children}</div>
  </div>
);

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  itemLabel?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  pageSize,
  total,
  onPageChange,
  itemLabel = "items",
}) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="px-5 py-3.5 border-t border-[#CBD5E1] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3 text-sm text-[#334155]">
      <span>
        Showing <strong className="text-[#0F172A]">{start}–{end}</strong> of{" "}
        <strong className="text-[#0F172A]">{total}</strong> {itemLabel}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#94A3B8] bg-white text-[#0F172A] font-semibold hover:bg-[#F1F5F9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>
        <span className="px-2.5 font-mono text-sm font-bold text-[#1E3A8A]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#94A3B8] bg-white text-[#0F172A] font-semibold hover:bg-[#F1F5F9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
