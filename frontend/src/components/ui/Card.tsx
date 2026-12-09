import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: "none" | "md" | "lg";
  hoverable?: boolean;
  accent?: "default" | "brand" | "danger" | "warning" | "success";
}

const ACCENT_CLASSES: Record<NonNullable<CardProps["accent"]>, string> = {
  default: "",
  brand: "border-t-[3px] border-t-[#234DE0]",
  danger: "border-t-[3px] border-t-[#DC2626]",
  warning: "border-t-[3px] border-t-[#D97706]",
  success: "border-t-[3px] border-t-[#16A34A]",
};

export const Card: React.FC<CardProps> = ({
  children,
  className = "",
  padding = "md",
  hoverable = false,
  accent = "default",
}) => {
  const padCls = padding === "none" ? "" : padding === "lg" ? "p-6 sm:p-7" : "p-5 sm:p-6";
  const hoverCls = hoverable
    ? "transition-all duration-200 hover:-translate-y-[1px] hover:border-[#234DE0]/55 hover:shadow-card-hover"
    : "";
  return (
    <div
      className={`min-w-0 bg-white border border-[#CBD5E1] rounded-[16px] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_6px_rgba(15,23,42,0.04)] ${ACCENT_CLASSES[accent]} ${padCls} ${hoverCls} ${className}`}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className = "" }) => (
  <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
    <div>
      <h2 className="sf-card-title text-[#0F172A]">{title}</h2>
      {subtitle && <p className="text-sm text-[#334155] mt-0.5">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
