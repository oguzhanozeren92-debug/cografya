export function GeoStarRow({ count, large = false, animated = false }: { count: number; large?: boolean; animated?: boolean }) {
  return <span className={'inline-flex items-center justify-center '+(large?'gap-2.5':'gap-1')} aria-label={count+' / 3 yıldız'}>
    {[1,2,3].map(i=><span key={i} aria-hidden="true"
      className={'inline-block leading-none '+(large?'text-[clamp(43px,12vw,61px)]':'text-xl')+' '+(i<=count?'text-[#dc9a00] ':'text-[#c3d0d2]')+(animated&&i<=count?' geo-star-pop':'')}
      style={animated?{animationDelay:(i-1)*.23+'s'}:undefined}>★</span>)}
  </span>;
}
