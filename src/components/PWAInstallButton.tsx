import React, { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, Smartphone, X, Compass } from 'lucide-react';
import {
  isIosDevice,
  isIosNonSafariBrowser,
  isStandalonePwa,
} from '../utils/webPushClient';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface IosInstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IosInstallGuideModal: React.FC<IosInstallGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const isNonSafari = isIosNonSafariBrowser();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-3xl p-5 max-w-sm w-full shadow-2xl space-y-4 text-xs text-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                iPhone Standby-Push einrichten
              </h3>
              <p className="text-[11px] text-slate-500">
                Wie WhatsApp / SpielerPlus (ab iOS 16.4)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isNonSafari && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-[11px] font-bold flex items-start gap-2">
            <Compass className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Hinweis: Du bist gerade nicht in Safari. Auf dem iPhone funktioniert das Hinzufügen
              zum Home-Bildschirm für Push am besten direkt in <strong>Apple Safari</strong>.
            </span>
          </div>
        )}

        <ol className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-md bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
              1
            </span>
            <span className="leading-snug">
              Diese Seite in <strong>Safari</strong> öffnen und unten auf das{' '}
              <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                <Share className="w-3.5 h-3.5" /> Teilen-Symbol
              </span>{' '}
              tippen.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-md bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
              2
            </span>
            <span className="leading-snug">
              <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                <PlusSquare className="w-3.5 h-3.5" /> &bdquo;Zum Home-Bildschirm&ldquo;
              </span>{' '}
              wählen und oben rechts auf <strong>Hinzufügen</strong> tippen.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-md bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center shrink-0">
              3
            </span>
            <span className="leading-snug">
              Die neue App vom <strong>Home-Bildschirm</strong> öffnen und auf{' '}
              <strong>&bdquo;Push jetzt aktivieren&ldquo;</strong> tippen. Danach erscheinen alle
              Mitteilungen direkt auf dem Sperrbildschirm!
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs transition-colors"
        >
          Verstanden
        </button>
      </div>
    </div>
  );
};

interface PWAInstallButtonProps {
  variant?: 'compact' | 'inline';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isStandalonePwa());
  const [isIos] = useState<boolean>(() => isIosDevice());
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      if (isStandalonePwa()) {
        setIsInstalled(true);
      }
    };
    checkStandalone();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (isInstalled) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
      } catch {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIos) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        title={
          isIos
            ? 'App auf iPhone Home-Bildschirm installieren (für Standby-Push nötig)'
            : 'Team-App auf Smartphone / PC installieren'
        }
        className={
          variant === 'compact'
            ? `w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-900 flex items-center justify-center transition-all shadow-xs active:scale-95 shrink-0 ${className}`
            : `inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs transition-all active:scale-95 whitespace-nowrap shrink-0 ${className}`
        }
        aria-label={isIos ? 'Auf Home-Bildschirm' : 'App installieren'}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        {variant !== 'compact' && (
          <span>{isIos ? 'Auf Home-Bildschirm' : 'App installieren'}</span>
        )}
      </button>

      <IosInstallGuideModal isOpen={showIosGuide} onClose={() => setShowIosGuide(false)} />
    </>
  );
};
