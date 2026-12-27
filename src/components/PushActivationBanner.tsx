import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import {
  PushSupportState,
  isEmbeddedIframe,
  isMobileDevice,
} from '../utils/webPushClient';
import { copyTextReliably } from '../utils/shareUtils';
import { IosInstallGuideModal, PWAInstallButton } from './PWAInstallButton';

interface PushActivationBannerProps {
  webPushStatus: PushSupportState;
  webPushSubscribersCount: number;
  isActivatingWebPush: boolean;
  webPushError?: string | null;
  onDismissError?: () => void;
  onActivateWebPush: () => Promise<void> | void;
  onRefreshStatus: () => Promise<void> | void;
  minimized: boolean;
  onSetMinimized: (minimized: boolean) => void;
}

export const PushActivationBanner: React.FC<PushActivationBannerProps> = ({
  webPushStatus,
  webPushSubscribersCount,
  isActivatingWebPush,
  webPushError,
  onDismissError,
  onActivateWebPush,
  onRefreshStatus,
  minimized,
  onSetMinimized,
}) => {
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isRechecking, setIsRechecking] = useState(false);

  // Never display the mobile push activation banner on Desktop / PC screens
  if (!isMobileDevice() || webPushStatus === 'subscribed') return null;

  const inIframe = isEmbeddedIframe();

  const handleCopyUrl = async () => {
    const ok = await copyTextReliably(
      typeof window !== 'undefined' ? window.location.href : ''
    );
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleRecheckClick = async () => {
    setIsRechecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setIsRechecking(false);
    }
  };

  if (minimized) {
    return (
      <>
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-2">
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/90 border border-slate-300 shadow-2xs text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="font-bold text-slate-800 truncate">
                Handy-Push nicht aktiv — für Sperrbildschirm-Nachrichten wie bei SpielerPlus
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSetMinimized(false)}
              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black text-[11px] shrink-0 transition-colors"
            >
              {webPushStatus === 'needs-ios-homescreen' ? 'Einrichten' : 'Aktivieren'}
            </button>
          </div>
        </div>
        <IosInstallGuideModal isOpen={showIosGuide} onClose={() => setShowIosGuide(false)} />
      </>
    );
  }

  return (
    <>
      <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-3">
        {webPushStatus === 'in-app-browser' || inIframe ? (
          <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-200/80 border border-amber-400 flex items-center justify-center text-amber-900 shrink-0">
                <ExternalLink className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <p className="font-black text-amber-950">
                  Link in In-App-/Vorschau-Ansicht geöffnet — Push dort nicht aktivierbar
                </p>
                <p className="text-amber-900 leading-snug">
                  Für echte Handy-Nachrichten (wie SMS / SpielerPlus) bitte direkt in{' '}
                  <strong>Safari (iPhone)</strong> oder <strong>Chrome (Android)</strong> öffnen.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black shadow-xs transition-colors"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link kopiert' : 'Link kopieren'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSetMinimized(true)}
                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-100"
                title="Hinweis minimieren"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : webPushStatus === 'needs-ios-homescreen' ? (
          <div className="rounded-2xl border-2 border-indigo-400 bg-gradient-to-r from-indigo-50 to-sky-50 p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-black text-slate-900">
                    iPhone Standby-Push wie SpielerPlus / WhatsApp einrichten
                  </p>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-900 font-bold text-[10px]">
                    3 Schritte (einmalig)
                  </span>
                </div>
                <p className="text-slate-700 leading-snug">
                  Auf dem iPhone erlaubt Apple Sperrbildschirm-Nachrichten nur über{' '}
                  <strong>Teilen → „Zum Home-Bildschirm“</strong>. Danach kommen alle Infos &amp;
                  Erinnerungen direkt aufs Display!
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowIosGuide(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black shadow-xs transition-all active:scale-95"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>iPhone-Push einrichten</span>
              </button>
              <button
                type="button"
                onClick={() => onSetMinimized(true)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/80"
                title="Hinweis minimieren"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : webPushStatus === 'denied' ? (
          <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-100 border border-rose-300 flex items-center justify-center text-rose-700 shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <p className="font-black text-rose-950">
                  Handy-Push ist im Browser blockiert
                </p>
                <p className="text-rose-900 leading-snug">
                  Bitte tippe auf das Schloss-/Einstellungs-Symbol neben der Adresse und erlaube{' '}
                  <strong>Benachrichtigungen</strong>, damit Spiel- &amp; Info-Tafel-Meldungen aufs
                  Display kommen.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isRechecking}
                onClick={() => void handleRecheckClick()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow-xs transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRechecking ? 'animate-spin' : ''}`} />
                <span>{isRechecking ? 'Prüfe...' : 'Erneut prüfen'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSetMinimized(true)}
                className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100"
                title="Hinweis minimieren"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : webPushStatus === 'unsupported' ? (
          <div className="rounded-2xl border border-slate-300 bg-white p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-700 shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <p className="font-black text-slate-900">
                  Hintergrund-Push in dieser Browser-Ansicht nicht verfügbar
                </p>
                <p className="text-slate-600 leading-snug">
                  Für echte Handy-Benachrichtigungen öffne die App direkt in{' '}
                  <strong>Google Chrome</strong> (Android) oder{' '}
                  <strong>Safari → Home-Bildschirm</strong> (iPhone).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black shadow-xs transition-colors"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Link kopiert' : 'App-Link kopieren'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSetMinimized(true)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                title="Hinweis minimieren"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border-2 border-red-400 bg-gradient-to-r from-red-50 via-white to-rose-50 p-3.5 shadow-sm flex flex-col gap-2.5 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <BellRing className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs sm:text-sm font-black text-slate-900">
                      Handy-Push aktivieren (wie WhatsApp / SpielerPlus)
                    </p>
                    {webPushSubscribersCount > 0 && (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[10px]">
                        {webPushSubscribersCount} Gerät(e) verbunden
                      </span>
                    )}
                  </div>
                  <p className="text-slate-700 leading-snug">
                    Erhalte alle Digital-Tafel-Aushänge, Team-Nachrichten sowie Spiel- &amp;
                    Trainingserinnerungen direkt auf den Sperrbildschirm — auch bei geschlossener App!
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <PWAInstallButton variant="inline" />
                <button
                  type="button"
                  onClick={() => void onActivateWebPush()}
                  disabled={isActivatingWebPush}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-sm transition-all active:scale-95 disabled:opacity-60"
                >
                  {isActivatingWebPush ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                  <span>{isActivatingWebPush ? 'Aktiviere...' : 'Push jetzt aktivieren'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDismissError?.();
                    onSetMinimized(true);
                  }}
                  className="px-2.5 py-2 rounded-xl text-slate-600 hover:bg-slate-200/70 font-bold text-[11px]"
                  title="Später erinnern"
                >
                  Später
                </button>
              </div>
            </div>

            {webPushError && (
              <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                <p className="font-semibold leading-snug">{webPushError}</p>
                {onDismissError && (
                  <button
                    type="button"
                    onClick={onDismissError}
                    className="p-0.5 rounded text-amber-700 hover:bg-amber-100 shrink-0"
                    title="Hinweis schließen"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <IosInstallGuideModal isOpen={showIosGuide} onClose={() => setShowIosGuide(false)} />
    </>
  );
};
