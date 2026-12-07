import React from "react";

export const RiskLevelBadge: React.FC<{ level: string }> = ({ level }) => {
  const styles: Record<string, string> = {
    low: "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]",
    medium: "bg-[#FEF3C7] text-[#78350F] border-[#FCD34D]",
    high: "bg-[#FFEDD5] text-[#7C2D12] border-[#FDBA74]",
    critical: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border uppercase tracking-wide ${
        styles[level] || "bg-[#E2E8F0] text-[#0F172A] border-[#94A3B8]"
      }`}
    >
      {level}
    </span>
  );
};

export const DecisionBadge: React.FC<{ decision: string }> = ({ decision }) => {
  const styles: Record<string, string> = {
    allow: "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]",
    review: "bg-[#FEF3C7] text-[#78350F] border-[#FCD34D]",
    flag: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border uppercase tracking-wide ${
        styles[decision] || "bg-[#E2E8F0] text-[#0F172A] border-[#94A3B8]"
      }`}
    >
      {decision}
    </span>
  );
};

export const SyntheticBadge: React.FC<{ isSynthetic: boolean }> = ({ isSynthetic }) => {
  if (!isSynthetic) return null;
  return (
    <span
      title="Synthetic demo or sandbox transaction event"
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD]"
    >
      SYNTHETIC
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const clean = status.replace(/_/g, " ");
  const isPositive =
    status === "resolved_false_positive" ||
    status === "active" ||
    status === "stable" ||
    status === "success";
  const isDanger =
    status === "resolved_fraud" ||
    status === "escalated" ||
    status === "suspended" ||
    status === "significant_shift" ||
    status === "denied" ||
    status === "error";
  const isWarn =
    status === "open" ||
    status === "in_review" ||
    status === "monitoring" ||
    status === "moderate_shift" ||
    status === "acknowledged";
  const isInfo = status === "case_created";

  let cls = "bg-[#E2E8F0] text-[#0F172A] border-[#94A3B8]";
  if (isPositive) cls = "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]";
  else if (isDanger) cls = "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]";
  else if (isWarn) cls = "bg-[#FEF3C7] text-[#78350F] border-[#FCD34D]";
  else if (isInfo) cls = "bg-[#E8EFFF] text-[#1E3A8A] border-[#93C5FD]";

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${cls}`}
    >
      {clean}
    </span>
  );
};
