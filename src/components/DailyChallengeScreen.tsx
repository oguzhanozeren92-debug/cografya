import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const VictoryBadge = lazy(() => import('@/components/VictoryBadge'));
import { motion, useReducedMotion } from 'motion/react';
import { celebrateGame, playGameSound } from '@/lib/gameFx';
import { FxErrorBoundary } from '@/components/FxErrorBoundary';
import { ArrowLeft, Check, Compass, Flame, Flag, Gift, LockKeyhole, Sparkles, Trophy, X } from 'lucide-react';
import { COUNTRY_DATA } from '@/data/countries';
import { useLanguage } from '@/lib/i18n';
import { localizedCountryById, localizedAnswer } from '@/lib/countryLanguage';
import { getCountryFlag } from '@/data/flags';
import { discoverCountry } from '@/lib/discovery';
import { awardGeoStars, geoStarGrade, getGeoStars, type GeoAward } from '@/lib/geoRewards';
import { GeoStarRow } from '@/components/GeoStarRow';
import { analyticsQuestionId, trackPlayEvent } from '@/lib/atlasTelemetry';
import {
  DAILY_TOTAL, getDailyDate, getDailyQuestions, getStreakForDay,
  loadDailyProgress, saveDailyAnswer,
} from '@/lib/dailyChallenge';

interface Props { onClose: () => void; onExplore: () => void; onGameComplete?: () => void; }

export function DailyChallengeScreen({ onClose, onExplore, onGameComplete }: Props) {
  const reduceMotion = useReducedMotion();
  const {language,t}=useLanguage();
  const day = useMemo(getDailyDate, []);
  const questions = useMemo(() => getDailyQuestions(day), [day]);
  const [progress, setProgress] = useState(() => loadDailyProgress(day));
  const [starAward,setStarAward] = useState<GeoAward|null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dateExpired, setDateExpired] = useState(false);
  const busy = useRef(false);
  const questionOpenedAt = useRef(0);
  const index = progress.answers.length;
  const complete = index >= DAILY_TOTAL;
  const question = questions[Math.min(index, DAILY_TOTAL - 1)];
  const correct = progress.answers.filter((answer, i) => answer === questions[i].answer).length;
  const streak = getStreakForDay(day);
  const flag = getCountryFlag(question.countryId);

  useEffect(() => {
    if (!complete) return;
    setStarAward(awardGeoStars('daily','daily',correct,DAILY_TOTAL,true,day));
  }, [complete,correct,day]);

  useEffect(()=>{ trackPlayEvent({mode:'daily',event_type:'mode_start'}); },[]);
  useEffect(()=>{
    if(complete)return;
    questionOpenedAt.current=performance.now();
    trackPlayEvent({mode:'daily',event_type:'question_shown',
      question_id:analyticsQuestionId(question.countryId,question.type)});
  },[complete,question.countryId,question.type]);
  const close=()=>{ trackPlayEvent({mode:'daily',event_type:'mode_exit'}); onClose(); };
  const answer = (choice: string) => {
    if (busy.current || complete || selected !== null) return;
    if (getDailyDate() !== day) { setDateExpired(true); return; }
    busy.current = true;
    trackPlayEvent({mode:'daily',event_type:'answer',
      question_id:analyticsQuestionId(question.countryId,question.type),
      correct:choice===question.answer,
      option_index:question.options.indexOf(choice),
      duration_ms:questionOpenedAt.current?performance.now()-questionOpenedAt.current:undefined});
    setSelected(choice);
    if (choice === question.answer) discoverCountry(question.countryId);
    playGameSound(choice === question.answer ? 'correct' : 'wrong');
    // Save immediately so an accidental close/refresh cannot repeat an answered question.
    const updated = saveDailyAnswer(day, choice);
    window.setTimeout(() => {
      setProgress(updated);
      if (updated.answers.length === DAILY_TOTAL) {
        trackPlayEvent({mode:'daily',event_type:'daily_complete'});
        onGameComplete?.();
        playGameSound('victory');
        void celebrateGame('daily');
      }
      setSelected(null);
      busy.current = false;
    }, 1050);
  };

  return (
    <div className="globriva-screen daily-screen fixed inset-0 z-50 overflow-y-auto overscroll-contain text-[#16303f]" role="dialog" aria-modal="true" aria-label={t("Günlük dünya görevi")}>
      <div className="globriva-content mx-auto max-w-2xl px-4 pb-12 pt-5 sm:px-7">
        <header className="mb-4 flex items-center justify-between gap-3">
          <button className="weekly-nav-button gap-2" onClick={close}><ArrowLeft className="h-4 w-4" /> {t('GERİ DÖN')}</button>
          <span className="rounded-full border border-[#e0b53a] bg-[#fdf0c4] px-3 py-1.5 text-[12px] font-bold text-[#7a5200]">{t('HER GÜN YENİ GÖREV')}</span>
        </header>
        <section className="daily-hero relative mb-4 overflow-hidden rounded-xl border border-[#9cc4d1] p-6  sm:p-8">
          <div className="relative z-10">
            <div className="mb-3 flex items-center gap-2 text-xs font-black  text-[#0b5a7d]"><Sparkles className="h-4 w-4" /> {t('DÜNYA GÖREVİ')}</div>
            <h1 className="max-w-[290px] text-3xl font-black leading-tight sm:text-4xl">{t('Bugünün')}<br /><span className="text-[#7a5200]">{t('10 Sorusu')}</span></h1>
            <p className="mt-3 max-w-[295px] text-sm text-[#0b5a7d]">{t('Herkes aynı ülkeleri çözüyor. Her doğru cevapla keşif haritan büyüyor!')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="daily-chip"><Flame className="h-4 w-4 text-[#a8321f]" /> {streak} {t('gün seri')}</span>
              <span className="daily-chip"><Gift className="h-4 w-4 text-[#7a5200]" /> {t('Günlük başarı')}</span>
            </div>
          </div>
        </section>
        <section className="mb-4 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] p-4">
          <div className="mb-3 flex items-center justify-between gap-2 text-sm"><strong>{complete ? t('Görev tamamlandı!') : `${t('Soru')} ${index + 1} / ${DAILY_TOTAL}`}</strong><span className="font-bold text-[#0b6b4f]">{correct} {t('Doğru')}</span></div>
          <div className="grid grid-cols-10 gap-1.5" aria-label={t("Günlük ilerleme")}>
            {questions.map((q, i) => <div key={q.countryId} title={`${i + 1}. ${t('soru')}`} className={'h-2.5 rounded-full ' + (i < progress.answers.length ? progress.answers[i] === q.answer ? 'bg-[#0b6b4f]' : 'bg-[#d8432f]' : i === index ? 'bg-[#f6c945]' : 'bg-[#e6edeb]')} />)}
          </div>
          <div className="mt-2 flex justify-between text-[12px] text-[#0b5a7d]"><span>{t('İlk 4 kolay')}</span><span>{t('Son 2 zor')}</span></div>
        </section>
        {complete ? (
          <motion.section initial={reduceMotion ? false : { opacity: 0, y: 25, scale: .94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', duration: .62, bounce: .25 }} className="daily-finish rounded-xl border border-[#e0b53a] p-7 text-center ">
            <FxErrorBoundary fallback={<Trophy className="mx-auto mb-3 h-14 w-14 text-[#7a5200]" />}>
              <Suspense fallback={<Trophy className="mx-auto mb-3 h-14 w-14 text-[#7a5200]" />}>
                <VictoryBadge size={95} />
              </Suspense>
            </FxErrorBoundary>
            <div className="text-xs font-black  text-[#7a5200]">{t('GÜNLÜK GÖREV TAMAMLANDI')}</div>
            <h2 className="mt-2 text-3xl font-black">{correct} / {DAILY_TOTAL}</h2>
            <p className="mt-2 text-sm text-[#0b5a7d]">{correct === DAILY_TOTAL ? t('Mükemmel! Bütün cevapların doğru.') : t('Görev bitti! Yeni sorular yarın UTC 00.00’da açılacak.')}</p>
            <div className="my-5 rounded-xl border border-[#e0b53a] bg-[#fdf0c4] px-3 py-4 text-center" aria-live="polite">
              <div className="mb-2 text-[12px] font-black tracking-widest text-[#7a5200]">{language==='tr'?'GÜNLÜK KEŞİF YILDIZLARI':'DAILY EXPLORER STARS'}</div>
              <GeoStarRow large animated={Boolean(starAward?.gained)} count={starAward?.current ?? Math.max(getGeoStars('daily','daily'),geoStarGrade(correct,DAILY_TOTAL,true))}/>
              <p className="mt-2 text-xs text-[#0b5a7d]">{starAward?.gained ? (language==='tr'?'+ '+starAward.gained+' yeni yıldız!':'+ '+starAward.gained+' new stars!') : (language==='tr'?'%70 / %80 / %90 · En iyi yıldızların korunur':'70 / 80 / 90% · Best stars are saved')}</p>
              {starAward?.newBadges.map(b=><p key={b.id} className="mt-2 rounded-lg bg-[#fdf0c4] px-2 py-2 text-xs font-bold text-[#7a5200]">{b.icon} {language==='tr'?'Yeni rozet: ':'New badge: '}{language==='tr'?b.tr:b.en}</p>)}
            </div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-xl bg-[#fae0da] px-4 py-2 font-bold text-[#a8321f]"><Flame className="h-5 w-5" /> {streak} {t('günlük seri')}</div>
            <button onClick={onExplore} className="weekly-play-button flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 font-black"><Compass className="h-5 w-5" /> {t('Keşif Haritamı Aç')}</button>
          </motion.section>
        ) : (
          <section className="daily-question relative overflow-hidden rounded-xl border border-[#c3d0d2] px-4 pb-5 pt-4 sm:px-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xs font-black tracking-widest text-[#0b5a7d]"><Flag className="h-4 w-4" /> {question.type === 'flag' ? t('BAYRAK SORUSU') : t('BAŞKENT SORUSU')}</span>
              <span className={'rounded-lg px-2 py-1 text-[12px] font-black ' + (question.difficulty === 1 ? 'bg-[#d9ecdd] text-[#0b6b4f]' : question.difficulty === 2 ? 'bg-[#fdf0c4] text-[#7a5200]' : 'bg-[#fae0da] text-[#a8321f]')}>{question.difficulty === 1 ? t('KOLAY') : question.difficulty === 2 ? t('ORTA') : t('ZOR')}</span>
            </div>
            <div className="daily-flag-frame mb-5 flex min-h-44 flex-col items-center justify-center rounded-xl p-4 text-center">
              {flag ? <img src={flag.url} alt={t("Bu bayrak hangi ülkeye ait?")} className="max-h-32 w-full max-w-56 object-contain " onError={event => { event.currentTarget.style.display = 'none'; event.currentTarget.nextElementSibling?.classList.remove('hidden'); }} /> : null}
              <span className={'text-7xl ' + (flag ? 'hidden' : '')} role="img" aria-label={t("Bayrak")}>{flag?.emoji ?? '🌍'}</span>
              {question.type === 'capital' && <p className="mt-3 text-lg font-black text-[#16303f]">{localizedCountryById(question.countryId,language)}</p>}
            </div>
            <h2 className="mb-4 text-center text-lg font-black">{question.type === 'capital' ? t('Bu ülkenin başkenti hangisi?') : t('Bu bayrak hangi ülkeye ait?')}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {question.options.map((option, optionIndex) => {
                const isCorrect = option === question.answer;
                const classes = selected === null ? 'border-[#c3d0d2] bg-[#e6edeb] hover:bg-[#e6edeb]' : isCorrect ? 'border-[#7fb99a] bg-[#d9ecdd]' : selected === option ? 'border-[#e39b8d] bg-[#fae0da]' : 'border-[#c3d0d2] bg-[#e6edeb] opacity-50';
                return <motion.button key={option} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, x: selected === option && !isCorrect ? [0,-7,6,-3,0] : 0, scale: selected !== null && isCorrect ? [1, 1.035, 1] : 1 }} transition={{ duration: selected === null ? .24 : .32, delay: selected === null ? optionIndex * .045 : 0 }} whileTap={reduceMotion || selected !== null ? undefined : { scale: .97 }} disabled={selected !== null} onClick={() => answer(option)} className={'flex min-h-[56px] items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-bold transition ' + classes}>
                  <span>{localizedAnswer(option,question.type,language)}</span>{selected !== null && isCorrect && <Check className="h-5 w-5 shrink-0 text-[#0b6b4f]" />}{selected === option && !isCorrect && <X className="h-5 w-5 shrink-0 text-[#a8321f]" />}
                </motion.button>;
              })}
            </div>
            {selected !== null && <p className={'mt-4 text-center text-sm font-bold ' + (selected === question.answer ? 'text-[#0b6b4f]' : 'text-[#a8321f]')}>{selected === question.answer ? t('Doğru! Haritanda yeni bir ülke keşfettin.') : `${t('Doğru cevap:')} ${localizedAnswer(question.answer,question.type,language)}`}</p>}
            <p className="mt-4 flex items-center justify-center gap-2 text-center text-[12px] text-[#0b5a7d]"><LockKeyhole className="h-3 w-3" /> {t('Günlük görev her gün sadece bir kez tamamlanır')}</p>
          </section>
        )}
        {dateExpired && <div className="fixed inset-x-4 bottom-5 z-[60] mx-auto max-w-md rounded-xl border border-[#e0b53a] bg-[#ffffff] p-4 text-center text-sm font-bold text-[#7a5200]">{t('Yeni gün başladı! Ana menüye dönüp günlük görevi yeniden aç.')}</div>}
      </div>
    </div>
  );
}