import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Maximize2, Minimize2, Minus, Plus, RefreshCcw, SkipForward } from 'lucide-react';
import type { StreetRound, PanoramaMedia } from '@/components/StreetPanorama';
import { useLanguage } from '@/lib/i18n';

/**
 * Lightweight, static photo player. Uses the already-published cube-face JPEGs
 * from the licensed Pannellum archive; does not download Pannellum or WebGL tiles.
 * Direction arrows change among ordinary square photos, not a 360° canvas.
 */
const FACES=['f','r','b','l'] as const;
const LABELS=['Ön','Sağ','Arka','Sol'];
export function streetPhotoUrl(media:PanoramaMedia, face:string, index=0):string {
  if(media.mode==='gallery')return media.images[index]?.url || '';
  if(media.mode==='equirectangular')return media.image;
  if(media.staticBase)return media.staticBase.replace(/\/+$/,'')+'/'+face+'.jpg';
  const template=media.config.fallbackPath ?? '/fallback/%s';
  const filename=template.replace('%s',face).replace(/^\/+/,'');
  const extension=media.config.extension.replace(/[^a-z0-9]/gi,'') || 'jpg';
  return media.base.replace(/\/+$/,'')+'/'+filename+'.'+extension;
}
export function warmStreetPhoto(round?:StreetRound):void {
  if(!round||typeof window==='undefined')return;
  const url=streetPhotoUrl(round.media,'f');
  if(!/^https:\/\//.test(url)&&!url.startsWith('/'))return;
  const preview=new Image();
  preview.decoding='async';
  preview.src=url;
}
export function StreetPhoto({
  round,onReady,onError,onSkip,
}:{
  round:StreetRound;
  onReady:()=>void;
  onError:(message:string)=>void;
  onSkip?:()=>void;
}) {
  const {t}=useLanguage();
  const [face,setFace]=useState(0);
  const gallery=round.media.mode==='gallery';
  const totalPhotos=round.media.mode==='gallery'?round.media.images.length:FACES.length;
  const [retry,setRetry]=useState(0);
  const [useRemoteFallback,setUseRemoteFallback]=useState(false);
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
  const [failure,setFailure]=useState('');
  const [fullscreen,setFullscreen]=useState(false);
  const [zoom,setZoom]=useState(1);
  const readyFired=useRef(false);
  const handlers=useRef({onReady,onError,onSkip});
  handlers.current={onReady,onError,onSkip};
  useEffect(()=>{
    if(!fullscreen)return;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setFullscreen(false);};
    window.addEventListener('keydown',onKey);
    return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',onKey);};
  },[fullscreen]);
  useEffect(()=>{
    readyFired.current=false;
    setFace(0);setState('loading');setFailure('');setFullscreen(false);setZoom(1);
    setUseRemoteFallback(false);
  },[round.id,round.media]);
  useEffect(()=>{
    if(state!=='loading')return;
    const timeout=setTimeout(()=>{
      setState('error');
      const msg=t('Fotoğraf açılamadı. Tekrar dene veya bu turu geç.');
      setFailure(msg);handlers.current.onError(msg);
    },12000);
    return()=>clearTimeout(timeout);
  },[round.id,face,retry,state]);

  const handleLoad=()=>{
    setState('ready');setFailure('');
    if(!readyFired.current){
      readyFired.current=true;
      handlers.current.onReady();
    }
  };
  const handleError=()=>{
    // The published same-origin four-angle JPEG can fail due to a stale CDN
    // edge. Before blocking a playable round, try its approved R2 fallback.
    if(round.media.mode==='multires'&&round.media.staticBase&&!useRemoteFallback){
      setUseRemoteFallback(true);setState('loading');
      return;
    }
    if(face!==0&&readyFired.current){
      setFace(0); // A secondary angle is optional; return to already-cached front photo.
      setState('loading');
      return;
    }
    const msg=t('Fotoğraf indirilemedi. Tekrar dene veya bu turu geç.');
    setFailure(msg);setState('error');handlers.current.onError(msg);
  };
  const changeFace=(delta:number)=>{
    if(state!=='ready')return;
    setFace(v=>(v+delta+totalPhotos)%totalPhotos);
    setZoom(1);
    setState('loading');
  };
  const openFace=(next:number)=>{
    if(state!=='ready'||next===face)return;
    setFace(next);setZoom(1);setState('loading');
  };
  // Swipe between angles; ignored while zoomed so panning never changes the photo.
  const swipe=useRef<{x:number;y:number}|null>(null);
  const endSwipe=(x:number,y:number)=>{
    const from=swipe.current;swipe.current=null;
    if(!from||zoom>1||totalPhotos<2)return;
    const dx=x-from.x,dy=y-from.y;
    if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(dy)*1.4)changeFace(dx<0?1:-1);
  };
  const media=round.media;
  const src=useRemoteFallback&&media.mode==='multires'
    ?streetPhotoUrl({...media,staticBase:undefined},FACES[face] || 'f',face)
    :streetPhotoUrl(media,FACES[face] || 'f',face);
  return (
    <div onPointerDown={e=>{if(e.isPrimary)swipe.current={x:e.clientX,y:e.clientY};}}
      onPointerUp={e=>{if(e.isPrimary)endSwipe(e.clientX,e.clientY);}}
      onPointerCancel={()=>{swipe.current=null;}} style={{touchAction:'pan-y'}}
      className={fullscreen
      ? 'fixed inset-0 z-[120] h-[100dvh] w-screen overflow-hidden bg-[#ffffff]'
      : 'relative h-full w-full overflow-hidden rounded-xl bg-[#ffffff]'}>
      {gallery&&!fullscreen&&state!=='error'&&(
        <div aria-hidden="true" className="absolute inset-0 scale-110 bg-cover bg-center opacity-60 blur-xl"
          style={{backgroundImage:'url("'+src+'")'}}/>
      )}
      {state!=='error'&&(
        <img key={round.id+'-'+face+'-'+retry+'-'+(useRemoteFallback?'remote':'local')} src={src} alt={t("Konumdan bir fotoğraf; çevreyi inceleyip haritada tahmin et.")}
          decoding="async" loading="eager" fetchPriority="high" draggable={false}
          className={fullscreen?'h-full w-full object-contain select-none transition-transform duration-150':'street-photo-in relative h-full w-full select-none '+(gallery?'object-contain':'object-cover')}
          style={fullscreen?{transform:'scale('+zoom+')'}:undefined}
          onLoad={handleLoad} onError={handleError}/>
      )}
      {state==='loading'&&<div role="status"
        className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-[#ffffff] px-4 py-2 text-xs font-bold text-[#16303f]">
        {t('Fotoğraf açılıyor...')}
      </div>}
      {state==='ready'&&(
        <button type="button" onClick={()=>{setFullscreen(v=>!v);setZoom(1);}}
          aria-label={t(fullscreen?'Tam ekrandan çık':'Fotoğrafı tam ekran göster')}
          className="absolute right-3 top-[max(12px,env(safe-area-inset-top))] z-30 rounded-full border border-[#c3d0d2] bg-[#ffffff] p-2.5 text-[#16303f]">
          {fullscreen?<Minimize2 className="h-5 w-5"/>:<Maximize2 className="h-5 w-5"/>}
        </button>
      )}
      {fullscreen&&state==='ready'&&(
        <div className="absolute bottom-[max(20px,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#c3d0d2] bg-[#ffffff] px-3 py-2 text-[#16303f]">
          <button type="button" aria-label={t("Uzaklaştır")} disabled={zoom<=1} onClick={()=>setZoom(v=>Math.max(1,Math.round((v-0.25)*100)/100))} className="p-2 disabled:opacity-40"><Minus className="h-5 w-5"/></button>
          <span className="min-w-[45px] text-center text-xs font-bold">{Math.round(zoom*100)}%</span>
          <button type="button" aria-label={t("Yakınlaştır")} disabled={zoom>=2.5} onClick={()=>setZoom(v=>Math.min(2.5,Math.round((v+0.25)*100)/100))} className="p-2 disabled:opacity-40"><Plus className="h-5 w-5"/></button>
        </div>
      )}
      {state==='ready'&&(round.media.mode==='multires'||(gallery&&totalPhotos>=2))&&(
        <>
          <button type="button" aria-label={t("Fotoğrafta sola bak")} onClick={()=>changeFace(-1)}
            className="absolute z-20 left-2 top-1/2 -translate-y-1/2 rounded-full border border-[#c3d0d2] bg-[#ffffff] p-2.5 text-[#16303f]">
            <ChevronLeft className="h-5 w-5"/>
          </button>
          <button type="button" aria-label={t("Fotoğrafta sağa bak")} onClick={()=>changeFace(1)}
            className="absolute z-20 right-2 top-1/2 -translate-y-1/2 rounded-full border border-[#c3d0d2] bg-[#ffffff] p-2.5 text-[#16303f]">
            <ChevronRight className="h-5 w-5"/>
          </button>
{fullscreen
            ? null
            : <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-center gap-2 bg-gradient-to-t from-[#0c222f] to-transparent px-3 pb-2.5 pt-9">
              {Array.from({length:totalPhotos},(_,i)=>(
                <button key={i} type="button" onClick={()=>openFace(i)} aria-pressed={i===face}
                  aria-label={gallery?`${t('Fotoğraf')} ${i+1}/${totalPhotos}`:`${t(LABELS[i])} ${t('görünüş')}`}
                  className={'h-11 w-11 overflow-hidden rounded-xl border-2 bg-[#ffffff] '+(i===face?'border-[#e39b8d]':'border-[#c3d0d2] opacity-75')}>
                  <img src={streetPhotoUrl(useRemoteFallback&&media.mode==='multires'?{...media,staticBase:undefined}:media,FACES[i]||'f',i)}
                    alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover"/>
                </button>
              ))}
            </div>}
        </>
      )}
      {state==='error'&&(
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#ffffff] p-5 text-center">
          <AlertCircle className="h-8 w-8 text-[#a8321f]"/>
          <p className="text-sm font-bold text-[#16303f]">{failure}</p>
          <button type="button" className="street-primary w-full max-w-[260px]"
            onClick={()=>{setRetry(x=>x+1);setFace(0);setState('loading');}}>
            <RefreshCcw className="h-4 w-4"/> {t('Tekrar dene')}
          </button>
          {onSkip&&<button type="button" className="street-secondary w-full max-w-[260px]"
            onClick={()=>handlers.current.onSkip?.()}>
            <SkipForward className="h-4 w-4"/> {t('Bu turu geç (0 puan)')}
          </button>}
        </div>
      )}
    </div>
  );
}
