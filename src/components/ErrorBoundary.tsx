import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in Team App:', error, errorInfo);
  }

  private handleResetCache = () => {
    try {
      // Clear potentially corrupt keys only, keeping photos & essentials
      sessionStorage.clear();
      window.location.reload();
    } catch (e) {
      window.location.reload();
    }
  };

  private handleHardReset = () => {
    try {
      localStorage.removeItem('tghilgen04_players_v6');
      localStorage.removeItem('tghilgen04_events_v6');
      localStorage.removeItem('tghilgen04_contributions_v6');
      localStorage.removeItem('tghilgen04_transactions_v6');
      window.location.reload();
    } catch (e) {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#d9e0ea] flex items-center justify-center p-4 font-sans text-slate-900">
          <div className="bg-white border-2 border-red-500 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-red-100 border border-red-300 flex items-center justify-center mx-auto text-red-600 shadow-sm">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">
                TG Hilgen 04 · Team-App wird geladen
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Ein lokaler Cache-Eintrag im Browser konnte nicht synchronisiert werden. Klicke auf Neu laden, um die App sofort zu starten.
              </p>
            </div>

            {this.state.error?.message && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-left">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Hinweis:</span>
                <span className="text-xs font-mono text-slate-700 break-all">{this.state.error.message}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleResetCache}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>App neu laden</span>
              </button>

              <button
                type="button"
                onClick={this.handleHardReset}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Cache reparieren</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
