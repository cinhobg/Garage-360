import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { BellRing, Cloud, Fuel, Gauge, ShieldCheck, Wrench } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { VEHICLE_IMAGES } from '../types';
import { PWAInstallButton } from './PWAControls';

export const AuthScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError('Login cancelado antes de concluir.');
      } else if (msg.includes('popup-blocked')) {
        setError('O navegador bloqueou a janela de login. Permita pop-ups e tente novamente.');
      } else {
        setError('Não foi possível entrar agora. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F6F7F9] dark:bg-[#0B0F17]">
      {/* Left: Visual Hero */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-slate-900 p-10">
        {!imgFailed && (
          <img
            src={VEHICLE_IMAGES.heroAuth}
            alt="Garagem moderna com carro elétrico e motocicleta"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/35" />

        <div className="relative z-10 flex items-center gap-2.5 text-white">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Gauge className="h-5 w-5" strokeWidth={2.2} />
          </div>
          <span className="text-xl font-semibold tracking-tight">Garagem360</span>
        </div>

        <div className="relative z-10 max-w-lg text-white">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Sua garagem inteira organizada em um só lugar.
          </h2>
          <p className="mt-3 text-sm text-slate-200 leading-relaxed">
            Acompanhe consumo real em km/L, km/m³ ou km/kWh, controle gastos, manutenções, IPVA e
            lembretes por odômetro ou data em qualquer dispositivo.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/15 pt-6 text-xs text-slate-200">
            <div className="flex items-center gap-2">
              <Fuel className="h-4 w-4 text-teal-400 shrink-0" />
              <span>Elétrico, GNV e líquido</span>
            </div>
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-teal-400 shrink-0" />
              <span>Histórico de manutenções</span>
            </div>
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-teal-400 shrink-0" />
              <span>Alertas por km e vencimento</span>
            </div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-teal-400 shrink-0" />
              <span>Sincronizado na nuvem</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Auth Card */}
      <div className="flex flex-col items-center justify-center px-6 py-12 lg:px-12">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
              <Gauge className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <span className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Garagem360
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Entrar na sua garagem
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Acesse carros e motos elétricos, GNV ou a combustível líquido com backup automático na
            nuvem no computador, Android e iPhone.
          </p>

          <div className="mt-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[48px] flex items-center justify-center gap-3 rounded-xl bg-slate-900 dark:bg-teal-600 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-teal-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.84z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l4-3.11z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.11C6.23 6.88 8.88 4.77 12 4.77z"
                />
              </svg>
              <span>{loading ? 'Conectando...' : 'Continuar com Google'}</span>
            </button>

            {error && (
              <p className="mt-3 text-xs text-red-600 dark:text-red-400 text-center">{error}</p>
            )}

            <div className="mt-5 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                Seus veículos, gastos e documentos são privados e vinculados exclusivamente à sua
                conta autenticada.
              </span>
            </div>
          </div>

          <div className="mt-4">
            <PWAInstallButton />
          </div>

          <p className="mt-6 text-xs text-slate-500 dark:text-slate-500 text-center">
            Carros (Elétrico, GNV, Combustível líquido) · Motos (Elétrica, Combustível líquido)
          </p>
        </div>
      </div>
    </div>
  );
};
