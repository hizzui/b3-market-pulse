import React from 'react';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  CalendarRange,
  FileSpreadsheet,
  LayoutDashboard,
  Search,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import { B3_TRANSLATIONS, type B3PageId, type Lang } from '../i18n';
import { ICON } from './PageKit';

interface SidebarProps {
  lang: Lang;
  activePage: B3PageId;
  onSelectPage: (page: B3PageId) => void;
  onOpenCommandPalette: () => void;
  onBackToWelcome: () => void;
  alertsCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  lang,
  activePage,
  onSelectPage,
  onOpenCommandPalette,
  onBackToWelcome,
  alertsCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const t = B3_TRANSLATIONS[lang];

  const sections: {
    label: string;
    items: {
      id: B3PageId;
      label: string;
      icon: React.FC<{ className?: string; strokeWidth?: number; absoluteStrokeWidth?: boolean }>;
      badge?: number;
    }[];
  }[] = [
    {
      label: t.nav.sectionMarket,
      items: [
        { id: 'overview', label: t.nav.overview, icon: LayoutDashboard },
        { id: 'assets', label: t.nav.assets, icon: Briefcase },
      ],
    },
    {
      label: t.nav.sectionAnalysis,
      items: [
        { id: 'returns', label: t.nav.returns, icon: CalendarRange },
        { id: 'risk', label: t.nav.risk, icon: ShieldAlert },
      ],
    },
    {
      label: t.nav.sectionOutput,
      items: [
        { id: 'alerts', label: t.nav.alerts, icon: Bell, badge: alertsCount },
        { id: 'reports', label: t.nav.reports, icon: FileSpreadsheet },
      ],
    },
  ];

  const pinnedViews: { id: B3PageId; label: string }[] = [
    { id: 'overview', label: t.nav.pinnedIbov },
    { id: 'returns', label: t.nav.pinnedHeatmap },
    { id: 'risk', label: t.nav.pinnedFrontier },
  ];

  const handleNav = (id: B3PageId) => {
    onSelectPage(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full w-[236px] flex-col bg-white border-r border-[#e3e8ea]">
      {/* Brand header */}
      <div className="flex items-center justify-between h-14 px-4 border-b border-[#e3e8ea]">
        <button
          type="button"
          onClick={() => handleNav('overview')}
          className="flex items-center gap-2.5 text-left group"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#3161df] text-white font-mono text-[11px] font-semibold tracking-tight">
            {t.brandShort}
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#272c30]">
            {t.brand}
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden rounded-[6px] p-1.5 text-[#60737a] hover:bg-[#f1f5f9] hover:text-[#272c30]"
        >
          <X className="h-4 w-4" {...ICON} />
        </button>
      </div>

      {/* Search Trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenCommandPalette();
          }}
          className="flex w-full items-center justify-between rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] px-2.5 py-1.5 text-[12.5px] text-[#60737a] hover:border-[#cbd5e1] hover:text-[#272c30] transition-colors"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" {...ICON} />
            <span className="truncate">{t.nav.search}</span>
          </span>
          <kbd className="font-mono text-[10px] text-[#60737a] bg-white border border-[#e3e8ea] rounded-[4px] px-1.5 py-0.5 leading-none">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Main navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {sections.map((section) => (
          <div key={section.label}>
            <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#60737a]">
              {section.label}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[13.5px] transition-colors ${
                      active
                        ? 'bg-[#f0f5fe] text-[#3161df] font-medium'
                        : 'text-[#475569] hover:bg-[#f8fafc] hover:text-[#272c30]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#3161df]' : 'text-[#60737a]'
                        }`}
                        {...ICON}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`num text-[11px] font-medium px-1.5 py-0.5 rounded-[5px] ${
                          active
                            ? 'bg-[#3161df] text-white'
                            : 'bg-[#f1f5f9] text-[#475569]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Quick Views */}
        <div className="pt-3 border-t border-[#e3e8ea]">
          <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#60737a]">
            {t.nav.pinned}
          </div>
          <div className="space-y-0.5">
            {pinnedViews.map((pv) => (
              <button
                key={pv.label}
                type="button"
                onClick={() => handleNav(pv.id)}
                className="flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[#60737a] hover:bg-[#f8fafc] hover:text-[#272c30] transition-colors"
              >
                <TrendingUp className="h-3.5 w-3.5 shrink-0" {...ICON} />
                <span className="truncate">{pv.label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Quiet Footer */}
      <div className="border-t border-[#e3e8ea] px-3 py-3 space-y-1.5">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onBackToWelcome();
          }}
          className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[#475569] hover:bg-[#f8fafc] hover:text-[#272c30] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#60737a] shrink-0" {...ICON} />
          <span className="truncate">{t.nav.backWelcome}</span>
        </button>
        <div className="px-2.5 text-[11px] text-[#60737a] num">{t.nav.footerSource}</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#272c30]/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
