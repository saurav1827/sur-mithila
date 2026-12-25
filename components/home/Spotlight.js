'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Play, Pause, ChevronLeft, ChevronRight, Disc3, BookOpen, History } from 'lucide-react';
import { usePlayer } from '../../context/PlayerContext';
import { useLanguage } from '../../context/LanguageContext';

export default function Spotlight({ songs }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [recent, setRecent] = useState(null);
  const { playPlaylist, currentTrack, isPlaying, togglePlay, playTrack } = usePlayer();
  const { t, formatSongTitle } = useLanguage();
  const song = songs[index % songs.length];
  const active = currentTrack?.song?.id === song.id;
  const playing = active && isPlaying;
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
    try {
      const last = JSON.parse(localStorage.getItem('sur_mithila_history') || '[]')
        .find(item => item.slug && item.youtube?.video_id && !String(item.id).startsWith('cover-'));
      if (last) setRecent(last);
    } catch {}
  }, []);
  useEffect(() => {
    if (hover || focus || paused || playing || songs.length < 2) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex(i => (i + 1) % songs.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [hover, focus, paused, playing, songs.length]);
  const title = formatSongTitle(song);
  const art = song.poster?.image_url || song.youtube?.thumbnail_url;
  return <div className="feature-group">
    <section className="feature" aria-label={t('विशेष गीत', 'Featured songs')} aria-roledescription="carousel"
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}>
      <div className="feature-copy">
        <span className="eyebrow"><Disc3 size={16}/> {t('आइक विशेष गीत', 'In the spotlight')} <i/> {song.category}</span>
        <h1 className="font-traditional">{title}</h1>
        <p>{song.credits?.singer || t('पारंपरिक', 'Traditional')}</p>
        <div className="feature-actions">
          <button className="primary-action" onClick={() => active ? togglePlay() : playPlaylist(songs, index % songs.length)}>
            {playing ? <Pause size={17} fill="currentColor"/> : <Play size={17} fill="currentColor"/>}
            {playing ? t('रोकू','Pause') : t('सुनू','Play')}
          </button>
          <Link href={'/songs/' + song.slug}><BookOpen size={17}/> {t('गीतक बोल','Lyrics')}</Link>
        </div>
      </div>
      <div className="feature-media">
        <Link className="feature-image" href={'/songs/' + song.slug} aria-label={title}>
          <Disc3 size={68} aria-hidden />
          {art && <img key={art} src={art} alt="" fetchPriority="high" onError={e => { e.currentTarget.hidden = true; }} />}
        </Link>
        {songs.length > 1 && <div className="slide-controls">
          <button aria-label="Previous slide" onClick={() => setIndex((index + songs.length - 1) % songs.length)}><ChevronLeft size={18}/></button>
          <span>{index % songs.length + 1} / {songs.length}</span>
          <button aria-label="Next slide" onClick={() => setIndex((index + 1) % songs.length)}><ChevronRight size={18}/></button>
          <button aria-label={paused ? 'Resume slides' : 'Pause slides'} onClick={() => setPaused(!paused)}>{paused ? <Play size={14}/> : <Pause size={14}/>}</button>
        </div>}
      </div>
    </section>
    {recent && !currentTrack && <button className="recent-item" onClick={() => playTrack({
      ...recent, title: { canonical: recent.title }, credits: { singer: recent.singer }, poster: { image_url: recent.poster }
    }, null, false, true)}>
      <History size={17}/>{t('फेर सुनू','Listen again')} <strong>{recent.title}</strong><Play size={15}/>
    </button>}
  </div>;
}
