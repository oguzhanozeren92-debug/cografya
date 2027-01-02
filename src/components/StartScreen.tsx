import { gameCenterAvailable, showGameCenterLeaderboards } from '@/lib/gameCenter';
import { useRef, useState } from 'react';
import {
  Bell, ChevronRight, Flag, Globe2, Pencil, Play, ShieldCheck, Swords, Trophy, UserRound, Volume2, VolumeX,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { DAILY_TOTAL, getDailyDate, loadDailyProgress } from '@/lib/dailyChallenge';
import { getDiscoveredCountries } from '@/lib/discovery';
import { VALID_COUNTRY_IDS } from '@/data/countries';
import { isIosPushSupported } from '@/lib/iosPush';
import type { GameMode, LeaderboardEntry } from '@/types';
import { useLanguage, availableLanguages, type Language } from '@/lib/i18n';

interface StartScreenProps {
  onStart: (mode: GameMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onAdPrivacy?: () => void;
  onViewWeekly: (mode: GameMode) => void;
  onDaily: () => void;
  onExplore: () => void;
  leaderboard: LeaderboardEntry[];
  playerName: string;
  onNameChange: (name: string) => Promise<void>;
  leaderboardError: string;
  onNotifications?: () => void;
  onStreet: () => void;
  onStreetLeaderboard: () => void;
  onGeoDiscovery: (mode: 'nature'|'islands'|'borders') => void;
  onVersus: () => void;
}

export function StartScreen({
  onStart, soundEnabled, onToggleSound, onAdPrivacy, onViewWeekly,
  onDaily, onExplore, playerName, onNameChange, leaderboardError, onNotifications, onStreet, onStreetLeaderboard, onGeoDiscovery, onVersus,
}: StartScreenProps) {
  const { language, setLanguage, t } = useLanguage();
  const [editing, setEditing] = useState(!playerName);
  const [name, setName] = useState(playerName);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [queuedMode, setQueuedMode] = useState<GameMode | null>(null);
  const [queuedStreet, setQueuedStreet] = useState(false);
  const [queuedGeoMode,setQueuedGeoMode] = useState<'nature'|'islands'|'borders'|null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const completed = loadDailyProgress(getDailyDate()).answers.length;
  const found = getDiscoveredCountries().length;
  const canPlay = Boolean(playerName) && !editing;

  const startOrAskName = (mode: GameMode) => {
    if (!canPlay) {
      setQueuedMode(mode);
      setEditing(true);
      nameInputRef.current?.focus();
      return;
    }
    onStart(mode);
  };

  const startStreet = () => {
    if (!canPlay) {
      setQueuedStreet(true);
      setEditing(true);
      nameInputRef.current?.focus();
      return;
    }
    onStreet();
  };

  const startGeoDiscovery = (mode: 'nature'|'islands'|'borders') => {
    if (!canPlay) {
      setQueuedGeoMode(mode);
      setEditing(true);
      nameInputRef.current?.focus();
      return;
    }
    onGeoDiscovery(mode);
  };

  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await onNameChange(name.trim());
      setEditing(false);
      if (queuedMode) {
        const mode = queuedMode;
        setQueuedMode(null);
        onStart(mode);
      }
      if (queuedStreet) {
        setQueuedStreet(false);
        onStreet();
      }
      if (queuedGeoMode) {
        onGeoDiscovery(queuedGeoMode);
        setQueuedGeoMode(null);
      }
      setError('');
    } catch {
      setError(t('Takma ad kaydedilemedi. Lütfen tekrar dene.'));
    } finally {
      setBusy(false);
    }
  };

  const revealName = () => {
    setName(playerName);
    setEditing(true);
  };

  // Her oyun ana ekranda bir kez durur; görseller gerçek hava ve uzay fotoğrafı.
  const tiles = [
    { key: 'flags', img: 'bayrak', title: 'Bayrak oyunu', text: 'Bayrağa bak, ülkeyi bil', run: () => startOrAskName('flags') },
    { key: 'clues', img: 'gizemli', title: 'Gizemli ülke', text: 'İpuçlarından ülkeyi tahmin et', run: () => startOrAskName('clues') },
    { key: 'nature', img: 'doga', title: 'Doğa Dedektifi', text: 'Dağlar, nehirler ve dünya doğasının sırlarını keşfet.', run: () => startGeoDiscovery('nature') },
    { key: 'islands', img: 'ada', title: 'Ada Avcısı', text: 'Gerçek ada silüetlerinden konumları tahmin et.', run: () => startGeoDiscovery('islands') },
    { key: 'borders', img: 'sinir', title: 'Sınır Dedektifi', text: 'Haritada komşu ülkeleri keşfet, sınırları çöz.', run: () => startGeoDiscovery('borders') },
    { key: 'explore', img: 'kesif', title: 'Keşif haritası', text: `${found}/${VALID_COUNTRY_IDS.length}`, run: onExplore },
  ];

  return (
    <div className="globriva-screen gv-home fixed inset-0 z-20 overflow-y-auto overscroll-contain">
      <main className="globriva-content gv-home-inner">
        <header className="gv-top">
          <span className="gv-brand"><img src="/globriva-logo.png" alt="" width={36} height={36} draggable={false} />Globriva</span>
          <div className="gv-top-actions">
            <label className="gv-chip" title={t('Dil')}>
              <Globe2 size={17} aria-hidden="true" />
              <select value={language} onChange={event => setLanguage(event.target.value as Language)} aria-label={t('Dil')}>
                {availableLanguages.map(([code, label]) => <option key={code} value={code}>{code.toUpperCase()} · {label}</option>)}
              </select>
            </label>
            {isIosPushSupported() && onNotifications && (
              <button type="button" onClick={onNotifications} aria-label={t('Bildirim ayarları')} className="gv-chip"><Bell size={17} /></button>
            )}
            <button type="button" onClick={onToggleSound} aria-pressed={soundEnabled} className="gv-chip"
              aria-label={soundEnabled ? t('Oyun sesini kapat') : t('Oyun sesini aç')}>
              {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>
            <button type="button" onClick={revealName} aria-label={t('Oyuncu adını düzenle')} className="gv-chip gv-player">
              {playerName ? <><span>{playerName}</span><Pencil size={13} /></> : <UserRound size={17} />}
            </button>
          </div>
        </header>

        {editing && (
          <form onSubmit={event => { event.preventDefault(); void save(); }} className="gv-name">
            <label htmlFor="atlas-name">{playerName ? t('Takma adını değiştirelim mi?') : t('Seni nasıl çağıralım? 😊')}</label>
            <div>
              <input ref={nameInputRef} id="atlas-name" maxLength={20} value={name} autoComplete="nickname"
                placeholder={t('Takma adını yaz')} onChange={event => setName(event.target.value)} />
              <button type="submit" disabled={busy || !name.trim()}>{busy ? '...' : t('Kaydet')}</button>
            </div>
            {error && <p role="alert">{error}</p>}
          </form>
        )}

        <section className="gv-hero" aria-label={t('Sokak Dedektifi')}>
          <button type="button" className="gv-hero-main gv-photo" onClick={startStreet} aria-label={t('Sokak Dedektifi oyununa başla')}>
            <img src="/home/sokak.webp" alt="" width={1000} height={720} draggable={false} />
            <span className="gv-hero-copy">
              <strong>{t('Sokak Dedektifi')}</strong>
              <small>{t('5 turda sokak ve drone görüntülerinden konum tahmin et.')}</small>
              <span className="gv-sign"><Play size={18} fill="currentColor" aria-hidden="true" />{t('Oyuna başla!')}</span>
            </span>
          </button>
          <button type="button" className="gv-hero-rank" onClick={onStreetLeaderboard}>
            <Trophy size={18} aria-hidden="true" /><span>{t('Sokak Dedektifi dünya sıralaması')}</span><ChevronRight size={18} aria-hidden="true" />
          </button>
        </section>

        <div className="gv-duo">
          <button type="button" className="gv-world gv-photo" onClick={() => startOrAskName('mixed')}>
            <img src="/home/dunya.webp" alt="" width={1000} height={460} loading="lazy" draggable={false} />
            <span><strong>{t('Dünya turu')}</strong><small>{t('Karışık coğrafya sorularında yarış.')}</small></span>
          </button>
          <button type="button" className="gv-daily" onClick={onDaily}>
            <strong>{t('Günlük 10 soru')}</strong>
            <span className="gv-daily-bar" aria-hidden="true">{Array.from({ length: DAILY_TOTAL }, (_, i) => <i key={i} className={i < completed ? 'on' : ''} />)}</span>
            <small>{completed}/{DAILY_TOTAL}</small>
          </button>
        </div>

        <h2 className="gv-heading">{t('Başka ne oynayalım?')}</h2>
        <div className="gv-tiles">
          {tiles.map(tile => (
            <button key={tile.key} type="button" className={'gv-tile gv-tile-' + tile.key} onClick={tile.run}>
              <img src={`/home/${tile.img}.webp`} alt="" width={640} height={440} loading="lazy" draggable={false} />
              <span><strong>{t(tile.title)}</strong><small>{t(tile.text)}</small></span>
            </button>
          ))}
        </div>

        <div className="gv-rows">
          <button type="button" onClick={onVersus}>
            <Swords size={22} aria-hidden="true" />
            <span><strong>{t('Arkadaşınla VS At!')}</strong><small>{t('Davet et, aynı 10 soruda karşılaş, kazananı gör.')}</small></span>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onViewWeekly('mixed')}>
            <Trophy size={22} aria-hidden="true" />
            <span><strong>{t('Haftalık sıralama')}</strong><small>{t('Zirvedeki oyuncuları gör')}</small></span>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          {gameCenterAvailable() && (
            <button type="button" onClick={() => { void showGameCenterLeaderboards(); }}>
              <Trophy size={22} aria-hidden="true" />
              <span><strong>{t('Game Center sıralamaları')}</strong></span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        {leaderboardError && <p className="gv-offline"><Flag size={13} /> {t('Çevrim içi sıralama şu an görüntülenemiyor.')}</p>}
        <footer className="gv-foot">
          <a href="/privacy.html">{t('Gizlilik Politikası')}</a>
          <a href="/support.html">{t('Destek ve Veri Silme')}</a>
          <a href="/foto-kaynaklari.html">{t('Fotoğraf kaynakları')}</a>
          {Capacitor.isNativePlatform() && onAdPrivacy && (
            <button type="button" onClick={onAdPrivacy}><ShieldCheck size={15} /> {t('Reklam gizlilik tercihleri')}</button>
          )}
        </footer>
      </main>
    </div>
  );
}
