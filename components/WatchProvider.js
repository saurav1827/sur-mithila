'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePlayer } from '../context/PlayerContext';
import { nextSuggestion } from '../lib/queue.mjs';

const WatchContext = createContext(null);

export function WatchProvider({ children, slug }) {
  const { autoplay, setAutoplay, registerSuggestions, queuedNext, currentTrack, finishTrack } = usePlayer();
  const [items, setItems] = useState([]);
  const router = useRouter();
  const queued = currentTrack?.song?.slug === slug ? queuedNext : null;
  const nextSong = queued || nextSuggestion(items, { slug });

  useEffect(() => registerSuggestions(slug, items), [slug, items, registerSuggestions]);
  useEffect(() => {
    if (autoplay && nextSong?.slug) router.prefetch('/songs/' + nextSong.slug);
  }, [autoplay, nextSong, router]);

  return <WatchContext.Provider value={{ autoplay, setAutoplay, nextSong, queued, setItems,
    endCover: () => finishTrack(null, slug) }}>{children}</WatchContext.Provider>;
}

export function useWatch() {
  return useContext(WatchContext);
}
