import React from "react";
import { ChevronDown } from "lucide-react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  hint,
  error,
  leftIcon,
  rightSlot,
  id,
  className = "",
  ...rest
}) => {
  const inputId =
    id || (label ? `sf-in-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : undefined);
  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-bold text-[#0F172A]">
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[#334155]">
            {leftIcon}
          </div>
        )}
        <input
          id={inputId}
          className={`w-full min-h-[46px] py-2 ${leftIcon ? "pl-10" : "pl-3.5"} ${
            rightSlot ? "pr-11" : "pr-3.5"
          } text-base text-[#0F172A] placeholder-[#475569] bg-white border ${
            error ? "border-[#B91C1C]" : "border-[#94A3B8]"
          } rounded-[8px] transition-colors duration-150 focus:outline-none focus:border-[#234DE0] focus:ring-2 focus:ring-[#234DE0]/20 disabled:bg-[#F1F5F9] disabled:opacity-80 ${className}`}
          {...rest}
        />
        {rightSlot && (
          <div className="absolute inset-y-0 right-2 flex items-center">{rightSlot}</div>
        )}
      </div>
      {error && <p className="text-sm font-medium text-[#991B1B]">{error}</p>}
      {!error && hint && <p className="text-sm text-[#334155]">{hint}</p>}
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options?: { value: string; label: string }[];
}

export const Select: React.FC<SelectProps> = ({
  label,
  options,
  children,
  id,
  className = "",
  ...rest
}) => {
  const selectId =
    id || (label ? `sf-sel-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : undefined);
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-sm font-bold text-[#0F172A]">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`w-full min-h-[46px] py-2 appearance-none pl-3.5 pr-9 text-sm font-semibold text-[#0F172A] bg-white border border-[#94A3B8] rounded-[8px] cursor-pointer transition-colors duration-150 hover:border-[#234DE0] focus:outline-none focus:border-[#234DE0] focus:ring-2 focus:ring-[#234DE0]/20 disabled:bg-[#F1F5F9] disabled:opacity-80 ${className}`}
          {...rest}
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-white text-[#0F172A]">
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown className="w-4 h-4 text-[#334155] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      </div>
    </div>
  );
};
