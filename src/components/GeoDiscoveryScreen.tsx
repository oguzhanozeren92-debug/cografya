import { useEffect, useMemo, useState } from 'react';
import { geoArea, geoCentroid, geoDistance, geoEqualEarth, geoMercator, geoPath } from 'd3-geo';
import { feature, neighbors } from 'topojson-client';
import worldData from 'world-atlas/countries-110m.json';
import islandShapes from '@/data/islandShapes.json';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, LockKeyhole, Mountain, MapPin, Play, Sparkles, Trophy, RotateCcw } from 'lucide-react';
import { COUNTRY_DATA } from '@/data/countries';
import { BORDER_FOCUS, BORDER_SOURCE, ISLAND_COUNTRIES, NATURE_POINTS, NATURE_SOURCE, type NaturePoint } from '@/data/geoDiscoveryModes';
import { useLanguage, type Language } from '@/lib/i18n';
import { awardGeoStars, getGeoStars, type GeoAward, type GeoRewardLevel } from '@/lib/geoRewards';
import { GeoStarRow } from '@/components/GeoStarRow';
import { localizedCountryById } from '@/lib/countryLanguage';
import { getGeoDiscoveryNote } from '@/data/geoDiscoveryFacts';

export type GeoDiscoveryMode = 'nature'|'islands'|'borders';
type Level = 1|2|3;
type Option = {id:string; label:string;lat?:number;lon?:number};
type Round = {id:string;prompt:string;promptEn?:string;options:Option[];answer:string;region:string;source:string;target?:string;featureId?:string;level:Level};
type Shape = {id?:string|number;type:string;geometry:unknown;properties?:Record<string,unknown>};
const topo=worldData as unknown as {objects:{countries:{geometries:Array<{id?:string|number}>}}};
const allShapes=(feature(topo as never,topo.objects.countries as never) as unknown as {features:Shape[]}).features;
const ids=(x:unknown)=>String(x).padStart(3,'0');
const shapeById=new Map(allShapes.map(x=>[ids(x.id),x]));
const topology=neighbors(topo.objects.countries.geometries as never);
const adj=new Map(topo.objects.countries.geometries.map((g,i)=>[
  ids(g.id),new Set((topology[i]||[]).map(j=>ids(topo.objects.countries.geometries[j]?.id))),
] as const));
const worldProjection=geoEqualEarth().fitExtent([[15,12],[785,408]],{type:'Sphere'} as never);
const worldPath=geoPath(worldProjection);
const worldShape=worldPath({type:'FeatureCollection',features:allShapes} as never)||'';
const MODES:Record<GeoDiscoveryMode,{tr:string;en:string;subTr:string;subEn:string;icon:string}>={
 nature:{tr:'Doğa Dedektifi',en:'Nature Detective',subTr:'Dünyanın doğal harikalarını haritada bul.',subEn:'Find natural wonders on the world map.',icon:'🏞️'},
 islands:{tr:'Ada Avcısı',en:'Island Hunter',subTr:'Gerçek ülke sınırlarından üretilen ada siluetlerini tanı.',subEn:'Identify real island and archipelago country silhouettes.',icon:'🏝️'},
 borders:{tr:'Sınır Dedektifi',en:'Border Detective',subTr:'Harita verisinden hesaplanan komşulukları çöz.',subEn:'Solve land-border puzzles computed from real map topology.',icon:'🌐'},
};
const shuffle=<T,>(data:readonly T[])=>{
 const x=[...data];for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[x[i],x[j]]=[x[j],x[i]]}
 return x;
};
const nameOf=(id:string,lang:Language)=>localizedCountryById(id,lang)||COUNTRY_DATA[id]?.nameTr||id;
// Wrong answers must resemble the target. A lake vs a mountain is not a useful challenge.
// These sets only group existing verified points; they do not create new locations.
const NATURE_OPTION_PEERS=[
  ['nile','amazon','mississippi','danube','ganges','congo','yangtze','rhine','okavango','okavango-delta','puerto-princesa-river'],
  ['victoria','baikal','titicaca','malawi','atitlan','turkana','plitvice','ohrid','nakuru','uvs-nuur'],
  ['everest','fuji','kilimanjaro','aconcagua','roraima','mount-kenya'],
  ['ngorongoro','wulingyuan','tsingy','tassili','lena-pillars','danxiashan','uluru'],
  ['halong','socotra','jeju','surtsey','komodo','ningaloo','blue-hole','reef','aldabra','galapagos-islands'],
  ['sahara','namib','namib-sand-sea','uyuni','tassili','uluru','air-tenere','wadi-rum'],
  ['siankaan','kluane','manu','central-suriname','lorentz','garajonay','dja-reserve',
   'madeira-laurisilva','tongariro','sangay','banc-arguin','yellowstone','sundarbans-bangladesh','durmitor','te-wahipounamu'],
  ['iguazu','plitvice','blue-hole','reef','halong'],
] as const;
const naturePeerIds=(id:string)=>{
 const group=NATURE_OPTION_PEERS.find(g=>g.includes(id as never));
 return group?new Set<string>(group):new Set<string>([id]);
};
const outlineArea=(id:string)=>{
 const shape=shapeById.get(id);
 return shape?Math.max(0.000001,geoArea(shape as never)):0;
};
const closeOutlineAlternatives=<T extends {id:string}>(item:T,bank:readonly T[]):T[]=>{
 const base=outlineArea(item.id);
 const similar=bank.filter(x=>x.id!==item.id&&outlineArea(x.id)>0);
 return shuffle(similar).sort((a,b)=>
   Math.abs(Math.log(outlineArea(a.id)/base))-Math.abs(Math.log(outlineArea(b.id)/base))).slice(0,3);
};
const nearNonNeighbours=(target:string,non:readonly string[]):string[]=>{
 const shape=shapeById.get(target);
 if(!shape)return shuffle(non).slice(0,3);
 const home=geoCentroid(shape as never);
 return shuffle(non).sort((a,b)=>{
   const x=shapeById.get(a),y=shapeById.get(b);
   const da=x?geoDistance(home,geoCentroid(x as never)):Infinity;
   const db=y?geoDistance(home,geoCentroid(y as never)):Infinity;
   return da-db;
 }).slice(0,3);
};

function buildNature(level:Level):Round[]{
 const candidate=NATURE_POINTS.filter(x=>x.level===level);
 // Keep the played round at ten questions; the larger reviewed bank rotates on replay.
  return shuffle(candidate).slice(0,10).map(item=>{
  const peers=naturePeerIds(item.id);
  const distract=shuffle(NATURE_POINTS.filter(p=>p.id!==item.id&&peers.has(p.id))).slice(0,3);
  if(distract.length!==3)throw new Error('Natural-feature peer catalogue incomplete: '+item.id);
  return {id:item.id,prompt:item.clue,promptEn:item.clueEn,options:shuffle([item,...distract]).map(x=>({id:x.id,label:x.name,lat:x.lat,lon:x.lon})),
   answer:item.id,region:item.region,source:item.sourceUrl||NATURE_SOURCE,level};
 });
}
function buildIsland(level:Level,tr:boolean):Round[]{
 const bank=ISLAND_COUNTRIES.filter(x=>shapeById.has(x.id));
 const active=bank.filter(x=>x.level===level);
 return shuffle(active).map(item=>{
  const sameTier=bank.filter(x=>x.level===item.level);
  const other=closeOutlineAlternatives(item,sameTier);
  return {id:item.id,prompt:'Bu ülke veya takımadayı harita siluetinden tanıyabilir misin?',promptEn:'Can you recognize this island country or archipelago from its outline?',
   options:shuffle([item,...other]).map(c=>({id:c.id,label:tr?c.name:c.en})),
   answer:item.id,region:'Gerçek kara silueti · Natural Earth verisi',source:NATURE_SOURCE,featureId:item.id,level};
 });
}
function buildBorders(level:Level,language:Language):Round[]{
 const focus=BORDER_FOCUS.filter(id=>shapeById.has(id)&&COUNTRY_DATA[id]&&adj.get(id)?.size);
 const chunks=level===1?focus.slice(0,14):level===2?focus.slice(14,29):focus.slice(29);
 return shuffle(chunks).flatMap((target):Round[]=>{
  const links=[...(adj.get(target)||[])].filter(id=>COUNTRY_DATA[id]&&shapeById.has(id));
  const non=Object.keys(COUNTRY_DATA).filter(id=>id!==target&&
    shapeById.has(id)&&!adj.get(target)?.has(id));
  if(!links.length||non.length<3)return [];
  const wrongChoice=level===2&&links.length>=3;
  const nearby=nearNonNeighbours(target,non);
  const answer=wrongChoice?nearby[0]:shuffle(links)[0];
  const others=wrongChoice?shuffle(links).slice(0,3):nearby;
  if(others.length!==3)return [];
  return [{id:target,prompt:wrongChoice
    ?'Haritadaki ülkeyle hangisi kara sınırı paylaşmaz?'
    :'Haritada vurgulanan ülkeyle hangisi kara sınırı paylaşır?',
   promptEn:wrongChoice?'Which country does NOT share a land border with the highlighted country?'
    :'Which country shares a land border with the highlighted country?',
   options:shuffle([answer,...others]).map(id=>({id,label:nameOf(id,language)})),
   answer,region:nameOf(target,language),source:BORDER_SOURCE,featureId:target,level}];
 });
}
const storageKey='globriva_geo_new_games_v1';
function loadBest():Record<string,number>{try{return JSON.parse(localStorage.getItem(storageKey)||'{}')||{}}catch{return {}}}
const currentShapePath=(featureId?:string)=>{
 // Silüet sorusunda ayrıntılı (1:50m) kıyı çizgisi; dünya haritasında 110m yeterli.
 const obj=featureId?((islandShapes as Record<string,unknown>)[featureId]??shapeById.get(featureId)):undefined;
 if(!obj)return '';
 // Önce ülkeyi ortala: 180. meridyeni aşan ülkeler (Yeni Zelanda, Fiji) yoksa nokta kadar kalıyor.
 const p=geoMercator().rotate([-geoCentroid(obj as never)[0],0]).fitExtent([[90,30],[710,378]],obj as never);
 return geoPath(p)(obj as never)||'';
};
// Yakın noktaların harfleri üst üste binmesin; kayan harf gerçek yerine çizgiyle bağlanır.
const spreadMarkers=(points:[number,number][]):[number,number][]=>{
 const out=points.map(p=>[...p] as [number,number]),gap=86;
 for(let step=0;step<80;step++)for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){
   let dx=out[j][0]-out[i][0],dy=out[j][1]-out[i][1],d=Math.hypot(dx,dy);
   if(d>=gap)continue;
   if(d<1){dx=1;dy=0.3*(j-i);d=Math.hypot(dx,dy)}
   const push=(gap-d)/2+0.5;
   out[i]=[out[i][0]-dx/d*push,out[i][1]-dy/d*push];out[j]=[out[j][0]+dx/d*push,out[j][1]+dy/d*push];
   for(const k of [i,j])out[k]=[Math.min(755,Math.max(45,out[k][0])),Math.min(375,Math.max(45,out[k][1]))];
 }
 return out;
};
function WorldMap({round,onAnswer,picked}: {round:Round;onAnswer:(id:string)=>void;picked:string|null}){
 const isNature=round.options.every(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lon));
 const real=isNature?round.options.map(o=>worldProjection([o.lon!,o.lat!])||[0,0]) as [number,number][]:[];
 const shown=spreadMarkers(real);
 return <><div className="relative mt-4 overflow-hidden rounded-xl border border-[#9cc4d1] bg-[#ffffff] " style={{aspectRatio:'800 / 420'}}>
   <svg viewBox="0 0 800 420" role="img" aria-label="Natural Earth dünya haritası" className="absolute inset-0 h-full w-full">
     <defs><linearGradient id="geo-new-ocean" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#2f8fc4"/><stop offset="1" stopColor="#2f8fc4"/></linearGradient></defs>
     <rect x="0" y="0" width="800" height="420" fill="url(#geo-new-ocean)"/>
     <path d={worldShape} fill="#b9d99f" stroke="#5d7480" strokeWidth={0.55}/>
     {real.map((p,i)=>Math.hypot(p[0]-shown[i][0],p[1]-shown[i][1])>6&&<g key={i}><line x1={p[0]} y1={p[1]} x2={shown[i][0]} y2={shown[i][1]} stroke="#16303f" strokeWidth={3}/><circle cx={p[0]} cy={p[1]} r={7} fill="#f6c945" stroke="#16303f" strokeWidth={3}/></g>)}
     {round.featureId && !isNature && shapeById.get(round.featureId) && <path d={worldPath(shapeById.get(round.featureId) as never)||''} fill="#d8432f" stroke="#8c2415" strokeWidth={1.8}/>}
   </svg>
   {isNature&&round.options.map((opt,i)=>{
     const projected=shown[i];
     const chosen=picked!==null,cl=chosen?(opt.id===round.answer?'bg-[#0b6b4f] border-white text-white':opt.id===picked?'bg-[#a8321f] border-white text-white':'bg-[#8fa3ad] border-white text-white'):'bg-[#f6c945] border-[#c3d0d2] text-[#1d2930]';
     return <button key={opt.id} type="button" disabled={chosen} onClick={()=>onAnswer(opt.id)}
       aria-label={'Harita noktası '+String.fromCharCode(65+i)} style={{left:(projected[0]/800*100)+'%',top:(projected[1]/420*100)+'%'}}
       className={'absolute z-10 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 text-xs font-black  shadow-black/60 sm:h-10 sm:w-10 '+cl}>
       {String.fromCharCode(65+i)}</button>;
   })}
   </div>
   <p className="mb-4 mt-1 text-right text-[12px] text-[#16303f]">Natural Earth · 1:110m</p></>;
}
export function GeoDiscoveryScreen({mode,onClose,onGameComplete}:{
  mode:GeoDiscoveryMode;onClose:()=>void;onGameComplete?:()=>void;
}){
 const {language,t}=useLanguage();
 const tr=language==='tr';
 const config=MODES[mode];
 const [level,setLevel]=useState<Level|null>(null);
 const [run,setRun]=useState(0);
 const [index,setIndex]=useState(0);
 const [picked,setPicked]=useState<string|null>(null);
 const [infoOpen,setInfoOpen]=useState(false);
 const [infoRead,setInfoRead]=useState(false);
 const [score,setScore]=useState(0);
 const [finished,setFinished]=useState(false);
 const [best,setBest]=useState(loadBest);
 const [stageAward,setStageAward]=useState<GeoAward|null>(null);
 const stageName=(num:Level):GeoRewardLevel=>({1:'easy',2:'medium',3:'hard'} as const)[num];
 const rounds=useMemo(()=>!level?[]:mode==='nature'?buildNature(level):mode==='islands'?buildIsland(level,tr):buildBorders(level,language),[level,mode,run,language,tr]);
 const round=rounds[index];
 const correct=picked!==null&&picked===round?.answer;
 const key=mode+':'+level;
 const stageCount=(l:Level)=>mode==='nature'
   ?Math.min(10,NATURE_POINTS.filter(x=>x.level===l).length)
   :mode==='islands'
     ?ISLAND_COUNTRIES.filter(x=>x.level===l&&shapeById.has(x.id)).length
     :buildBorders(l,language).length;
 const hasUnlocked=(l:Level)=>l===1||getGeoStars(mode,stageName((l-1) as Level))>0;
 const start=(newLevel:Level)=>{
  // Eligibility is checked in the handler as well as the buttons, so
  // locked tiers cannot be entered through stale render state.
  if(!hasUnlocked(newLevel)||stageCount(newLevel)<5)return;
  setLevel(newLevel);setRun(x=>x+1);setIndex(0);setPicked(null);setScore(0);setFinished(false);setStageAward(null);setInfoOpen(false);setInfoRead(false);
 };
 const answer=(id:string)=>{
  if(picked!==null||!round)return;
  setPicked(id);setInfoOpen(false);setInfoRead(false);if(id===round.answer)setScore(n=>n+100);
 };
 const next=()=>{
  if(!round||!level)return;
  if(index+1<rounds.length){setIndex(n=>n+1);setPicked(null);setInfoOpen(false);setInfoRead(false);return}
  const finalScore=score;
  const updated={...best,[key]:Math.max(best[key]||0,finalScore)};
  setBest(updated);try{localStorage.setItem(storageKey,JSON.stringify(updated))}catch{}
  setStageAward(awardGeoStars(mode,stageName(level),Math.round(finalScore/100),rounds.length,true));
  setFinished(true);onGameComplete?.();
 };
 // Pause automatic progression whenever the player opens the learning card.
 useEffect(()=>{
  if(picked===null||infoOpen||finished||!round)return;
  const timer=window.setTimeout(()=>next(),infoRead?1700:4400);
  return ()=>window.clearTimeout(timer);
 },[picked,infoOpen,infoRead,index,finished,round,score,best,key]);
 const source=round?.source||NATURE_SOURCE;
 const learningNote = round ? getGeoDiscoveryNote(mode,round.answer,round.featureId,language) : null;
 return <div className={`gv-geo gv-geo-${mode} fixed inset-0 z-[100] overflow-y-auto overscroll-contain text-[#16303f]`} role="dialog" aria-modal="true" aria-label={t(config.tr)}>
  <div className="mx-auto min-h-[100dvh] w-full max-w-[650px] px-4 pb-[calc(28px+env(safe-area-inset-bottom))] pt-[calc(16px+env(safe-area-inset-top))] sm:px-6">
   <header className="gv-geo-top mb-5 flex items-center justify-between gap-3">
     <button type="button" onClick={()=>{if(level!==null){setLevel(null);setPicked(null);setInfoOpen(false)}else onClose()}} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] px-3 text-xs font-bold"><ArrowLeft size={16}/>{t('GERİ')}</button>
     <span className="text-sm font-black tracking-tight text-[#7a5200]">Glo<span className="text-[#16303f]">briva</span></span>
     <span className="rounded-full border border-[#e0b53a] bg-[#fdf0c4] px-3 py-2 text-[12px] font-black text-[#7a5200]">{t('YENİ KEŞİF')}</span>
   </header>
   <div className="gv-geo-title mb-4 flex items-center gap-3">
     <span className="grid h-14 w-14 place-items-center rounded-xl border border-[#e0b53a] bg-[#fdf0c4] text-3xl">{config.icon}</span>
     <div><p className="text-[12px] font-extrabold uppercase  text-[#7a5200]">ATLAS / {t('HARİTA OYUNU')}</p>
       <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t(config.tr)}</h1></div>
   </div>
   {!level?<><p className="mb-3 text-sm leading-6 text-[#0b5a7d]">{t(config.subTr)}</p>
      <section className="rounded-xl border border-[#e0b53a] bg-gradient-to-b from-[#ffffff] to-[#ffffff] px-4 py-5  sm:px-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-base font-black text-[#7a5200]">
            <Trophy size={19} aria-hidden="true"/>{t('AŞAMA YOLCULUĞU')}
          </h2>
          <span className="rounded-full border border-[#e0b53a] bg-[#fdf0c4] px-2.5 py-1 text-[12px] font-extrabold text-[#7a5200]">
            {[1,2,3].reduce((sum,l)=>sum+getGeoStars(mode,stageName(l as Level)),0)} / 9 ★
          </span>
        </div>
        <p className="mt-2 mb-5 text-[12px] leading-5 text-[#0b5a7d]">
          {t('En az %70 doğru cevapla yıldız kazan ve sonraki aşamanın kilidini aç. %80 iki, %90 üç yıldız getirir.')}
        </p>
        <div className="flex flex-col">
          {([1,2,3] as const).map((l,position)=>{
            const available=stageCount(l);
            const stars=getGeoStars(mode,stageName(l));
            const locked=!hasUnlocked(l);
            const unavailable=available<5;
            const disabled=locked||unavailable;
            const maxScore=Math.max(0,best[mode+':'+l]||0);
            const bestPct=available>0?Math.min(100,Math.round(maxScore/(available*100)*100)):0;
            const title=(['',t('Kolay'),t('Orta'),t('Zor')])[l];
            return <div key={l}>
              {position>0&&<div aria-hidden="true" className={'ml-[31px] h-5 w-[2px] '+(locked?'bg-[#e6edeb]':'bg-[#f6c945]')}/>}
              <button type="button" disabled={disabled} onClick={()=>start(l)}
                aria-label={title+' · '+(locked?(t('Kilitli')):unavailable?(t('Veri hazırlanıyor')):(t('Oyna')))}
                className={'group flex min-h-[119px] w-full items-center gap-3 rounded-xl border px-3 py-3.5 text-left transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e0b53a] sm:px-4 '+(disabled?'cursor-not-allowed border-[#c3d0d2] bg-[#ffffff] text-[#0b5a7d]':'border-[#e0b53a] bg-gradient-to-r from-[#ffffff] via-[#ffffff] to-[#ffffff] text-[#16303f]  active:scale-[.985]')}>
                <span className={'grid h-[57px] w-[57px] shrink-0 place-items-center rounded-xl border text-[23px] font-black tabular-nums '+(disabled?'border-[#c3d0d2] bg-[#e6edeb] text-[#0b5a7d]':stars?'border-[#e0b53a] bg-[#fdf0c4] text-[#7a5200]':'border-[#9cc4d1] bg-[#dcedf2] text-[#16303f]')}>
                  {locked?<LockKeyhole size={24}/>:stars?<CheckCircle2 size={28}/>:l.toString().padStart(2,'0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <strong className="text-base font-black tracking-tight">{title}</strong>
                    {stars>0&&<span className="rounded-full bg-[#d9ecdd] px-2 py-0.5 text-[12px] font-black text-[#0b6b4f]">{t('GEÇİLDİ')}</span>}
                    {locked&&<span className="rounded-full bg-[#e6edeb] px-2 py-0.5 text-[12px] font-black text-[#0b5a7d]">{t('KİLİTLİ')}</span>}
                  </span>
                  <span className="mt-1 block text-[12px] font-semibold text-[#0b5a7d]">
                    {locked?(t('Önce önceki aşamayı %70 ile geç.'))
                      :unavailable?(t('Bu aşama için yeterli soru yok.'))
                      :available+' '+(t('soru'))+' · '+(stars?(tr?'En iyi %':'Best ')+(bestPct||70)+(tr?'':'%'):(t('Oynanmaya hazır')))}
                  </span>
                  <span className="mt-1 flex items-center gap-2"><GeoStarRow count={stars}/></span>
                  {!disabled&&<span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-black/25"><span className="block h-full rounded-full bg-[#f6c945] transition-[width]" style={{width:bestPct+'%'}}/></span>}
                </span>
                <span aria-hidden="true" className={'grid h-9 w-9 shrink-0 place-items-center rounded-full '+(disabled?'bg-[#e6edeb] text-[#44596a]':'bg-[#f6c945] text-[#18364c]')}>
                  {disabled?<LockKeyhole size={16}/>:<Play size={17} fill="currentColor"/>}
                </span>
              </button>
            </div>;
          })}
        </div>
      </section>
      <p className="mt-5 text-xs leading-5 text-[#0b5a7d]">{t('Kazanılan yıldızlar Başarılar sekmesine eklenir; tekrar oynarken en yüksek yıldızın silinmez. Harita kaynağı her soruda gösterilir.')}</p>
      <a href={NATURE_SOURCE} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-bold text-[#0b5a7d] underline">Natural Earth · Public Domain</a>
     </>:finished?<section className="rounded-xl border border-[#e0b53a] bg-gradient-to-br from-[#ffffff] to-[#ffffff] p-7 text-center">
       <Trophy className="mx-auto mb-3 h-12 w-12 text-[#7a5200]"/>
       <h2 className="text-2xl font-black">{t('Tur tamamlandı!')}</h2>
       <p className="mt-4 text-4xl font-black text-[#7a5200]">{score} / {rounds.length*100}</p>
       <p className="mt-2 text-xs text-[#0b5a7d]">{t('En iyi')}: {best[key]||0}</p>
        <div className="mt-4 rounded-xl border border-[#e0b53a] bg-[#ffffff] p-4" aria-live="polite">
          <div className="text-[12px] font-black uppercase  text-[#7a5200]">{t('KEŞİF YILDIZLARI')}</div>
          <div className="mt-2"><GeoStarRow large animated={Boolean(stageAward?.gained)} count={stageAward?.current ?? getGeoStars(mode,stageName(level))}/></div>
          <p className="mt-2 text-xs text-[#0b5a7d]">{stageAward?.gained ? (tr?'+ '+stageAward.gained+' yeni yıldız kazandın!':'+ '+stageAward.gained+' new stars earned!') : (t('En iyi yıldızların korunur · %70/%80/%90'))}</p>
          {stageAward?.newBadges.map(b=><div key={b.id} className="mt-2 rounded-lg bg-[#fdf0c4] px-2 py-2 text-xs font-bold text-[#7a5200]">{b.icon} {t('Yeni rozet:')+' '}{t(b.tr)}</div>)}
        </div>
       <p className="mt-4 text-sm font-bold text-[#7a5200]">
         {(stageAward?.current??0)>0
           ?(level<3?(t('✓ Sonraki aşama açıldı!')):(t('✓ Üç aşamalı keşif tamamlandı!')))
           :(t('Sonraki aşamanın açılması için en az %70 başarı gerekiyor.'))}
       </p>
       {level<3&&(stageAward?.current??0)>0&&stageCount((level+1) as Level)>=5&&
         <button type="button" onClick={()=>start((level+1) as Level)}
           className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#e0b53a] bg-gradient-to-r from-[#f6c945] to-[#f6c945] px-3 font-black text-[#18334a] ">
           {t('Sıradaki aşamaya geç')} <ArrowRight size={17}/>
         </button>}
       <button type="button" onClick={()=>start(level)} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#f6c945] font-black text-[#132438]"><RotateCcw size={16}/>{t('Yeniden oyna')}</button>
       <button type="button" onClick={()=>setLevel(null)} className="mt-3 min-h-12 w-full rounded-xl border border-[#c3d0d2] bg-[#e6edeb] font-bold">{t('Seviye seç')}</button>
      </section>:round?<section>
       <div className="flex items-center justify-between gap-3 text-xs font-bold text-[#0b5a7d]"><span>{(['',t('Kolay'),t('Orta'),t('Zor')])[level]} · {index+1}/{rounds.length}</span><span>{score} {t('puan')}</span></div>
       <div className="my-3 h-1.5 overflow-hidden rounded-full bg-[#e6edeb]"><div className="h-full rounded-full bg-[#f6c945]" style={{width:(index/rounds.length*100)+'%'}}/></div>
       <h2 className="my-4 text-lg font-black leading-7">{tr?round.prompt:(round.promptEn||round.prompt)}</h2>
       {mode==='islands'?<div className="relative my-4 h-[230px] overflow-hidden rounded-xl border border-[#7fb4c2] bg-[#2f8fc4] sm:h-[300px]">
         <svg viewBox="0 0 800 420" className="h-full w-full" role="img" aria-label="Natural Earth gerçek ülke silueti">
           <path d={currentShapePath(round.featureId)} fill="#f7d774" stroke="#7a5200" strokeWidth={2}/>
         </svg><span className="absolute bottom-2 left-3 text-[12px] font-bold text-white">Natural Earth · 50m</span></div>
         :<WorldMap round={round} onAnswer={answer} picked={picked}/>}
       {mode==='nature'&&<p className="mb-3 text-center text-[12px] font-bold text-[#0b5a7d]">{t('Haritadaki A–D noktalarından birine dokun.')}</p>}
       {mode!=='nature'&&<div className="grid grid-cols-1 gap-2">{round.options.map(opt=>{
         const check=picked!==null,good=check&&opt.id===round.answer,bad=check&&opt.id===picked&&opt.id!==round.answer;
         return <button key={opt.id} type="button" disabled={check} onClick={()=>answer(opt.id)}
           className={'min-h-12 rounded-xl border px-4 py-3 text-left text-sm font-extrabold '+(good?'border-[#0b6b4f] bg-[#0b6b4f] text-white':bad?'border-[#a8321f] bg-[#a8321f] text-white':'border-[#9fb3ba] bg-white text-[#16303f]')}>
           {opt.label}</button>;
       })}</div>}
       {picked!==null&&<div className={'mt-4 rounded-xl border p-4 '+(correct?'border-[#7fb99a] bg-[#d9ecdd]':'border-[#e39b8d] bg-[#fae0da]')}>
         <p className="font-black">{correct?(t('✓ Doğru cevap!')):(t('✕ Bu kez olmadı'))}</p>
         <p className="mt-1 text-sm text-[#0b5a7d]">{mode==='nature'?round.options.find(o=>o.id===round.answer)?.label:mode==='islands'?round.options.find(o=>o.id===round.answer)?.label:round.region+' · '+round.options.find(o=>o.id===round.answer)?.label}</p>
         <a href={source} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-bold text-[#0b5a7d] underline">{mode==='nature'?t('Bilgi kaynağı'):t('Harita verisinin kaynağı')} ↗</a>
         <button type="button" onClick={()=>{setInfoOpen(true);setInfoRead(true)}} aria-haspopup="dialog" className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-[#9cc4d1] bg-[#dcedf2] px-4 text-sm font-black text-[#0b5a7d]"><span className="text-lg" aria-hidden="true">ⓘ</span>{t('Doğru cevap hakkında bilgi')}</button>
         <p className="mt-2 text-[12px] text-[#0b5a7d]">{t('Birazdan otomatik devam edecek.')}</p>
       </div>}
       <p className="mt-5 text-[12px] leading-4 text-[#0b5a7d]">{t('Kara sınırları 1:110m genel veri setinden hesaplanır; ihtilaflı sınırlar ve küçük adalar farklı haritalarda değişebilir.')}</p>
      </section>:<div className="rounded-xl border border-[#e0b53a] bg-[#e6edeb] p-6 text-sm text-[#0b5a7d]">
       {t('Bu zorluk için yeterli doğrulanmış veri bulunamadı.')}
       <button onClick={()=>setLevel(null)} className="mt-4 block rounded-xl bg-[#f6c945] px-4 py-2 font-black text-[#102638]">{t('Seviye seç')}</button>
      </div>}
   </div>
 {picked!==null && infoOpen && round && <div className="fixed inset-0 z-[150] flex items-center justify-center gv-mask p-4 " onClick={()=>setInfoOpen(false)} role="presentation">
     <section role="dialog" aria-modal="true" aria-labelledby="geoFactTitle" onClick={e=>e.stopPropagation()} className="max-h-[calc(100dvh-90px)] w-full max-w-md overflow-y-auto rounded-xl border border-[#e0b53a] bg-gradient-to-b from-[#ffffff] to-[#ffffff] p-5 ">
       <div className="mb-3 flex items-center justify-between gap-3"><span className="text-xs font-black uppercase tracking-wider text-[#7a5200]">{t('✦ KEŞİF NOTU')}</span><button autoFocus type="button" aria-label={t('Kapat')} onClick={()=>setInfoOpen(false)} className="grid h-10 w-10 place-items-center rounded-full border border-[#c3d0d2] bg-[#e6edeb] text-xl">×</button></div>
       <h3 id="geoFactTitle" className="text-xl font-black">{round.options.find(o=>o.id===round.answer)?.label}</h3>
       <p className="mt-1 text-[12px] font-bold tracking-wide text-[#0b5a7d]">
         {mode==='borders'
           ? (t('SINIRIN ÖTESİNDE'))
           : mode==='islands'
             ? (t('ADANIN HİKÂYESİ'))
             : (t('DOĞANIN SIRRI'))}
       </p>
       {learningNote
         ? <p className="mt-4 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] p-4 text-sm leading-[1.65] text-[#16303f]">{learningNote.text}</p>
         : <p className="mt-4 text-sm leading-6 text-[#0b5a7d]">{t('Bu konu için doğrulanmış ek bilgi henüz eklenmedi.')}</p>}
       {mode==='borders'&&<p className="mt-3 text-xs text-[#0b5a7d]">{t('Haritadaki ülke: ')}{round.region}</p>}
       {mode==='islands'&&COUNTRY_DATA[round.answer]&&<p className="mt-3 text-xs text-[#0b5a7d]">{t('Başkent: ')}{COUNTRY_DATA[round.answer].capitalTr}</p>}
       {mode==='nature'&&<p className="mt-3 text-xs text-[#0b5a7d]">{t('Bölge: ')}{round.region}</p>}
       <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
         {learningNote?.sourceUrl && <a href={learningNote.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-[#7a5200] underline underline-offset-2">{t('Bilgi kaynağını incele')}</a>}
         <a href={source} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0b5a7d] underline underline-offset-2">{mode==='nature'?t('Bilgi kaynağı'):t('Harita verisi · Natural Earth')}</a>
       </div>
     </section>
   </div>}
 </div>;
}
