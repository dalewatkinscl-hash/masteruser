import { Link, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { usePortalShell } from '../context/PortalShellContext';
import {
  ChatBubblesIcon,
  FolderCheckIcon,
  GamepadIcon,
  HomeIcon,
  MenuIcon,
} from './PortalIcons';

export default function MobileBottomNav({ onOpenMenu }) {
  const { pathname } = useLocation();
  const { t } = useLanguage();
  const {
    caseActions,
    canSeeSuggestionBadge,
    newSuggestionCount,
    openMultiplayerLobbies,
    unansweredRollCallCount,
  } = usePortalShell();

  const items = [
    {
      id: 'home',
      label: t('nav.home') || 'Home',
      to: '/dashboard/home',
      active: pathname.startsWith('/dashboard/home'),
      icon: HomeIcon,
      dot: unansweredRollCallCount > 0 ? 'bg-indigo-400' : '',
    },
    {
      id: 'cases',
      label: t('nav.myCasesShort') || 'Cases',
      to: '/dashboard/my-cases',
      active: pathname.startsWith('/dashboard/my-cases') || pathname.startsWith('/dashboard/bump-card'),
      icon: FolderCheckIcon,
      dot: (caseActions?.badgeCount || 0) > 0 ? 'bg-rose-500' : '',
    },
    {
      id: 'hub',
      label: t('nav.companyHubShort') || 'Hub',
      to: '/dashboard/hub/polls',
      active: pathname.startsWith('/dashboard/hub'),
      icon: ChatBubblesIcon,
      dot: canSeeSuggestionBadge && newSuggestionCount > 0 ? 'bg-rose-500' : '',
    },
    {
      id: 'fun',
      label: t('tabs.fun') || 'Fun',
      to: '/dashboard/fun/daily',
      active: pathname.startsWith('/dashboard/fun'),
      icon: GamepadIcon,
      dot: openMultiplayerLobbies > 0 ? 'bg-amber-400' : '',
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-cl-border bg-cl-elevated/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              to={item.to}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                item.active ? 'text-cl-accent' : 'text-cl-muted hover:text-cl-fg'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" />
                {item.dot ? (
                  <span className={`absolute -top-0.5 -right-1 h-2 w-2 rounded-full ${item.dot}`} />
                ) : null}
              </span>
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-cl-muted hover:text-cl-fg transition-colors"
          aria-label={t('nav.openMenu')}
        >
          <MenuIcon className="w-5 h-5" />
          <span>{t('nav.menu') || 'Menu'}</span>
        </button>
      </div>
    </nav>
  );
}
