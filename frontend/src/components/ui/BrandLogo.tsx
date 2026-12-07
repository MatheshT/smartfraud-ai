import React from "react";

interface BrandLogoProps {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = "dark",
  size = "md",
  subtitle,
}) => {
  const iconDim = size === "sm" ? "w-8 h-8" : size === "lg" ? "w-11 h-11" : "w-9 h-9";
  const textSize = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";
  const primaryText = variant === "light" ? "text-white" : "text-[#0F172A]";
  const subText = variant === "light" ? "text-white/90" : "text-[#334155]";

  const accentText = variant === "light" ? "text-[#93C5FD]" : "text-[#234DE0]";
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0 drop-shadow-[0_2px_6px_rgba(35,77,224,0.28)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sfLogoGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B6BFF" />
            <stop offset="100%" stopColor="#1D40AF" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="32" height="32" rx="10" fill="url(#sfLogoGrad)" />
        <rect x="2.75" y="2.75" width="30.5" height="30.5" rx="9.25" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        <path
          d="M18 8.2L26.2 11.9V17.9C26.2 22.8 22.7 26.9 18 28.2C13.3 26.9 9.8 22.8 9.8 17.9V11.9L18 8.2Z"
          fill="rgba(255, 255, 255, 0.16)"
          stroke="#FFFFFF"
          strokeWidth="1.65"
          strokeLinejoin="round"
        />
        <path
          d="M12.8 18.2H15.5L17.1 14.3L19.1 21.4L20.8 17.1H23.2"
          stroke="#FFFFFF"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="leading-tight">
        <div className={`font-heading font-extrabold tracking-tight whitespace-nowrap ${primaryText} ${textSize}`}>
          SmartFraud<span className={accentText}> AI</span>
        </div>
        {subtitle && (
          <div className={`text-xs font-mono font-semibold uppercase tracking-wider ${subText}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
