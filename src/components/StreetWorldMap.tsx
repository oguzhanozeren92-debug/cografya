import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { geoContains, geoInterpolate, geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import world from 'world-atlas/countries-50m.json';
import type { Coordinates } from '@/lib/streetLocations';
import { useLanguage } from '@/lib/i18n';
import { localizedCountryById } from '@/lib/countryLanguage';
import { streetRegionLabel } from '@/lib/streetHintLocale';
import { COUNTRY_DATA } from '@/data/countries';

type Shape = {id?:string|number;geometry:unknown;type:string;properties?:{name?:string}};
type View = {scale:number;cx:number;cy:number};
/**
 * World space: Web-Mercator, 1000 units wide, latitudes 82°N – 58°S.
 * public/world-satellite.webp (NASA Blue Marble, public domain) is pre-warped to exactly this
 * box, so the picture, the borders and the tapped coordinates always line up.
 */
const W=1000,NORTH=82,SOUTH=-58,MAX_ZOOM=40;
const mercatorY=(lat:number)=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360));
const K=W/(2*Math.PI),TOP=mercatorY(NORTH)*K,H=TOP-mercatorY(SOUTH)*K;
const projection=geoMercator().scale(K).translate([W/2,TOP]);
const worldPath=geoPath(projection);
const topology=world as unknown as {objects:{countries:unknown}};
const countries=(feature(topology as never,topology.objects.countries as never) as unknown as {features:Shape[]}).features;
const position=(p:Coordinates)=>projection([p.lng,p.lat]) as [number,number]|null;

type Area={id:string;name:string;path:Path2D;box:[number,number,number,number];x:number;y:number;shape:Shape};
let areaCache:Area[]|null=null;
/** Built on first use: Path2D does not exist outside the browser. */
function areas():Area[]{
  areaCache??=countries.flatMap(shape=>{
    const d=String(shape.id)==='010'?null:worldPath(shape as never);
    if(!d)return [];
    const [[x0,y0],[x1,y1]]=worldPath.bounds(shape as never);
    // Label the largest polygon, so France is not labelled in the Atlantic.
    const geometry=shape.geometry as {type:string;coordinates:unknown[]};
    let main:unknown=shape;
    if(geometry.type==='MultiPolygon'){
      const parts=geometry.coordinates.map(coordinates=>({type:'Polygon',coordinates}));
      main=parts.reduce((a,b)=>worldPath.area(b as never)>worldPath.area(a as never)?b:a);
    }
    const [x,y]=worldPath.centroid(main as never);
    return [{id:String(shape.id??'').padStart(3,'0'),name:shape.properties?.name??'',path:new Path2D(d),
      box:[x0,y0,x1,y1] as [number,number,number,number],x,y,shape}];
  });
  return areaCache;
}
function areaAt(point:Coordinates):Area|undefined{
  const xy=position(point);
  if(!xy)return undefined;
  return areas().find(a=>xy[0]>=a.box[0]&&xy[0]<=a.box[2]&&xy[1]>=a.box[1]&&xy[1]<=a.box[3]&&
    geoContains(a.shape as never,[point.lng,point.lat]));
}
let satellite:HTMLImageElement|null=null;
function loadSatellite(done:()=>void){
  if(!satellite){
    satellite=new Image();satellite.decoding='async';satellite.src='/world-satellite.webp';
  }
  if(satellite.complete&&satellite.naturalWidth)done();
  else satellite.addEventListener('load',done,{once:true});
}
// UN M49 continents: names come from the device locale, no extra translations needed.
const REGIONS=[
  {code:'150',lat:51,lng:14,zoom:3.6},{code:'142',lat:33,lng:88,zoom:1.9},
  {code:'002',lat:3,lng:19,zoom:2.1},{code:'003',lat:45,lng:-98,zoom:2},
  {code:'005',lat:-22,lng:-60,zoom:2.1},{code:'009',lat:-24,lng:145,zoom:2.8},
] as const;
const COUNTRY_NUMERIC_IDS: Record<string,number> = {
  'Kamboçya':116, 'Gürcistan':268, 'Fransa':250, 'Almanya':276,
  'Brezilya':76, 'Hindistan':356, 'İspanya':724, 'Avusturya':40,
  'Meksika':484, 'Japonya':392, 'Arjantin':32, 'Slovenya':705,
  'Ermenistan':51, 'Kanada':124, 'Letonya':428, 'Estonya':233,
  'Avustralya':36, 'Birleşik Krallık':826,
  'İtalya':380, 'İrlanda':372, 'Kazakistan':398, 'Endonezya':360, 'Peru':604,
  'İzlanda':352, 'Danimarka':208, 'Finlandiya':246,
};
/** Feedback only: score is always computed from distance on the server. */
export function guessedCorrectCountry(guess:Coordinates|null,country:string):boolean|null {
  if(!guess)return null;
  const id=COUNTRY_NUMERIC_IDS[country];
  if(!id)return null;
  const polygon=countries.find(feature=>Number(feature.id)===id);
  if(!polygon)return null;
  return geoContains(polygon as never,[guess.lng,guess.lat]);
}



export function StreetWorldMap({
  guess,actual,onGuess,locked,
}:{
  guess:Coordinates|null;actual?:Coordinates|null;
  onGuess:(point:Coordinates)=>void;locked?:boolean;
}) {
  const {t,language}=useLanguage();
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const size=useRef({w:0,h:0,dpr:1});
  const view=useRef<View>({scale:0,cx:W/2,cy:H/2});
  const frame=useRef(0);
  const flight=useRef(0);
  const touches=useRef(new Map<number,{x:number;y:number}>());
  const drag=useRef<{x:number;y:number;cx:number;cy:number;moved:boolean}|null>(null);
  const pinch=useRef<{distance:number;scale:number;anchorX:number;anchorY:number}|null>(null);
  const pinchUsed=useRef(false);
  const [zoomLevel,setZoomLevel]=useState(1);
  const props=useRef({guess,actual,language});
  props.current={guess,actual,language};

  // Zoom 1 fills the frame without distortion; zooming out further shows the whole world.
  const coverScale=()=>Math.max(size.current.w/W,size.current.h/H);
  const fitScale=()=>Math.min(size.current.w/W,size.current.h/H);

  const draw=useCallback(()=>{
    frame.current=0;
    const canvas=canvasRef.current,ctx=canvas?.getContext('2d');
    const {w,h,dpr}=size.current,{scale,cx,cy}=view.current;
    if(!canvas||!ctx||!w||!scale)return;
    const {guess,actual,language}=props.current;
    const left=cx-w/2/scale,top=cy-h/2/scale,right=left+w/scale,bottom=top+h/scale;
    const zoom=scale/Math.max(w/W,h/H);
    const toWorld=()=>ctx.setTransform(scale*dpr,0,0,scale*dpr,-left*scale*dpr,-top*scale*dpr);
    const toScreen=()=>ctx.setTransform(dpr,0,0,dpr,0,0);
    toScreen();
    const sea=ctx.createLinearGradient(0,0,0,h);
    sea.addColorStop(0,'#0f3b6b');sea.addColorStop(1,'#08264d');
    ctx.fillStyle=sea;ctx.fillRect(0,0,w,h);
    toWorld();
    const ready=!!satellite?.naturalWidth;
    if(ready){
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(satellite!,0,0,W,H);
    }
    ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
    const visible=areas().filter(a=>a.box[2]>=left&&a.box[0]<=right&&a.box[3]>=top&&a.box[1]<=bottom);
    // Deep zoom: a soft land tint keeps countries crisp when the photo runs out of pixels.
    const tint=ready?Math.min(.62,Math.max(0,(zoom-6)/16)):1;
    if(tint>0){
      ctx.fillStyle=`rgba(94,138,92,${tint})`;
      for(const a of visible)ctx.fill(a.path);
    }
    const chosen=guess?areaAt(guess):undefined,correct=actual?areaAt(actual):undefined;
    const glow=(area:Area,fill:string,stroke:string)=>{
      ctx.fillStyle=fill;ctx.fill(area.path);
      ctx.strokeStyle=stroke;ctx.lineWidth=2.4/scale;ctx.stroke(area.path);
    };
    ctx.lineJoin='round';
    ctx.strokeStyle=`rgba(255,255,255,${Math.min(.85,.38+zoom*.06)})`;
    ctx.lineWidth=Math.min(1.5,.55+zoom*.08)/scale;
    for(const a of visible)ctx.stroke(a.path);
    if(chosen&&chosen!==correct)glow(chosen,'rgba(255,150,110,.34)','#ffb08a');
    if(correct)glow(correct,'rgba(67,225,169,.36)','#7bf2c6');
    if(guess&&actual){
      const from=[guess.lng,guess.lat] as [number,number],to=[actual.lng,actual.lat] as [number,number];
      const step=geoInterpolate(from,to);
      ctx.beginPath();
      worldPath.context(ctx)({type:'LineString',coordinates:Array.from({length:61},(_,i)=>step(i/60))} as never);
      worldPath.context(null);
      ctx.strokeStyle='rgba(7,20,38,.55)';ctx.lineWidth=5/scale;ctx.stroke();
      ctx.setLineDash([8/scale,6/scale]);ctx.strokeStyle='#ffe08a';ctx.lineWidth=2.6/scale;ctx.stroke();
      ctx.setLineDash([]);
    }
    if(top<0||bottom>H){
      // Whole-world view: melt the picture's polar edges into the sea around it.
      for(const [edge,inner,color] of [[0,34,'15,59,107'],[H,H-34,'8,38,77']] as const){
        const fade=ctx.createLinearGradient(0,edge,0,inner);
        fade.addColorStop(0,`rgba(${color},1)`);fade.addColorStop(1,`rgba(${color},0)`);
        ctx.fillStyle=fade;ctx.fillRect(0,Math.min(edge,inner),W,34);
      }
    }
    ctx.restore();
    toScreen();
    const screen=(x:number,y:number):[number,number]=>[(x-left)*scale,(y-top)*scale];
    // Country names appear once there is room for them.
    if(zoom>=2.4){
      const taken:Array<[number,number,number,number]>=[];
      ctx.font='800 11.5px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=3;ctx.strokeStyle='rgba(6,22,42,.82)';ctx.fillStyle='#fff';
      const bySize=[...visible].sort((a,b)=>(b.box[2]-b.box[0])*(b.box[3]-b.box[1])-(a.box[2]-a.box[0])*(a.box[3]-a.box[1]));
      for(const a of bySize){
        const [x,y]=screen(a.x,a.y);
        if(x<8||x>w-8||y<8||y>h-8)continue;
        const name=COUNTRY_DATA[a.id]?localizedCountryById(a.id,language):a.name;
        const half=ctx.measureText(name).width/2+3;
        if((a.box[2]-a.box[0])*scale<half*1.25)continue;
        if(taken.some(b=>x-half<b[2]&&x+half>b[0]&&y-8<b[3]&&y+8>b[1]))continue;
        taken.push([x-half,y-8,x+half,y+8]);
        ctx.strokeText(name,x,y);ctx.fillText(name,x,y);
      }
    }
    const pin=(point:Coordinates,color:string)=>{
      const xy=position(point);
      if(!xy)return;
      const [x,y]=screen(xy[0],xy[1]);
      ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(x,y+1,7,3,0,0,Math.PI*2);ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.bezierCurveTo(x-4,y-9,x-12,y-14,x-12,y-23);
      ctx.arc(x,y-23,12,Math.PI,0);
      ctx.bezierCurveTo(x+12,y-14,x+4,y-9,x,y);
      ctx.fillStyle=color;ctx.fill();ctx.lineWidth=2.2;ctx.strokeStyle='#fff';ctx.stroke();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y-23,4.4,0,Math.PI*2);ctx.fill();
    };
    if(guess)pin(guess,'#f56b52');
    if(actual)pin(actual,'#12b981');
  },[]);
  const redraw=useCallback(()=>{if(!frame.current)frame.current=requestAnimationFrame(draw);},[draw]);

  const place=useCallback((scale:number,cx:number,cy:number)=>{
    const {w,h}=size.current;
    if(!w)return;
    const cover=coverScale();
    const next=Math.max(fitScale(),Math.min(cover*MAX_ZOOM,scale));
    const halfW=w/2/next,halfH=h/2/next;
    view.current={scale:next,
      cx:halfW*2>=W?W/2:Math.max(halfW,Math.min(W-halfW,cx)),
      cy:halfH*2>=H?H/2:Math.max(halfH,Math.min(H-halfH,cy))};
    setZoomLevel(Math.round(next/cover*10)/10);
    redraw();
  },[redraw]);
  const fly=useCallback((scale:number,cx:number,cy:number)=>{
    cancelAnimationFrame(flight.current);
    const from={...view.current};
    if(window.matchMedia?.('(prefers-reduced-motion:reduce)').matches){place(scale,cx,cy);return;}
    const begin=performance.now();
    const tick=(now:number)=>{
      const p=Math.min(1,Math.max(0,(now-begin)/520)),e=1-Math.pow(1-p,3);
      place(from.scale*Math.pow(scale/from.scale,e),from.cx+(cx-from.cx)*e,from.cy+(cy-from.cy)*e);
      if(p<1)flight.current=requestAnimationFrame(tick);
    };
    flight.current=requestAnimationFrame(tick);
  },[place]);
  const home=useCallback((animated:boolean)=>{
    const {w,h}=size.current,{guess,actual}=props.current;
    const a=guess&&position(guess),b=actual&&position(actual);
    let scale=coverScale(),cx=W*.53,cy=H*.52;
    if(a&&b){
      // Result: frame both pins, with room for the pin heads and the legend.
      scale=Math.min(coverScale()*9,(w-96)/Math.max(1,Math.abs(a[0]-b[0])),(h-150)/Math.max(1,Math.abs(a[1]-b[1])));
      cx=(a[0]+b[0])/2;cy=(a[1]+b[1])/2;
    }
    (animated?fly:place)(scale,cx,cy);
  },[fly,place]);

  useEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    const resize=()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const first=!size.current.w,dpr=Math.min(2,window.devicePixelRatio||1),before=first?1:coverScale();
      size.current={w,h,dpr};
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
      if(first)home(false);
      else place(view.current.scale/before*coverScale(),view.current.cx,view.current.cy);
      draw();
    };
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);resize();loadSatellite(redraw);
    // React attaches wheel passively; zooming must stop the page from scrolling.
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();cancelAnimationFrame(flight.current);
      const rect=canvas.getBoundingClientRect(),v=view.current;
      const dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2;
      const scale=Math.max(fitScale(),Math.min(coverScale()*MAX_ZOOM,v.scale*Math.exp(-e.deltaY*.002)));
      place(scale,v.cx+dx/v.scale-dx/scale,v.cy+dy/v.scale-dy/scale);
    };
    canvas.addEventListener('wheel',wheel,{passive:false});
    return()=>{
      observer.disconnect();canvas.removeEventListener('wheel',wheel);
      cancelAnimationFrame(frame.current);cancelAnimationFrame(flight.current);frame.current=0;
    };
  },[draw,home,place,redraw]);
  useEffect(()=>{redraw();},[guess?.lat,guess?.lng,language,redraw]);
  useEffect(()=>{if(actual&&size.current.w)home(true);},[actual?.lat,actual?.lng,home]);

  const zoomBy=(factor:number)=>{const v=view.current;fly(v.scale*factor,v.cx,v.cy);};
  const startPinch=(rect:DOMRect)=>{
    const [a,b]=[...touches.current.values()];
    if(!a||!b)return;
    const v=view.current;
    const dx=(a.x+b.x)/2-rect.left-rect.width/2,dy=(a.y+b.y)/2-rect.top-rect.height/2;
    pinch.current={distance:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y)),scale:v.scale,
      anchorX:v.cx+dx/v.scale,anchorY:v.cy+dy/v.scale};
    pinchUsed.current=true;drag.current=null;
  };
  const down=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    cancelAnimationFrame(flight.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.current.size===1){
      drag.current={x:e.clientX,y:e.clientY,cx:view.current.cx,cy:view.current.cy,moved:false};
      pinchUsed.current=false;
    }else if(touches.current.size===2)startPinch(e.currentTarget.getBoundingClientRect());
  };
  const move=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(!touches.current.has(e.pointerId))return;
    touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.current.size>=2){
      const rect=e.currentTarget.getBoundingClientRect();
      if(!pinch.current)startPinch(rect);
      const p=pinch.current,[a,b]=[...touches.current.values()];
      if(!p||!a||!b)return;
      const scale=Math.max(fitScale(),Math.min(coverScale()*MAX_ZOOM,p.scale*Math.hypot(a.x-b.x,a.y-b.y)/p.distance));
      place(scale,p.anchorX-((a.x+b.x)/2-rect.left-rect.width/2)/scale,
        p.anchorY-((a.y+b.y)/2-rect.top-rect.height/2)/scale);
      return;
    }
    const p=drag.current;
    if(!p||pinchUsed.current)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(Math.abs(dx)+Math.abs(dy)>7)p.moved=true;
    if(p.moved)place(view.current.scale,p.cx-dx/view.current.scale,p.cy-dy/view.current.scale);
  };
  const up=(e:PointerEvent<HTMLCanvasElement>)=>{
    const tap=touches.current.has(e.pointerId)&&touches.current.size===1&&!pinchUsed.current&&!!drag.current&&!drag.current.moved;
    touches.current.delete(e.pointerId);
    drag.current=null;pinch.current=null;
    if(touches.current.size===0)pinchUsed.current=false;
    if(!tap||locked)return;
    const rect=e.currentTarget.getBoundingClientRect(),v=view.current;
    const point=projection.invert?.([v.cx+(e.clientX-rect.left-rect.width/2)/v.scale,
      v.cy+(e.clientY-rect.top-rect.height/2)/v.scale]);
    if(!point||!Number.isFinite(point[0])||!Number.isFinite(point[1]))return;
    onGuess({lng:Math.max(-180,Math.min(180,point[0])),lat:Math.max(-85,Math.min(85,point[1]))});
  };
  const cancel=(e:PointerEvent<HTMLCanvasElement>)=>{
    touches.current.delete(e.pointerId);
    drag.current=null;pinch.current=null;pinchUsed.current=touches.current.size>0;
  };
  const focus=(region:typeof REGIONS[number])=>{
    const xy=position(region);
    if(xy)fly(coverScale()*region.zoom,xy[0],xy[1]);
  };
  return (
    <div className="street-map">
      <div className="relative overflow-hidden rounded-[20px] border border-[#8fc3e6]/40 bg-[#0c2f59] shadow-[0_10px_26px_rgba(0,8,26,.45)]">
        <canvas ref={canvasRef}
          className={'block w-full select-none '+(locked?'h-[min(40dvh,320px)] min-h-[260px]':'h-[min(50dvh,430px)] min-h-[310px]')}
          style={{touchAction:'none',cursor:locked?'grab':'crosshair'}}
          role="application" aria-label={t("Dünya haritası. İki parmakla yakınlaştır, bir parmakla sürükle, dokunarak konum seç.")}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}/>
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 max-w-[78%] rounded-full border border-white/20 bg-[#0c223c]/85 px-3 py-1.5 text-[11px] font-bold text-white">
          {locked?'🟠 '+t('Tahmin')+' · 🟢 '+t('Gerçek konum'):guess?'📍 '+t('Tahminin seçildi'):'🌍 '+t('Haritada bir yere dokun')}
        </div>
        <div className="absolute right-2.5 top-2.5 z-10 flex flex-col gap-2">
          <button type="button" disabled={zoomLevel>=MAX_ZOOM} onClick={()=>zoomBy(1.8)} aria-label={t("Haritayı yakınlaştır")} className="street-map-button"><Plus className="h-4 w-4"/></button>
          <button type="button" onClick={()=>zoomBy(1/1.8)} aria-label={t("Haritayı uzaklaştır")} className="street-map-button"><Minus className="h-4 w-4"/></button>
          <button type="button" onClick={()=>home(true)} aria-label={t("Haritayı sıfırla")} className="street-map-button"><LocateFixed className="h-4 w-4"/></button>
        </div>
      </div>
      {!locked&&<div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" style={{scrollbarWidth:'none'}}>
        {REGIONS.map(region=>(
          <button key={region.code} type="button" onClick={()=>focus(region)}
            className="min-h-9 flex-none rounded-full border border-cyan-200/30 bg-white/10 px-3 text-xs font-extrabold text-cyan-50 active:scale-[.96]"
            aria-label={streetRegionLabel(region.code,language)+' '+t('haritasına yakınlaştır')}>
            {streetRegionLabel(region.code,language)}
          </button>
        ))}
      </div>}
    </div>
  );
}
