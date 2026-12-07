import React from "react";

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = "h-4 w-full" }) => (
  <div className={`animate-pulse rounded-[8px] bg-[#CBD5E1]/70 ${className}`} />
);

export const DashboardSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading content" className="space-y-6">
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="p-5 rounded-[14px] bg-white border border-[#CBD5E1] shadow-card space-y-3"
        >
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className="h-8 w-24" />
          <SkeletonBlock className="h-3.5 w-40" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="p-5 rounded-[14px] bg-white border border-[#CBD5E1] shadow-card space-y-4">
        <SkeletonBlock className="h-4 w-48" />
        <SkeletonBlock className="h-56 w-full" />
      </div>
      <div className="p-5 rounded-[14px] bg-white border border-[#CBD5E1] shadow-card space-y-4">
        <SkeletonBlock className="h-4 w-48" />
        <SkeletonBlock className="h-56 w-full" />
      </div>
    </div>
  </div>
);

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || "Unexpected rendering error" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[320px] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[14px] border border-[#FCA5A5] bg-white p-6 text-center shadow-card space-y-3">
            <h2 className="text-lg font-bold text-[#0F172A]">View Rendering Error</h2>
            <p className="text-sm text-[#334155]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-[8px] bg-[#234DE0] text-white text-sm font-semibold hover:bg-[#1A3DB8]"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
