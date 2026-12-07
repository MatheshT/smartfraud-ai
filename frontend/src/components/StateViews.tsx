import React from "react";
import { AlertCircle, CheckCircle2, Inbox, Loader2 } from "lucide-react";

export const LoadingState: React.FC<{ label?: string }> = ({ label = "Loading data..." }) => (
  <div
    role="status"
    aria-live="polite"
    className="flex flex-col items-center justify-center py-14 text-[#1E293B]"
  >
    <Loader2 className="w-8 h-8 animate-spin text-[#234DE0] mb-3" />
    <p className="text-base font-semibold text-[#0F172A]">{label}</p>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-14 px-6 text-center rounded-[14px] border border-dashed border-[#94A3B8] bg-white shadow-card">
    <div className="w-12 h-12 rounded-full bg-[#E8EFFF] border border-[#93C5FD] flex items-center justify-center mb-3">
      <Inbox className="w-6 h-6 text-[#234DE0]" />
    </div>
    <h3 className="text-lg font-bold text-[#0F172A]">{title}</h3>
    <p className="text-sm text-[#334155] mt-1.5 max-w-md leading-relaxed">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div
    role="alert"
    className="flex items-center justify-between gap-3 p-4 rounded-[10px] border border-[#FCA5A5] bg-[#FEE2E2] text-[#7F1D1D] text-sm"
  >
    <div className="flex items-center gap-2.5">
      <AlertCircle className="w-4 h-4 shrink-0 text-[#991B1B]" />
      <span className="font-semibold text-[#7F1D1D]">{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="px-3.5 py-1.5 rounded-[8px] text-xs font-semibold bg-[#991B1B] text-white hover:bg-[#7F1D1D] transition-colors"
      >
        Retry
      </button>
    )}
  </div>
);

export const SuccessBanner: React.FC<{ message: string; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => (
  <div
    role="status"
    className="flex items-center justify-between gap-3 p-4 rounded-[10px] border border-[#86EFAC] bg-[#DCFCE7] text-[#14532D] text-sm"
  >
    <div className="flex items-center gap-2.5">
      <CheckCircle2 className="w-4 h-4 shrink-0 text-[#14532D]" />
      <span className="font-semibold text-[#14532D]">{message}</span>
    </div>
    {onDismiss && (
      <button
        type="button"
        onClick={onDismiss}
        className="text-xs font-bold text-[#14532D] hover:underline"
      >
        Dismiss
      </button>
    )}
  </div>
);
