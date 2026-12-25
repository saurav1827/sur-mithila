'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ListMusic, Music, Play } from 'lucide-react';
import { useWatch } from './WatchProvider';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { playable } from '../lib/queue.mjs';
import { track } from '../lib/tracking';

const filters = [['all','सभ','All'], ['singer','गायक','Artist'], ['category','विधा','Genre'], ['popular','चर्चित','Popular']];

export default function Recommendations({ currentSongId }) {
  const [failedArt, setFailedArt] = useState({});
  const [chip, setChip] = useState('all');
  const [items, setList] = useState([]);
  const [status, setStatus] = useState('loading');
  const [retry, setRetry] = useState(0);
  const { autoplay, setAutoplay, nextSong, queued, setItems } = useWatch();
  const { t, formatSongTitle } = useLanguage();
  const { playPlaylist, playNext } = usePlayer();
  useEffect(() => {
    const request = new AbortController();
    setStatus('loading');
    setItems([]);
    const params = new URLSearchParams({ songId: currentSongId, filter: chip, limit: '12' });
    fetch('/api/recommendations?' + params, { signal: request.signal })
      .then(res => { if (!res.ok) throw Error(); return res.json(); })
      .then(data => {
        if (request.signal.aborted) return;
        const songs = data.recommendations.filter(s => s.slug && s.id !== currentSongId);
        setList(songs);
        setItems(songs);
        setStatus('ready');
        track('impression', { surface: 'watch_sidebar', itemCount: songs.length, items: songs.map(s => s.id) });
      }).catch(() => { if (!request.signal.aborted) setStatus('failed'); });
    return () => request.abort();
  }, [currentSongId, chip, retry, setItems]);

  const ordered = [nextSong, ...items.filter(s => s.id !== nextSong?.id)].filter(Boolean);
  return <section className="next-panel" id="up-next">
    <header><h2><ListMusic size={20}/> {t('अगिला गीत','Up next')}</h2>
      <label>Autoplay <input type="checkbox" role="switch" checked={autoplay} onChange={e => setAutoplay(e.target.checked)}/></label>
    </header>
    <div className="filters">{filters.map(([id,mai,en]) =>
      <button key={id} aria-pressed={chip === id} onClick={() => setChip(id)}>{t(mai,en)}</button>)}</div>
    {status === 'loading' ? <div className="load-shape" aria-label="Loading" /> :
      status === 'failed' ? <button className="btn-ghost" onClick={() => setRetry(retry+1)}>{t('फेर प्रयास करू','Retry')}</button> :
      !ordered.length ? <p>{t('गीत नहि भेटल','No matches')}</p> :
      ordered.map((s,i) => <div className="next-track" key={s.id} data-next={s === nextSong}>
        <Link href={'/songs/' + s.slug + (s.cover_id ? '?cover=' + encodeURIComponent(s.cover_id) : '')}
          onClick={() => track('click', { songId: s.id, rankPos:i, surface:'watch_sidebar' })}>
          <span>{s.poster?.image_url && !failedArt[s.id] ? <img loading="lazy" onError={() => setFailedArt(prev => ({ ...prev, [s.id]: true }))} src={s.poster.image_url} alt="" /> : <Music size={18}/>}</span>
          <div><strong>{formatSongTitle(s)}</strong><small>{s.credits?.singer}</small></div>
        </Link>
        {playable(s) && <button aria-label={'Play ' + formatSongTitle(s)} onClick={() => s === queued ? playNext() : playPlaylist(ordered,i)}><Play size={15} fill="currentColor"/></button>}
      </div>)}
  </section>;
}
