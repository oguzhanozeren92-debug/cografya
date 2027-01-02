import { useEffect, useState } from 'react';
import { Award, RefreshCw, Trophy, Users } from 'lucide-react';
import { backend } from '@/lib/leaderboard';
import { fetchStreetLeaders, type StreetRank } from '@/lib/streetLeaderboard';
import { fetchDroneLeaders } from '@/lib/droneLeaderboard';
import { useLanguage } from '@/lib/i18n';
import { PlayerSafetyActions } from '@/components/PlayerSafetyActions';
import { readBlockedPlayers, syncBlockedPlayers } from '@/lib/playerSafety';

type LocationMode='street'|'drone';
export function LocationLeaguePanel({
  mode,playerName,onBack,
}:{
  mode:LocationMode;playerName:string;onBack:()=>void;
}){
  const {language,t}=useLanguage();
  const [period,setPeriod]=useState<'all'|'weekly'>('weekly');
  const [rows,setRows]=useState<StreetRank[]>([]);
  const [me,setMe]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  const [blocked,setBlocked]=useState(readBlockedPlayers);
  useEffect(()=>{let active=true;void syncBlockedPlayers().then(ids=>{if(active)setBlocked(ids)}).catch(()=>{});return()=>{active=false}},[]);
  const visibleRows=rows.filter(row=>!blocked.has(row.player_id));
  useEffect(()=>{
    let active=true;
    setLoading(true);setError('');
    if(!backend){
      setLoading(false);
      setError('Supabase bağlantısı henüz ayarlanmadı. Cihaz rekorun yine saklanıyor.');
      return()=>{active=false;};
    }
    void Promise.all([
      (mode==='street'?fetchStreetLeaders:fetchDroneLeaders)(period),
      backend.auth.getSession(),
    ]).then(([leaders,session])=>{
      if(!active)return;
      setRows(leaders);
      setMe(session.data.session?.user.id??null);
    }).catch((e:unknown)=>{
      if(!active)return;
      setRows([]);
      setError(e instanceof Error?e.message:t('Sıralama okunamadı.'));
    }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[mode,period,reload]);
  const myIndex=rows.findIndex(x=>x.player_id===me);
  const fairWeeklyActive = new Date().toISOString().slice(0, 10) >= '2026-10-26';
  const leagueRule = period === 'weekly' && fairWeeklyActive
    ? (language === 'tr'
      ? 'Haftalık lig: Herkes aynı 3 sokak ve 2 hava görüntüsünü oynar. İlk tamamlanan 5 turluk skor sayılır; tekrarlar kişisel rekor içindir.'
      : 'Weekly league: Everyone plays the same 3 street and 2 aerial photos. Only the first completed five-photo run counts; replays improve your personal best.')
    : t('Her oyuncunun en yüksek 5 turluk skoru listelenir.');
  return <section className="street-card space-y-4 p-4 sm:p-5">
    <div className="flex items-start gap-3">
      <Trophy className="h-8 w-8 shrink-0 text-[#7a5200]"/>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-black">{t(mode==='street'?'Sokak Dedektifi':'Dron Dedektifi')} {t('Dünya Ligi')}</h2>
        <p className="mt-1 text-xs text-[#0b5a7d]">{leagueRule}</p>
      </div>
      <button type="button" onClick={()=>setReload(x=>x+1)} aria-label={t("Sıralamayı yenile")} className="street-round-button">
        <RefreshCw className={'h-4 w-4'+(loading?' animate-spin':'')}/>
      </button>
    </div>
    <div className="flex gap-2 rounded-xl border border-[#c3d0d2] bg-black/20 p-1">
      <button type="button" onClick={()=>setPeriod('weekly')} className={'flex-1 rounded-lg px-3 py-2 text-xs font-bold '+(period==='weekly'?'bg-[#e6edeb] text-[#16303f]':'text-[#0b5a7d]')}>{t('Bu hafta')}</button>
      <button type="button" onClick={()=>setPeriod('all')} className={'flex-1 rounded-lg px-3 py-2 text-xs font-bold '+(period==='all'?'bg-[#e6edeb] text-[#16303f]':'text-[#0b5a7d]')}>{t('Tüm zamanlar')}</button>
    </div>
    {me&&<div className="flex items-center gap-3 rounded-xl border border-[#9cc4d1] bg-[#dcedf2] p-3">
      <Award className="h-5 w-5 text-[#0b5a7d]"/>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-[#0b5a7d]">{t('Senin sıran')}</p>
        <p className="truncate text-sm font-bold">{playerName||t('Gezgin')}</p>
      </div>
      <strong className="text-lg text-[#7a5200]">{myIndex>=0?'#'+(myIndex+1):'—'}</strong>
    </div>}
    {loading?<p className="py-8 text-center text-sm text-[#0b5a7d]">{t('Sıralama yükleniyor...')}</p>:
      error?<p role="alert" className="rounded-xl border border-[#e0b53a] bg-[#fdf0c4] p-4 text-sm text-[#7a5200]">{error}</p>:
      visibleRows.length===0?<div className="py-8 text-center text-sm text-[#0b5a7d]"><Users className="mx-auto mb-2 h-8 w-8 text-[#7a5200]"/>{t('Bu ligde ilk puanı sen kaydedebilirsin!')}</div>:
      <div className="max-h-[52dvh] space-y-2 overflow-y-auto">
        {visibleRows.map((player,index)=><div key={player.player_id} className={'flex items-center gap-3 rounded-xl border p-3 '+(me===player.player_id?'border-[#9cc4d1] bg-[#dcedf2]':'border-[#c3d0d2] bg-[#e6edeb]')}>
          <span className={'w-8 shrink-0 text-center font-black '+(index===0?'text-[#7a5200]':'text-[#0b5a7d]')}>{index+1}.</span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{player.player_name}</span>
          <span className="shrink-0 text-sm font-black text-[#7a5200]">{player.score.toLocaleString(language)}</span>
          {player.player_id!==me&&<PlayerSafetyActions playerId={player.player_id} playerName={player.player_name} context={mode} onBlocked={()=>setBlocked(readBlockedPlayers())}/>}
        </div>)}
      </div>}
    <p className="text-center text-[12px] text-[#0b5a7d]">{t("Her pazartesi 00.00 UTC'de haftalık lig yenilenir. Para ödüllü resmî yarışmalar için anti-hile denetimi ayrıca gereklidir.")}</p>
    <button type="button" className="street-primary w-full" onClick={onBack}>{t('Oyuna dön')}</button>
  </section>;
}
