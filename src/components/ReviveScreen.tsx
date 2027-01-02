import { Clapperboard, Heart, ShieldAlert, Sparkles, Trophy, X } from 'lucide-react';
import type { GameMode } from '@/types';
import { useLanguage } from '@/lib/i18n';

interface ReviveScreenProps {
  mode: GameMode;
  score: number;
  round: number;
  available: boolean;
  busy: boolean;
  error: string;
  onWatchAd: () => void;
  onGiveUp: () => void;
}

export function ReviveScreen({ mode, score, round, available, busy, error, onWatchAd, onGiveUp }: ReviveScreenProps) {
  const {language,t}=useLanguage();
  return (
    <div className="globriva-modal revive-overlay fixed inset-0 z-40 flex items-center justify-center overflow-y-auto px-4 py-7" role="dialog" aria-modal="true" aria-labelledby="revive-title">
      <div className="revive-panel relative my-auto w-full max-w-sm overflow-hidden rounded-xl border border-[#c3d0d2] px-6 pb-6 pt-8 text-center text-[#16303f] ">
        <div className="revive-orb" aria-hidden="true" />
        <div className="relative z-10 mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-xl border border-[#e39b8d] bg-[#fae0da] ">
          <Heart className="revive-heart h-11 w-11 fill-[#a8321f] text-[#a8321f]" />
          <Sparkles className="absolute -right-2 -top-2 h-6 w-6 text-[#7a5200]" />
        </div>
        <p className="relative z-10 mb-2 text-[12px] font-extrabold  text-[#7a5200]">{t('DEVAM ŞANSI')}</p>
        <h2 id="revive-title" className="relative z-10 text-3xl font-black tracking-tight">{t('Canların Bitti!')}</h2>
        <p className="relative z-10 mt-2 text-sm leading-6 text-[#0b5a7d]">
          {t(mode === 'flags' ? 'Bayrak Arenası' : mode === 'clues' ? 'İpucu Arenası' : 'Karışık Arena')} · {round}. {t('soru')}
          <span className="mx-2 text-[#16303f]">|</span>
          <Trophy className="-mt-0.5 mr-1 inline h-3.5 w-3.5 text-[#7a5200]" />{score.toLocaleString(language)} {t('puan')}
        </p>
        <div className="relative z-10 my-6 rounded-xl border border-[#e39b8d] bg-[#e6edeb] px-3 py-4">
          <div className="flex items-center justify-center gap-1.5"><Heart className="h-6 w-6 fill-[#a8321f] text-[#a8321f]" /><span className="text-xl font-black text-[#16303f]">+1 {t('CAN')}</span></div>
          <p className="mt-1 text-xs text-[#0b5a7d]">{t('Ödüllü reklamı tamamla, kaldığın yerden devam et.')}</p>
          <p className="mt-1 text-[12px] text-[#0b5a7d]">{t('Her oyunda en fazla bir kez.')}</p>
        </div>
        {error && <p className="relative z-10 mb-3 rounded-xl bg-[#fae0da] px-3 py-2 text-xs text-[#a8321f]" role="alert"><ShieldAlert className="mr-1 inline h-3.5 w-3.5" />{error}</p>}
        {!available && !error && <p className="relative z-10 mb-3 text-xs text-[#0b5a7d]">{t('Bu sürümde ödüllü reklam bağlantısı henüz etkin değil.')}</p>}
        <button type="button" disabled={!available || busy} onClick={onWatchAd} className="revive-ad-button relative z-10 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-50">
          <Clapperboard className="h-5 w-5" />{busy ? t('Reklam hazırlanıyor…') : t('Reklam İzle · +1 Can')}
        </button>
        <button type="button" disabled={busy} onClick={onGiveUp} className="relative z-10 mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] px-5 py-3 text-sm font-bold text-[#0b5a7d] transition-colors hover:bg-[#e6edeb] disabled:opacity-50">
          <X className="h-4 w-4" /> {t('Oyunu Bitir')}
        </button>
      </div>
    </div>
  );
}