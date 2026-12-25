export function playable(song) {
  if (!song || song.is_private) return false;
  const rec = song.recordings?.[0];
  return Boolean(song.youtube?.video_id || song.audio?.hosted_audio_url ||
    rec?.youtube?.video_id || rec?.audio?.hosted_audio_url || rec?.audio_url);
}

export function nextIndex(queue, index, repeat) {
  for (let step = 1; step <= queue.length; step++) {
    const pos = index + step;
    if (pos >= queue.length && !repeat) break;
    if (playable(queue[pos % queue.length])) return pos % queue.length;
  }
  return -1;
}

export function nextSuggestion(items, current) {
  return items.find(s => s.slug && s.slug !== current?.slug && playable(s));
}
