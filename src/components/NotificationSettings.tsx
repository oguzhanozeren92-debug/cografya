import { useState, type ReactNode } from 'react';
import { Bell, BellOff, CalendarDays, CheckCircle2, LoaderCircle, Trophy, Users, X } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import {
  enableIosPush, disableIosPush, loadPushPreferences, setIosPushCategories, sendIosTestNotification,
  type PushPreferences,
} from '@/lib/iosPush';

export function NotificationSettings({ onClose }: { onClose: () => void }) {
  const {t}=useLanguage();
  const [prefs, setPrefs] = useState<PushPreferences>(loadPushPreferences);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [testMessage, setTestMessage] = useState('');

  async function run(action: () => Promise<PushPreferences>) {
    if (busy) return;
    setBusy(true); setError('');
    try { setPrefs(await action()); }
    catch (err) { setError(err instanceof Error ? err.message : t('Bildirim ayarları kaydedilemedi.')); }
    finally { setBusy(false); }
  }
  const row = (key: 'daily'|'weekly', icon: ReactNode, title: string, caption: string) => (
    <label className="flex min-h-[68px] items-center gap-3 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#ffffff] text-[#0b5a7d]">{icon}</span>
      <span className="min-w-0 flex-1">
        <strong className="block text-sm text-[#16303f]">{title}</strong>
        <small className="mt-1 block text-xs leading-5 text-[#0b5a7d]">{caption}</small>
      </span>
      <input type="checkbox" checked={prefs[key]} disabled={busy}
        onChange={e => { void run(() => setIosPushCategories({
          daily: key === 'daily' ? e.target.checked : prefs.daily,
          weekly: key === 'weekly' ? e.target.checked : prefs.weekly,
        })); }}
        className="h-5 w-5 shrink-0 accent-[#73c8d7]" aria-label={title} />
    </label>
  );
  return (
    <div className="globriva-modal fixed inset-0 z-[90] flex items-center justify-center gv-mask px-4 py-6 "
      role="dialog" aria-modal="true" aria-labelledby="atlas-notification-title">
      <section className="w-full max-w-[440px] max-h-[90dvh] overflow-y-auto rounded-xl border border-[#9cc4d1] bg-gradient-to-b from-[#ffffff] to-[#ffffff] p-5 text-[#16303f] ">
        <div className="flex items-start justify-between gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#d8432f] text-[#27364d]"><Bell className="h-6 w-6" /></span>
          <button type="button" onClick={onClose} aria-label={t("Kapat")} className="rounded-xl border border-[#c3d0d2] bg-[#e6edeb] p-2"><X className="h-5 w-5" /></button>
        </div>
        <h2 id="atlas-notification-title" className="mt-4 text-[22px] font-black">{t('Macera haberleri gelsin mi? 🌍')}</h2>
        <p className="mt-2 text-sm leading-6 text-[#0b5a7d]">{t('Sadece seçtiğin konularda haber verelim. İstediğin zaman kapatabilirsin.')}</p>
        <div className="mt-4 divide-y divide-[#c3d0d2] rounded-xl border border-[#c3d0d2] bg-[#ffffff] px-3">
          {row('daily', <CalendarDays className="h-5 w-5"/>, t('Günlük 10 soru'), t('Her gün saat 19.00’da coğrafya sorularını hatırlatır. Bitirmiş olsan da planlı bildirim gelebilir.'))}
          {row('weekly', <Trophy className="h-5 w-5"/>, t('Haftalık sıralama'), t('Pazartesi saat 10.00’da yeni dünya sıralamasını hatırlatır.'))}
          <div className="flex items-center gap-3 py-3 opacity-55">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#ffffff] text-[#0b5a7d]"><Users className="h-5 w-5"/></span>
            <span className="flex-1"><strong className="block text-sm">{t('Arkadaş davetleri')}</strong><small className="block text-xs text-[#0b5a7d]">{t('Davet sistemi tamamlanınca açılacak.')}</small></span>
            <span className="rounded-full bg-[#e6edeb] px-2 py-1 text-[12px]">{t('Yakında')}</span>
          </div>
        </div>
        {error && <p className="mt-4 rounded-xl border border-[#e39b8d] bg-[#ffffff] p-3 text-xs text-[#a8321f]" role="alert">{error}</p>}
        {prefs.enabled ? (
          <div className="mt-5">
            <p className="mb-3 flex items-center gap-2 text-xs text-[#0b6b4f]"><CheckCircle2 className="h-4 w-4"/> {t('iPhone hatırlatmaları ayarlandı. Uygulama kapalıyken de çalışır; Odak modu bildirimleri sessize alabilir.')}</p>
            <button type="button" disabled={busy} onClick={() => { void sendIosTestNotification().then(ok => {
              setTestMessage(ok ? t('5 saniye sonrasına test bildirimi ayarlandı. Telefonu kilitleyip dene.') : t('Bildirim iznini iPhone Ayarlarından açmalısın.'));
            }).catch(err => setTestMessage(String(err))); }}
              className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#9cc4d1] bg-[#ffffff] font-bold">
              <Bell className="h-4 w-4"/> {t('Test bildirimi gönder')}
            </button>
            {testMessage && <p role="status" className="mb-3 text-xs text-[#0b6b4f]">{testMessage}</p>}
            <button type="button" disabled={busy} onClick={() => { void run(disableIosPush); }}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] font-bold disabled:opacity-50">
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin"/> : <BellOff className="h-4 w-4"/>} {t('Bildirimleri kapat')}
            </button>
          </div>
        ) : (
          <button type="button" disabled={busy} onClick={() => { void run(enableIosPush); }}
            className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d8432f] to-[#d8432f] px-4 font-black text-[#24344a] disabled:opacity-50">
            {busy ? <LoaderCircle className="h-5 w-5 animate-spin"/> : <Bell className="h-5 w-5"/>} {t('Bildirimleri aç')}
          </button>
        )}
        <p className="mt-3 text-center text-[12px] leading-5 text-[#0b5a7d]">{t("İzin vermek zorunda değilsin. iPhone Ayarlar'dan da kontrol edebilirsin.")}</p>
      </section>
    </div>
  );
}
