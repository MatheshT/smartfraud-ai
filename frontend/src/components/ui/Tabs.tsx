import React from "react";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onChange, className = "" }) => (
  <div
    role="tablist"
    className={`inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-[10px] bg-[#E2E8F0]/70 border border-[#CBD5E1] ${className}`}
  >
    {tabs.map((tab) => {
      const active = tab.id === activeTab;
      return (
        <button
          key={tab.id}
          role="tab"
          aria-selected={active}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`px-4 py-2 rounded-[8px] text-sm font-semibold transition-all duration-150 flex items-center gap-2 ${
            active
              ? "bg-white text-[#1E3A8A] shadow-sm border border-[#CBD5E1]"
              : "text-[#334155] hover:text-[#0F172A]"
          }`}
        >
          <span>{tab.label}</span>
          {tab.count !== undefined && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold ${
                active ? "bg-[#E8EFFF] text-[#1E3A8A]" : "bg-[#CBD5E1] text-[#0F172A]"
              }`}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);
