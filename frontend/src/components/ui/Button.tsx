import React from "react";
import { Loader2 } from "lucide-react";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-[#234DE0] bg-gradient-to-b from-[#2E5BFF] to-[#234DE0] text-white hover:bg-[#1A3DB8] hover:from-[#234DE0] hover:to-[#1A3DB8] border border-[#1E40AF] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_3px_10px_-2px_rgba(35,77,224,0.38)] active:scale-[0.985] disabled:opacity-50",
  secondary:
    "bg-[#E8EFFF] text-[#1E3A8A] hover:bg-[#D7E3FF] border border-[#234DE0]/35 shadow-sm active:scale-[0.985] disabled:opacity-50",
  outline:
    "bg-white text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#234DE0]/60 border border-[#94A3B8] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(15,23,42,0.05)] active:scale-[0.985] disabled:opacity-50",
  ghost:
    "bg-transparent text-[#1E293B] hover:text-[#0F172A] hover:bg-[#E8EFFF]/70 border border-transparent active:scale-[0.985] disabled:opacity-50",
  danger:
    "bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FECACA] border border-[#F87171] shadow-sm active:scale-[0.985] disabled:opacity-50",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "min-h-[40px] py-1.5 px-3.5 text-xs rounded-[8px] gap-1.5 whitespace-nowrap",
  md: "min-h-[46px] py-2 px-4 text-sm rounded-[8px] gap-2 whitespace-nowrap",
  lg: "min-h-[52px] py-2.5 px-6 text-base rounded-[8px] gap-2 whitespace-nowrap",
};

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  children,
  className = "",
  disabled,
  type = "button",
  ...rest
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={`inline-flex items-center justify-center font-semibold transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#234DE0] focus-visible:ring-offset-1 focus-visible:ring-offset-white cursor-pointer disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    {...rest}
  >
    {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
    <span>{children}</span>
    {!loading && rightIcon}
  </button>
);
