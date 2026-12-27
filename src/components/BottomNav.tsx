import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  Users,
  Wallet,
  KeyRound,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { NavTab } from './Header';
import { UserRole } from '../types/football';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenLogin: () => void;
  onOpenFreigaben?: () => void;
  userRole: UserRole;
  currentUsername: string;
  pendingAccountsCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenLogin,
  onOpenFreigaben,
  userRole,
  currentUsername,
  pendingAccountsCount = 0,
}) => {
  const isGuestOnly = userRole === 'guest';
  const isMember = userRole === 'mitglied';
  const isAdmin = userRole === 'admin' || userRole === 'admin2';

  // Mobile bottom navigation starting from the left: Übersicht, Kader, Kalender, (Kasse only when logged in), (Freigaben for Admin), Login
  const primaryTabs = [
    { id: 'uebersicht' as NavTab, label: 'Übersicht', icon: LayoutDashboard },
    { id: 'kader' as NavTab, label: 'Kader', icon: Users },
    { id: 'kalender' as NavTab, label: 'Kalender', icon: Calendar },
    ...(!isGuestOnly ? [{ id: 'kasse' as NavTab, label: 'Kasse', icon: Wallet }] : []),
  ];

  const gridColsClass = isGuestOnly
    ? 'grid-cols-4'
    : isAdmin && onOpenFreigaben
    ? 'grid-cols-6'
    : 'grid-cols-5';

  return (
    <nav
      aria-label="Mobile Navigation"
      data-design-allow-nav="true"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200/90 shadow-[0_-4px_25px_rgba(0,0,0,0.10)] px-1.5 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
    >
      <div className={`w-full max-w-lg mx-auto grid ${gridColsClass} items-center gap-0.5`}>
        {primaryTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            tab.id === 'kader'
              ? activeTab === 'kader' || activeTab === 'nominierung'
              : activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-[50px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors relative min-w-0 ${
                isActive
                  ? tab.id === 'kasse'
                    ? 'text-emerald-700 font-black'
                    : 'text-red-700 font-black'
                  : 'text-slate-600 hover:text-slate-900 active:scale-95'
              }`}
            >
              {/* Active top line indicator */}
              {isActive && (
                <span
                  className={`absolute -top-1.5 left-1/2 -translate-x-1/2 w-6 h-1 rounded-full shadow-xs ${
                    tab.id === 'kasse' ? 'bg-emerald-600' : 'bg-red-600'
                  }`}
                />
              )}

              {/* Icon Container */}
              <div
                className={`p-1 rounded-xl transition-colors ${
                  isActive
                    ? tab.id === 'kasse'
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/80 shadow-2xs scale-105'
                      : 'bg-red-50 text-red-600 border border-red-200/80 shadow-2xs scale-105'
                    : 'text-slate-600'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
              </div>

              {/* Visible, compact label */}
              <span
                className={`text-[10px] tracking-tight leading-tight mt-0.5 truncate max-w-full ${
                  isActive
                    ? tab.id === 'kasse'
                      ? 'text-emerald-700 font-extrabold'
                      : 'text-red-700 font-extrabold'
                    : 'text-slate-600 font-bold'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}

        {/* Dedicated Freigaben Button on Mobile for Admin */}
        {isAdmin && onOpenFreigaben && (
          <button
            type="button"
            onClick={onOpenFreigaben}
            className={`min-h-[50px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors active:scale-95 relative min-w-0 ${
              pendingAccountsCount > 0
                ? 'text-amber-800 font-black'
                : 'text-emerald-700 hover:text-emerald-900'
            }`}
            title="Login-Anfragen (Login anfordern) prüfen und freigeben"
          >
            <div
              className={`p-1 rounded-xl transition-colors flex items-center justify-center relative ${
                pendingAccountsCount > 0
                  ? 'bg-amber-100 text-amber-800 border border-amber-400 shadow-xs'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs'
              }`}
            >
              <UserCheck className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
              {pendingAccountsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center shadow-xs animate-bounce">
                  {pendingAccountsCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-extrabold tracking-tight leading-tight mt-0.5 truncate max-w-full">
              Freigaben
            </span>
          </button>
        )}

        {/* Login / Role Button */}
        <button
          type="button"
          onClick={onOpenLogin}
          className={`min-h-[50px] flex flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors active:scale-95 relative min-w-0 ${
            isGuestOnly
              ? 'text-amber-700 hover:text-amber-900'
              : isMember
              ? 'text-sky-700 hover:text-sky-900'
              : userRole === 'admin'
              ? 'text-red-700 hover:text-red-900'
              : userRole === 'kasse' || userRole === 'kassenwart'
              ? 'text-emerald-700 hover:text-emerald-900'
              : 'text-amber-700 hover:text-amber-900'
          }`}
          title={
            isGuestOnly
              ? 'Login öffnen (Spieler, Eltern, Trainer, Kasse, Admin)'
              : `Angemeldet als ${currentUsername} (${userRole})`
          }
        >
          {!isGuestOnly && (
            <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2 h-2 bg-emerald-500 rounded-full shadow-xs animate-pulse" />
          )}

          <div
            className={`p-1 rounded-xl transition-colors flex items-center justify-center relative ${
              isGuestOnly
                ? 'bg-amber-50 text-amber-700 border border-amber-300 shadow-2xs'
                : isMember
                ? 'bg-sky-50 text-sky-600 border border-sky-200 shadow-2xs'
                : userRole === 'admin'
                ? 'bg-red-50 text-red-600 border border-red-200 shadow-2xs'
                : userRole === 'kasse' || userRole === 'kassenwart'
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200 shadow-2xs'
                : 'bg-amber-50 text-amber-600 border border-amber-200 shadow-2xs'
            }`}
          >
            {isGuestOnly ? (
              <KeyRound className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
            ) : (
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
            )}
          </div>

          <span className="text-[10px] font-extrabold tracking-tight leading-tight mt-0.5 truncate max-w-full">
            {isGuestOnly
              ? 'Login'
              : isMember
              ? 'Mitglied'
              : userRole === 'admin'
              ? 'Admin'
              : userRole === 'kasse' || userRole === 'kassenwart'
              ? 'Kasse'
              : 'Trainer'}
          </span>
        </button>
      </div>
    </nav>
  );
};
