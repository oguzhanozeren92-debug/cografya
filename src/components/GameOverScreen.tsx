import { lazy, Suspense, useEffect, useRef, useState } from 'react';
const VictoryBadge = lazy(() => import('@/components/VictoryBadge'));
import { Trophy, RotateCcw, CheckCircle2, MapPinned } from 'lucide-react';
import type { LeaderboardEntry, GameMode } from '@/types';
import { backend } from '@/lib/leaderboard';
import { getGeoStars } from '@/lib/geoRewards';
import { GeoStarRow } from '@/components/GeoStarRow';
import { useLanguage } from '@/lib/i18n';
import { PlayerSafetyActions } from '@/components/PlayerSafetyActions';
import { readBlockedPlayers, syncBlockedPlayers } from '@/lib/playerSafety';
import { motion, useReducedMotion } from 'motion/react';
import { celebrateGame, playGameSound } from '@/lib/gameFx';
import { FxErrorBoundary } from '@/components/FxErrorBoundary';

interface GameOverScreenProps {
  score: number;
  correctAnswers: number;
  totalQuestions: number;
  leaderboard: LeaderboardEntry[];
  mode: GameMode;
  onSave: () => Promise<void>;
  playerName: string;
  onRestart: () => void;
  onViewWeekly: (mode: GameMode) => void;
  onExplore: () => void;
}

export function GameOverScreen({
  score,
  correctAnswers,
  totalQuestions,
  leaderboard,
  onSave,
  mode,
  playerName,
  onRestart,
  onViewWeekly,
  onExplore,
}: GameOverScreenProps) {
  const reduceMotion = useReducedMotion();
  const {language,t}=useLanguage();
  const celebratedRef = useRef(false);
  useEffect(() => {
    if (celebratedRef.current || correctAnswers < 5) return;
    celebratedRef.current = true;
    playGameSound('victory');
    void celebrateGame('victory');
  }, [correctAnswers]);
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error' | 'offline'>(backend ? 'saving' : 'offline');
  const [saveError, setSaveError] = useState('');
  const [blocked,setBlocked]=useState(readBlockedPlayers);
  useEffect(()=>{let mounted=true;void syncBlockedPlayers().then(ids=>{if(mounted)setBlocked(ids)}).catch(()=>{});return()=>{mounted=false}},[]);
  const visibleLeaderboard=leaderboard.filter(row=>!row.player_id||!blocked.has(row.player_id));
  const save = async () => {
    if (!backend) { setSaveState('offline'); return; }
    setSaveState('saving');
    try { await onSave(); setSaveState('saved'); }
    catch { setSaveError(t('Skorun kaydı tamamlanamadı. Haftalık sıralama için Supabase kurulumunu ve bağlantını kontrol et.')); setSaveState('error'); }
  };
  const submittedRef = useRef(false);
  useEffect(() => { if (submittedRef.current) return; submittedRef.current = true; void save(); }, []);

  const accuracy = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;

  return (
    <div className="globriva-modal gameover-scroll absolute inset-0 z-20 flex items-center justify-center overflow-x-hidden overflow-y-auto px-4 py-6">
      <motion.div initial={reduceMotion ? false : { opacity: 0, y: 19, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .34 }} className="w-full max-w-md glass-panel p-6 my-auto">
        <div className="mb-4 text-center">
          <FxErrorBoundary fallback={<Trophy className="mx-auto mb-2 h-12 w-12 text-[#7a5200]" />}>
            <Suspense fallback={<Trophy className="mx-auto mb-2 h-12 w-12 text-[#7a5200]" />}>
              <VictoryBadge size={78} />
            </Suspense>
          </FxErrorBoundary>
          <h2 className="text-2xl font-bold text-[#16303f]">{t(mode === 'flags' ? 'Bayrak Arenası Tamamlandı' : mode === 'clues' ? 'İpucu Arenası Tamamlandı' : 'Oyun Bitti')}</h2>
          <p className="mt-1 text-xs font-bold tracking-wider text-[#7a5200]">{mode === 'flags' ? '🚩 '+t('BAYRAK LİGİ') : mode === 'clues' ? '💡 '+t('İPUCU LİGİ') : '🌍 '+t('KARIŞIK LİG')}</p>
        </div>

        <div className="mb-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#e6edeb] p-3 text-center">
            <div className="text-2xl font-bold text-[#16303f] tabular-nums">{score.toLocaleString(language)}</div>
            <div className="text-xs text-[#0b5a7d] mt-0.5">{t('Skor')}</div>
          </div>
          <div className="rounded-xl bg-[#e6edeb] p-3 text-center">
            <div className="text-2xl font-bold text-[#0b6b4f] tabular-nums">{correctAnswers}/{totalQuestions}</div>
            <div className="text-xs text-[#0b5a7d] mt-0.5">{t('Doğru')}</div>
          </div>
          <div className="rounded-xl bg-[#e6edeb] p-3 text-center">
            <div className="text-2xl font-bold text-[#0b5a7d] tabular-nums">%{accuracy}</div>
            <div className="text-xs text-[#0b5a7d] mt-0.5">{t('Başarı')}</div>
          </div>
        </div>

        <section className="mb-4 rounded-xl border border-[#e0b53a] bg-[#fdf0c4] p-3">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-black text-[#7a5200]">★ {language==='tr'?'Keşif Yıldızlarım':'My Explorer Stars'}</h3>
          {(['easy','medium','hard'] as const).map((level,i)=>
            <div key={level} className="flex items-center justify-between gap-2 py-1">
              <span className="text-xs font-semibold text-[#0b5a7d]">{language==='tr'?['İlk Rota','Kıtalar Arası','Dünya Turu'][i]:['First Route','Across Continents','World Tour'][i]}</span>
              <GeoStarRow count={getGeoStars(mode,level)} />
            </div>)}
          <p className="mt-2 text-[12px] leading-4 text-[#0b5a7d]">{language==='tr'?'Her 10 soruluk tam rotada %70/%80/%90 başarının karşılığı 1/2/3 yıldız.':'Each complete 10-question route earns 1/2/3 stars at 70/80/90%.'}</p>
        </section>
        <div className="mb-4 rounded-lg bg-[#e6edeb] px-3 py-3 text-center text-sm text-[#0b5a7d]">
          <span className="font-semibold text-[#0b5a7d]">{playerName}</span>
          {saveState === 'saving' && <p className="mt-1 text-[#0b5a7d]">{t('Skorun dünya sıralamasına gönderiliyor...')}</p>}
          {saveState === 'saved' && <p className="mt-1 text-[#0b6b4f]"><CheckCircle2 className="mr-1 inline h-4 w-4"/>{t('Skorun kaydedildi!')}</p>}
          {saveState === 'offline' && <p className="mt-1 text-[#0b5a7d]">{t('Turu tamamladın! Çevrim içi sıralama henüz kurulmadığı için bu turun puanı lige gönderilmedi.')}</p>}
          {saveState === 'error' && <div className="mt-2"><p className="text-[#a8321f]">{saveError}</p><button onClick={() => void save()} className="mt-2 rounded-lg bg-[#ffffff] px-3 py-2 text-[#16303f]">{t('Tekrar Dene')}</button></div>}
        </div>

        {mode === 'mixed' && visibleLeaderboard.length > 0 && (
          <div className="mb-5">
            <div className="mb-2 flex items-center gap-2 text-[#7a5200]">
              <Trophy className="h-4 w-4" />
              <span className="text-xs font-semibold tracking-wider uppercase">{t('Dünya Sıralaması')}</span>
            </div>
            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {visibleLeaderboard.slice(0, 10).map((entry, i) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-sm ${
                    saveState === 'saved' && entry.player_name === playerName && entry.score === score
                      ? 'bg-[#dcedf2] border border-[#9cc4d1]'
                      : 'bg-[#e6edeb]'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[#0b5a7d]">
                    <span className={`font-bold w-5 ${i === 0 ? 'text-[#7a5200]' : i === 1 ? 'text-[#0b5a7d]' : i === 2 ? 'text-[#a8321f]' : 'text-[#44596a]'}`}>
                      {i + 1}
                    </span>
                    {entry.player_name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#44596a]">{entry.correct_answers}/{entry.total_questions}</span>
                    <span className="font-semibold text-[#16303f]">{entry.score}</span>
                    {entry.player_id&&<PlayerSafetyActions playerId={entry.player_id} playerName={entry.player_name} context="global" onBlocked={()=>setBlocked(readBlockedPlayers())}/>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <button onClick={onExplore} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#9cc4d1] bg-[#dcedf2] px-5 py-3 font-bold text-[#0b5a7d] hover:bg-[#dcedf2]"><MapPinned className="h-5 w-5" /> {t('Keşif Haritamı Gör')}</button>
        <button onClick={() => onViewWeekly(mode)} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#e0b53a] bg-[#fdf0c4] px-5 py-3 font-bold text-[#7a5200] hover:bg-[#fdf0c4]"><Trophy className="h-5 w-5" />{mode === 'flags' ? t('Bayrak Ligi Sıralaması') : mode === 'clues' ? t('İpucu Ligi Sıralaması') : t('Karışık Lig Sıralaması')}</button>
        <button
          onClick={onRestart}
          className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#e6edeb] px-6 py-3 font-semibold text-[#16303f] transition-all hover:bg-[#e6edeb] active:scale-[0.98]"
        >
          <RotateCcw className="h-5 w-5 transition-transform group-hover:rotate-[-180deg] duration-500" />
          {t('Ana Menüye Dön')}
        </button>
      </motion.div>
    </div>
  );
}