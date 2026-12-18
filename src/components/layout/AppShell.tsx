import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Download,
  Music2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { AppView } from '../../shared/types.ts';
import { UPLOAD_UI_ENABLED } from '../../lib/features.ts';
import { buildViewHref, type UrlState } from '../../hooks/useUrlState.ts';
import { usePlayerStore } from '../../stores/playerStore.ts';
import { useSyncStore } from '../../stores/syncStore.ts';
import { AuthDialog } from '../auth/AuthDialog.tsx';
import { PlayerBar } from '../player/PlayerBar.tsx';
import { SyncButton } from '../sync/SyncButton.tsx';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppShellProps {
  urlState: UrlState;
  onNavigate: (patch: Partial<UrlState>) => void;
  headingTitle: string;
  children: ReactNode;
}

const ALL_NAV_ITEMS: Array<{ view: AppView; label: string; icon: typeof Music2 }> = [
  { view: 'library', label: 'Songs', icon: Music2 },
  { view: 'offline', label: 'Offline', icon: CloudDownload },
  { view: 'upload', label: 'Upload', icon: Upload },
];

const NAV_ITEMS = UPLOAD_UI_ENABLED
  ? ALL_NAV_ITEMS
  : ALL_NAV_ITEMS.filter((item) => item.view !== 'upload');

const MOBILE_NAV_VIEWS = new Set<AppView>(
  UPLOAD_UI_ENABLED ? ['library', 'offline', 'upload'] : ['library', 'offline'],
);

export function AppShell({ urlState, onNavigate, headingTitle, children }: AppShellProps) {
  const mainHeadingRef = useRef<HTMLHeadingElement>(null);
  const [searchText, setSearchText] = useState(urlState.q);
  const [, startTransition] = useTransition();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const statusAnnouncement = useSyncStore((s) => s.statusAnnouncement);
  const toasts = useSyncStore((s) => s.toasts);
  const dismissToast = useSyncStore((s) => s.dismissToast);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    setSearchText(urlState.q);
  }, [urlState.q]);

  // Capture PWA install prompt when available
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', installedHandler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  // Desktop playback keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const player = usePlayerStore.getState();
      if (e.code === 'Space') {
        if (target?.tagName === 'BUTTON' || target?.tagName === 'A') return;
        e.preventDefault();
        player.togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        player.seek(player.currentTime + 10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        player.seek(player.currentTime - 10);
      } else if (e.key === 'n' || e.key === 'N') {
        player.next(false);
      } else if (e.key === 'p' || e.key === 'P') {
        player.previous();
      } else if (e.key === 'm' || e.key === 'M') {
        player.toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleNavClick(e: MouseEvent<HTMLAnchorElement>, view: AppView) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate({ view });
    requestAnimationFrame(() => {
      mainHeadingRef.current?.focus();
    });
  }

  async function handleInstallClick() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  const showSearchAndFilter = urlState.view === 'library';

  return (
    <div className="min-h-dvh overflow-x-clip bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[3px] focus:border focus:border-secondary focus:bg-primary focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:uppercase focus:tracking-[0.08em] focus:text-on-primary"
      >
        Skip to main content
      </a>

      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[240px] flex-col border-r border-border bg-card p-4 md:flex">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <img src="/favicon.svg" alt="" width={32} height={32} className="h-8 w-8 rounded-[3px]" />
          <span
            translate="no"
            className="font-display text-lg font-normal tracking-[0.04em] text-foreground"
          >
            CloudPulse
          </span>
        </div>

        <nav aria-label="Primary navigation" className="mt-6 flex-1 space-y-1">
          {NAV_ITEMS.map(({ view, label, icon: Icon }) => {
            const active = urlState.view === view;
            return (
              <a
                key={view}
                href={buildViewHref({ view })}
                onClick={(e) => handleNavClick(e, view)}
                aria-current={active ? 'page' : undefined}
                className={`cp-transition flex min-h-[44px] items-center gap-3 rounded-none border-l-2 px-3.5 py-2.5 text-xs uppercase tracking-[0.16em] ${
                  active
                    ? 'border-l-foreground bg-background font-semibold text-foreground'
                    : 'border-l-transparent font-normal text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                <Icon
                  size={18}
                  strokeWidth={1.75}
                  className={active ? 'text-accent' : undefined}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>

        {installPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="cp-transition mt-4 flex h-12 items-center justify-center gap-2 rounded-[3px] border border-secondary bg-background px-4 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft"
          >
            <Download size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Install App</span>
          </button>
        )}
      </aside>

      {/* Main Column */}
      <div className="md:pl-[240px]">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 border-b border-border bg-background px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:px-8">
          <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 md:hidden">
              <img src="/favicon.svg" alt="" width={28} height={28} className="h-7 w-7 rounded-[3px]" />
              <span
                translate="no"
                className="font-display text-lg font-normal tracking-[0.04em] text-foreground"
              >
                CloudPulse
              </span>
            </div>

            {showSearchAndFilter ? (
              <div className="order-3 flex w-full items-center gap-2 md:order-1 md:w-auto md:flex-1 md:max-w-lg">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <label htmlFor="library-search" className="sr-only">
                    Search songs, artists, or albums
                  </label>
                  <input
                    id="library-search"
                    type="search"
                    autoComplete="off"
                    value={searchText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchText(val);
                      startTransition(() => {
                        onNavigate({ q: val });
                      });
                    }}
                    placeholder="Search tracks, artists, albums…"
                    className="h-12 w-full rounded-[2px] border border-border-strong bg-surface-snow pl-10 pr-3.5 text-base text-foreground placeholder:text-muted-foreground"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate({ offlineOnly: !urlState.offlineOnly })}
                  aria-pressed={urlState.offlineOnly}
                  className={`cp-transition inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium tracking-[0.04em] ${
                    urlState.offlineOnly
                      ? 'border-secondary bg-primary-soft text-on-primary'
                      : 'border-champagne-border bg-oat text-foreground hover:border-secondary'
                  }`}
                >
                  <CheckCircle2
                    size={15}
                    strokeWidth={1.75}
                    className={urlState.offlineOnly ? 'text-accent' : undefined}
                    aria-hidden="true"
                  />
                  <span>Offline Only</span>
                </button>
              </div>
            ) : (
              <div className="hidden md:block md:flex-1" />
            )}

            <div className="order-2 flex items-center gap-2">
              {installPrompt && (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  aria-label="Install CloudPulse Music app"
                  className="cp-transition inline-flex h-12 items-center gap-1.5 rounded-[3px] border border-secondary bg-background px-3 text-xs font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary-soft md:hidden"
                >
                  <Download size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Install</span>
                </button>
              )}
              <SyncButton onOpenOfflineView={() => onNavigate({ view: 'offline' })} />
            </div>
          </div>
        </header>

        {/* SW Update Prompt Banner */}
        {needRefresh && (
          <div className="mx-auto mt-3 max-w-[1180px] px-4 md:px-8">
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[3px] border border-border bg-primary-soft px-4 py-3 text-xs tracking-[0.04em] text-foreground"
            >
              <span>A new version of CloudPulse Music is ready.</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setNeedRefresh(false)}
                  className="cp-transition min-h-[36px] px-2 text-xs font-medium text-secondary hover:underline"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={() => void updateServiceWorker(true)}
                  className="cp-transition inline-flex min-h-[36px] items-center gap-1.5 rounded-[3px] border border-secondary bg-background px-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-secondary hover:bg-primary"
                >
                  <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
                  <span>Reload Now</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main
          id="main-content"
          className="mx-auto max-w-[1180px] px-4 pt-6 pb-[calc(176px+env(safe-area-inset-bottom))] md:px-8 md:pb-[124px]"
        >
          <h1
            ref={mainHeadingRef}
            tabIndex={-1}
            className="mb-6 text-[1.52rem] leading-[1.48] font-semibold tracking-[0.04em] text-foreground text-balance"
          >
            {headingTitle}
          </h1>
          {children}
        </main>
      </div>

      {/* Persistent Bottom Player */}
      <PlayerBar />

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface-mist pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul
          className={`grid h-[var(--mobile-nav-height)] items-center px-1 ${
            UPLOAD_UI_ENABLED ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {NAV_ITEMS.filter((i) => MOBILE_NAV_VIEWS.has(i.view)).map(({ view, label, icon: Icon }) => {
            const active = urlState.view === view;
            return (
              <li key={view} className="flex h-full justify-center">
                <a
                  href={buildViewHref({ view })}
                  onClick={(e) => handleNavClick(e, view)}
                  aria-current={active ? 'page' : undefined}
                  className={`cp-transition flex h-full min-w-[52px] flex-col items-center justify-center gap-0.5 border-t-2 px-2 py-1 text-[10px] uppercase tracking-[0.12em] ${
                    active
                      ? 'border-foreground font-semibold text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon
                    size={20}
                    strokeWidth={1.75}
                    className={active ? 'text-accent' : undefined}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Persistent Live Status Region */}
      <div role="status" aria-live="polite" className="sr-only">
        {statusAnnouncement}
      </div>

      {/* Toasts */}
      {toasts.length > 0 && (
        <div
          aria-label="Notifications"
          className="fixed right-4 top-20 z-50 flex w-[min(92vw,360px)] flex-col gap-2"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-start justify-between gap-3 rounded-[3px] border bg-background px-4 py-3 text-sm text-foreground ${
                toast.kind === 'error' ? 'border-destructive' : 'border-border-strong'
              }`}
            >
              <span className="leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      <AuthDialog />
    </div>
  );
}
