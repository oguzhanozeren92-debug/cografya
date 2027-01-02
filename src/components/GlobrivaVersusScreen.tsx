import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, Clock3, Copy, Crown,
  Link2, Loader2, RefreshCcw, Send, ShieldCheck, Swords, Trophy, Users, XCircle, MessageCircle,
} from 'lucide-react';
import {
  createVsRoom, fetchVsRoom, inviteCodeFromUrl, joinVsRoom,
  makeVsLink, normalizeVsCode, sendVsAnswer, userFriendlyVsError,
  type VsRoom,
} from '@/lib/versus';
import { COUNTRY_DATA } from '@/data/countries';
import { useLanguage } from '@/lib/i18n';
import { Capacitor } from '@capacitor/core';
import { PlayerSafetyActions } from '@/components/PlayerSafetyActions';
import { nicknameError, readBlockedPlayers, syncBlockedPlayers } from '@/lib/playerSafety';

interface Props {
  playerName: string;
  initialInviteCode?: string;
  onNameChange: (name: string) => Promise<void>;
  onClose: () => void;
}

export function GlobrivaVersusScreen({ playerName, initialInviteCode = '', onNameChange, onClose }: Props) {
  const {t,language}=useLanguage();
  const [name, setName] = useState(playerName);
  const [inviteInput, setInviteInput] = useState(() => normalizeVsCode(initialInviteCode || inviteCodeFromUrl()));
  const [roomCode, setRoomCode] = useState('');
  const [room, setRoom] = useState<VsRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [choice, setChoice] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [answerInfoOpen, setAnswerInfoOpen] = useState(false);
  const [answerInfoRead, setAnswerInfoRead] = useState(false);
  const [copied, setCopied] = useState(false);
  const [blocked,setBlocked]=useState(readBlockedPlayers);
  useEffect(()=>{let mounted=true;void syncBlockedPlayers().then(ids=>{if(mounted)setBlocked(ids)}).catch(()=>{});return()=>{mounted=false}},[]);
  const autoJoined = useRef(false);

  const refresh = useCallback(async (code: string) => {
    const latest = await fetchVsRoom(code);
    setRoom(latest);
  }, []);

  useEffect(() => {
    if (!roomCode) return;
    let active = true;
    let polling = false;
    const tick = async () => {
      if (polling || !active) return;
      polling = true;
      try {
        const latest = await fetchVsRoom(roomCode);
        if (active) {
          setRoom(latest);
          setError('');
        }
      } catch (cause) {
        if (active) setError(userFriendlyVsError(cause));
      } finally { polling = false; }
    };
    void tick();
    const timer = window.setInterval(() => { void tick(); }, 2200);
    return () => { active = false; window.clearInterval(timer); };
  }, [roomCode]);

  const enterRoom = useCallback(async (asHost: boolean, supplied?: string) => {
    if (busy) return;
    const invalid=nicknameError(name);
    const clean = name.trim().slice(0, 20);
    if (invalid) {
      setError(invalid);
      return;
    }
    const code = normalizeVsCode(supplied || inviteInput);
    if (!asHost && code.length !== 12) {
      setError('12 karakterli VS davet kodunu gir.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onNameChange(clean);
      const result = asHost ? await createVsRoom(clean) : await joinVsRoom(code, clean);
      setRoomCode(result);
      setRoom(await fetchVsRoom(result));
      setChoice(null);
      setShowFeedback(false);setAnswerInfoOpen(false);setAnswerInfoRead(false);
    } catch (cause) {
      setError(userFriendlyVsError(cause));
    } finally {
      setBusy(false);
    }
  }, [busy, inviteInput, name, onNameChange]);

  // An invitation URL opens the VS interface directly. With a saved nickname,
  // the invited player joins without having to type the code again.
  useEffect(() => {
    const code = normalizeVsCode(initialInviteCode || inviteCodeFromUrl());
    if (!code || code.length !== 12 || !name.trim() || roomCode || autoJoined.current) return;
    autoJoined.current = true;
    void enterRoom(false, code);
  }, [enterRoom, name, roomCode, initialInviteCode]);

  const share = async () => {
    if (!roomCode) return;
    const url = makeVsLink(roomCode);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Globriva VS daveti', text: '10 soruluk Globriva VS maçına davetlisin!', url });
        return;
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError('Bağlantı otomatik kopyalanamadı. Ekrandaki oda kodunu paylaşabilirsin.');
    }
  };

  const whatsappInvite = () => {
    if (!roomCode) return;
    const url = makeVsLink(roomCode);
    const message = `🌍 Globriva’da VS atmaya var mısın?\nAynı 10 coğrafya sorusunda yarışalım! 🏆\n${url}\n\nDavet kodu: ${roomCode}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    // WhatsApp web/app resolver chooses the installed client if possible.
    // On mobile web, this opens WhatsApp's recipient picker.
    const opened = window.open(whatsappUrl, '_blank');
    if (opened) opened.opener = null;
    else window.location.assign(whatsappUrl);
  };

  const copyInvite = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(makeVsLink(roomCode));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Bağlantı kopyalanamadı. Davet kodunu arkadaşına iletebilirsin.');
    }
  };

  const submit = async () => {
    if (!room || choice === null || sending || showFeedback) return;
    setSending(true);
    setError('');
    try {
      await sendVsAnswer(roomCode, room.myAnswers.length, choice);
      await refresh(roomCode);
      setShowFeedback(true);setAnswerInfoOpen(false);setAnswerInfoRead(false);
    } catch (cause) {
      setError(userFriendlyVsError(cause));
      await refresh(roomCode).catch(() => undefined);
    } finally { setSending(false); }
  };

  useEffect(() => {
    if(!showFeedback||answerInfoOpen)return;
    const timer=window.setTimeout(()=>{
      setShowFeedback(false);setChoice(null);setAnswerInfoRead(false);
    },answerInfoRead?1700:4400);
    return ()=>window.clearTimeout(timer);
  },[showFeedback,answerInfoOpen,answerInfoRead]);

  const leave = () => {
    if (inviteCodeFromUrl()) {
      const url = new URL(window.location.href);
      url.searchParams.delete('vs');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
    onClose();
  };

  const finishedMine = Boolean(room && room.myAnswers.length >= room.questions.length);
  const finishedBoth = Boolean(room && room.status === 'finished');
  const currentIndex = room?.myAnswers.length || 0;
  const question = room?.questions[currentIndex];
  const previousAnswer = room?.myAnswers[currentIndex - 1];
  const otherNameRaw = room?.isHost ? room.guestName : room?.hostName;
  const otherName = room?.otherPlayerId&&blocked.has(room.otherPlayerId)?(language==='tr'?'Engellenen oyuncu':'Blocked player'):otherNameRaw;
  const myName = room?.isHost ? room.hostName : room?.guestName;
  const winning = room && room.myScore > room.otherScore;
  const draw = room && room.myScore === room.otherScore;
  const previousQuestion = room?.questions[currentIndex - 1];
  const correctLabel = previousQuestion?.choices[previousAnswer?.correctIndex ?? -1] || '';
  const countryInfo = Object.values(COUNTRY_DATA).find(c =>
    c.nameTr.toLocaleLowerCase('tr-TR') === correctLabel.toLocaleLowerCase('tr-TR')) || null;

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#f4f5ef] text-[#16303f]">
      <div className="pointer-events-none absolute inset-0 bg-[#fbe4ee]" />
      <main className="relative mx-auto w-full max-w-xl px-4 pb-12 sm:px-6" style={{paddingTop:Capacitor.isNativePlatform()?'calc(max(env(safe-area-inset-top, 0px), 48px) + 16px)':'calc(env(safe-area-inset-top, 0px) + 20px)'}}>
        <header className="mb-5 flex min-w-0 items-center justify-between gap-2.5">
          <button type="button" onClick={leave} className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#c3d0d2] bg-[#e6edeb] px-3 py-2 text-xs font-bold sm:text-sm">
            <ArrowLeft className="h-4 w-4 shrink-0" /> {t("Geri dön")}
          </button>
          <span className="inline-flex min-w-0 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e39b8d] bg-[#fae0da] px-3 py-2 text-[12px] font-black text-[#a8321f] sm:text-sm">
            <Swords className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> <span>GLOBRIVA <span className="text-[#a8321f]">VS</span></span>
          </span>
        </header>

        {!roomCode ? (
          <section className="rounded-xl border border-[#c3d0d2] bg-[#ffffff] p-5  sm:p-7">
            <div className="mb-5 flex flex-col items-center text-center">
              <div className="grid h-16 w-16 place-items-center rounded-xl bg-[#0b6b4f] text-white ">
                <Swords className="h-9 w-9 text-[#142748]" />
              </div>
              <h1 className="mt-4 text-3xl font-black">{t("Arkadaşınla VS at!")}</h1>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[#0b5a7d]">{t("İki kişi, aynı sırayla 10 soru. Her doğru cevap 100 puan. En yüksek puanı alan kazanır.")}</p>
            </div>
            <label className="mb-1.5 block text-xs font-bold text-[#0b5a7d]" htmlFor="vs-player">{t("Takma adın")}</label>
            <input id="vs-player" value={name} onChange={event => setName(event.target.value.slice(0, 20))}
              maxLength={20} placeholder={t("Gezgin adını yaz")} autoComplete="nickname"
              className="mb-4 w-full rounded-xl border border-[#c3d0d2] bg-[#ffffff] px-4 py-3.5 text-[#16303f] outline-none focus:border-[#9cc4d1]" />
            <button type="button" disabled={busy} onClick={() => { void enterRoom(true); }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b6b4f] px-5 py-4 text-base font-black text-white disabled:opacity-50">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Swords className="h-5 w-5" />} {t('Yeni VS odası oluştur')}
            </button>
            <div className="my-5 flex items-center gap-3 text-xs text-[#0b5a7d]"><div className="h-px flex-1 bg-[#e6edeb]" />{t('veya davete katıl')}<div className="h-px flex-1 bg-[#e6edeb]" /></div>
            <label className="mb-1.5 block text-xs font-bold text-[#0b5a7d]" htmlFor="vs-code">{t("Davet kodu")}</label>
            <input id="vs-code" value={inviteInput} maxLength={12}
              onChange={event => setInviteInput(normalizeVsCode(event.target.value))}
              placeholder={t("12 karakterli kod")} autoCapitalize="characters"
              className="w-full rounded-xl border border-[#c3d0d2] bg-[#ffffff] px-4 py-3.5 font-mono text-lg tracking-[0.16em] text-[#16303f] outline-none focus:border-[#9cc4d1]" />
            <button type="button" disabled={busy || inviteInput.length !== 12}
              onClick={() => { void enterRoom(false); }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#9cc4d1] bg-[#dcedf2] px-5 py-3.5 font-black text-[#0b5a7d] disabled:opacity-50">
              <Link2 className="h-5 w-5" /> {t('Davete katıl')}
            </button>
            <p className="mt-5 flex gap-2 text-xs leading-5 text-[#0b5a7d]"><ShieldCheck className="h-4 w-4 shrink-0" /> {t("Rakibinle yalnızca takma adın, soru sayın ve puanın paylaşılır.")}</p>
          </section>
        ) : !room ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-[#0b5a7d]"><Loader2 className="h-9 w-9 animate-spin" />{t("Oda yükleniyor...")}</div>
        ) : room.expired ? (
          <div className="rounded-xl border border-[#e0b53a] bg-[#ffffff] p-8 text-center"><Clock3 className="mx-auto mb-3 h-12 w-12 text-[#7a5200]" /><h2 className="text-xl font-black">{t("Davet süresi dolmuş")}</h2><p className="mt-2 text-sm text-[#0b5a7d]">{t("Yeni bir VS maçı başlatabilirsin.")}</p></div>
        ) : (
          <>
            <div className="mb-5 rounded-xl border border-[#c3d0d2] bg-[#ffffff] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2 text-xs font-black uppercase  text-[#0b5a7d]">
                <span>VS • {room.code}</span>
                <span className="flex items-center gap-1.5"><Users className="h-4 w-4" /> {room.guestName ? '2/2' : '1/2'} {t('oyuncu')}</span>
              </div>
              <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
                <div className="rounded-xl bg-[#dcedf2] p-3"><div className="truncate text-xs font-bold text-[#0b5a7d]">{myName}</div><div className="mt-1 text-3xl font-black">{room.myScore}</div><small className="text-[12px] text-[#0b5a7d]">{room.myAnswers.length}/10</small></div>
                <span className="text-xl font-black text-[#a8321f]">VS</span>
                <div className="rounded-xl bg-[#fae0da] p-3"><div className="truncate text-xs font-bold text-[#a8321f]">{otherName || t('Rakip bekleniyor')}</div><div className="mt-1 text-3xl font-black">{room.otherScore}</div><small className="text-[12px] text-[#a8321f]">{room.otherCount}/10</small>
                  {room.otherPlayerId&&otherNameRaw&&!blocked.has(room.otherPlayerId)&&<div className="mt-2 flex justify-center"><PlayerSafetyActions playerId={room.otherPlayerId} playerName={otherNameRaw} context="versus" onBlocked={()=>setBlocked(readBlockedPlayers())}/></div>}
                </div>
              </div>
            </div>

            {room.status === 'waiting' ? (
              <section className="rounded-xl border border-[#e0b53a] bg-[#ffffff] p-5 text-center sm:p-7">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#fdf0c4]"><Clock3 className="h-8 w-8 text-[#7a5200]" /></div>
                <h2 className="mt-4 text-2xl font-black">{t("Rakibini bekliyorsun!")}</h2>
                <p className="mt-2 text-sm leading-6 text-[#0b5a7d]">{t("Bu bağlantıyı WhatsApp’tan arkadaşına gönder. Katıldığında maç ikiniz için başlayacak.")}</p>
                <button type="button" onClick={whatsappInvite}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b6b4f] px-5 py-4 font-black text-[#062817]   active:scale-[0.99]">
                  <MessageCircle className="h-5 w-5" /> {t('WhatsApp’tan davet gönder')}
                </button>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => { void copyInvite(); }}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] px-3 py-3 text-sm font-black">
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? t('Kopyalandı') : t('Linki kopyala')}
                  </button>
                  <button type="button" onClick={() => { void share(); }}
                    className="flex items-center justify-center gap-2 rounded-xl border border-[#c3d0d2] bg-[#e6edeb] px-3 py-3 text-sm font-black">
                    <Send className="h-4 w-4" /> {t('Diğer uygulamalar')}
                  </button>
                </div>
                <div className="mt-4 flex items-center justify-center gap-2 text-sm text-[#0b5a7d]"><Copy className="h-4 w-4" /> {t('Kod')}: <span className="font-mono font-bold tracking-widest text-[#16303f]">{room.code}</span></div>
                <p className="mt-3 text-xs leading-5 text-[#0b5a7d]">{t('Davet bağlantısını arkadaşınla paylaş. Uygulama yüklüyse bağlantıyla katılabilir.')}</p>
              </section>
            ) : finishedMine ? (
              <section className="rounded-xl border border-[#e0b53a] bg-[#ffffff] p-7 text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-xl bg-[#fdf0c4]"><Trophy className="h-9 w-9 text-[#7a5200]" /></div>
                <h2 className="mt-4 text-2xl font-black">{finishedBoth ? (draw ? t('Berabere!') : winning ? t('Kazandın! 🏆') : t('Bu kez rakibin kazandı')) : t('Soruları bitirdin!')}</h2>
                <p className="mt-2 text-sm leading-6 text-[#0b5a7d]">{finishedBoth ? `${t('Skor')}: ${room.myScore} - ${room.otherScore}` : `${t('Rakibin')} ${room.otherCount}/10 · ${t('Sonuç bekleniyor')}`}</p>
                {!finishedBoth && <Loader2 className="mx-auto mt-5 h-5 w-5 animate-spin text-[#0b5a7d]" />}
                {finishedBoth && <div className="mt-5 flex items-center justify-center gap-2 text-sm font-semibold text-[#7a5200]"><Crown className="h-5 w-5" /> {t("Dostça rekabetin kazananı belli!")}</div>}
                <button type="button" onClick={leave} className="mt-6 w-full rounded-xl bg-[#e6edeb] px-4 py-3 font-bold">{t("Ana menüye dön")}</button>
              </section>
            ) : question ? (
              <section className="rounded-xl border border-[#c3d0d2] bg-[#ffffff] p-5 sm:p-7">
                <div className="flex items-center justify-between gap-3 text-xs font-black text-[#0b5a7d]"><span>{question.topic}</span><span>{t('SORU')} {currentIndex + 1}/10</span></div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e6edeb]"><div className="h-full rounded-full bg-gradient-to-r from-[#ffffff] to-[#ffffff] transition-all" style={{ width: `${currentIndex * 10}%` }} /></div>
                <h2 className="my-6 text-xl font-black leading-relaxed sm:text-2xl">{question.question}</h2>
                <div className="space-y-3">
                  {question.choices.map((option, index) => (
                    <button key={index} type="button" disabled={sending || showFeedback}
                      onClick={() => setChoice(index)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm font-bold transition sm:text-base ${choice === index ? 'border-[#9cc4d1] bg-[#dcedf2]' : 'border-[#c3d0d2] bg-[#e6edeb] hover:border-[#c3d0d2]'}`}>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e6edeb]">{'ABCD'[index]}</span><span>{option}</span>
                    </button>
                  ))}
                </div>
                <button type="button" disabled={choice === null || sending} onClick={() => { void submit(); }}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b6b4f] p-4 font-black text-white disabled:opacity-40">
                  {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />} {t('Cevapla')}
                </button>
              </section>
            ) : null}

            {showFeedback && previousAnswer && !finishedMine && (
              <div className="fixed inset-x-4 bottom-5 z-10 mx-auto max-w-lg rounded-xl border border-[#c3d0d2] bg-[#ffffff] p-4 ">
                <div className="flex items-center gap-2 font-black">{previousAnswer.correct ? <CheckCircle2 className="text-[#0b6b4f]" /> : <XCircle className="text-[#a8321f]" />}{previousAnswer.correct ? t('Doğru! +100 puan') : t('Yanlış cevap')}</div>
                <p className="mt-1 text-xs text-[#0b5a7d]">{t('Doğru cevap')}: {room.questions[currentIndex - 1]?.choices[previousAnswer.correctIndex]}</p>
                <button type="button" onClick={() => { setAnswerInfoOpen(true);setAnswerInfoRead(true); }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#9cc4d1] bg-[#dcedf2] p-3 text-sm font-black text-[#0b5a7d]" aria-haspopup="dialog"><span className="text-lg">ⓘ</span> {t("Doğru cevap hakkında bilgi")}</button>
                <p className="mt-2 text-center text-[12px] text-[#0b5a7d]">{t("Sıradaki soru otomatik açılacak.")}</p>
              </div>
            )}
          </>
        )}

        {showFeedback&&answerInfoOpen&&previousQuestion&&(
          <div className="fixed inset-0 z-[200] flex items-center justify-center gv-mask p-4 " onClick={()=>setAnswerInfoOpen(false)} role="presentation">
            <section onClick={event=>event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="vsFactTitle" className="w-full max-w-md rounded-xl border border-[#9cc4d1] bg-gradient-to-b from-[#ffffff] to-[#ffffff] p-5 ">
              <div className="mb-3 flex items-center justify-between gap-3 text-xs font-black tracking-wider text-[#0b5a7d]"><span>✦ GLOBRIVA · {t('BİLGİ KARTI')}</span><button type="button" autoFocus aria-label={t("Kapat")} className="grid h-10 w-10 place-items-center rounded-full border border-[#c3d0d2] bg-[#e6edeb] text-xl" onClick={()=>setAnswerInfoOpen(false)}>×</button></div>
              <h3 id="vsFactTitle" className="text-xl font-black">{correctLabel}</h3>
              <p className="mt-3 text-sm leading-6 text-[#0b5a7d]">{previousQuestion.question}</p>
              {countryInfo?<p className="mt-3 rounded-xl border border-[#e0b53a] bg-[#fdf0c4] p-3 text-sm text-[#7a5200]">{t('Bu ülkenin başkenti')}: <strong>{countryInfo.capitalTr}</strong>.</p>:<p className="mt-3 rounded-xl bg-[#e6edeb] p-3 text-sm text-[#0b5a7d]"><span className="font-bold text-[#7a5200]">{t('Konu')}: </span>{previousQuestion.topic}</p>}
              <p className="mt-4 text-xs text-[#0b5a7d]">{t("Kapatınca oyun otomatik devam eder.")}</p>
            </section>
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-[#e39b8d] bg-[#fae0da] p-4 text-sm leading-6 text-[#a8321f]">
            {error}
            {roomCode && <button type="button" onClick={() => { void refresh(roomCode); }} className="mt-2 flex items-center gap-2 font-bold"><RefreshCcw className="h-4 w-4" />Yeniden dene</button>}
          </div>
        )}
      </main>
    </div>
  );
}
