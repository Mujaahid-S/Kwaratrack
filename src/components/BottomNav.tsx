import { Award, FileText, Mic } from 'lucide-react';

export type CitizenTab = 'speak' | 'projects' | 'my-reports';

interface BottomNavProps {
  activeTab: CitizenTab;
  myReportCount: number;
  onChangeTab: (tab: CitizenTab) => void;
}

export function BottomNav({
  activeTab,
  myReportCount,
  onChangeTab,
}: BottomNavProps) {
  const tabs: Array<{
    id: CitizenTab;
    label: string;
    Icon: typeof Mic;
    badge?: number;
  }> = [
    { id: 'speak', label: 'Speak', Icon: Mic },
    { id: 'projects', label: 'Impact', Icon: Award },
    {
      id: 'my-reports',
      label: 'My Reports',
      Icon: FileText,
      badge: myReportCount > 0 ? myReportCount : undefined,
    },
  ];

  return (
    <nav
      aria-label="Citizen navigation"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 min-h-[64px] pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] px-4 grid grid-cols-3 items-center"
    >
      {tabs.map(({ id, label, Icon, badge }) => {
        const isActive = activeTab === id;
        const badgeLabel =
          badge !== undefined ? (badge > 99 ? '99+' : String(badge)) : null;
        return (
          <button
            key={id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onChangeTab(id)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-[transform,color] duration-150 ease-out active:scale-[0.97] cursor-pointer relative ${
              isActive
                ? 'text-[#047857]'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <div className="relative">
              <Icon
                className="w-5 h-5"
                strokeWidth={isActive ? 2.2 : 1.75}
                aria-hidden="true"
              />
              {badgeLabel !== null && (
                <span className="absolute -top-1.5 -right-3.5 min-w-[16px] h-4 px-1 rounded-full bg-[#047857] text-white text-[10px] font-semibold tabular-nums flex items-center justify-center">
                  {badgeLabel}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] leading-tight whitespace-nowrap ${
                isActive ? 'font-semibold' : 'font-medium'
              }`}
            >
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
