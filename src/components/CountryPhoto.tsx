import { useState } from 'react';
import { COUNTRY_PHOTOS } from '@/data/countryPhotos';
import { COUNTRY_DATA } from '@/data/countries';
import { localizedAnswer } from '@/lib/countryLanguage';
import { useLanguage } from '@/lib/i18n';

/** Cevaptan sonra ülkenin gerçek fotoğrafı. Kaynak ve lisans: /foto-kaynaklari.html */
export function CountryPhoto({ countryId, overMap = false }: { countryId: string | null; overMap?: boolean }) {
  const { language } = useLanguage();
  const [failed, setFailed] = useState('');
  const photo = countryId ? COUNTRY_PHOTOS[countryId] : undefined;
  const country = countryId ? COUNTRY_DATA[countryId] : undefined;
  if (!photo || !country || failed === countryId) return null;
  const name = localizedAnswer(country.nameTr, 'country', language);
  const spot = photo.place?.[language] ?? photo.place?.en;
  const place = spot ? spot + ', ' + name : photo.capital ? localizedAnswer(country.capitalTr, 'capital', language) + ', ' + name : name;
  return (
    <figure className={'gv-country' + (overMap ? ' gv-country-map' : '')}>
      <img src={`/country/${countryId}.webp`} alt={place} width={720} height={405} onError={() => setFailed(countryId ?? '')} />
      <figcaption><strong>{place}</strong><small>{photo.by}</small></figcaption>
    </figure>
  );
}
