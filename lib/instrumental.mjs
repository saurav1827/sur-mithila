import { stat } from 'node:fs/promises';
import path from 'node:path';

// Only use tracks explicitly identified as instrumentals. Ordinary recordings
// may be published covers, even when they have a hosted audio URL.
export async function resolveInstrumental(song, publicDir = path.join(process.cwd(), 'public')) {
  if (/^[a-zA-Z0-9_-]+$/.test(song.slug || '')) {
    const file = `instrumentals/${song.slug}.mp3`;
    try {
      const info = await stat(path.join(publicDir, file));
      if (info.isFile() && info.size > 0) return '/' + file;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  for (const item of [song, ...(song.recordings || [])]) {
    if (item !== song && item.song_slug && item.song_slug !== song.slug) continue;
    if (item.audio?.instrumental_url) return item.audio.instrumental_url;
    const url = item.audio?.hosted_audio_url;
    if (url && (item.version?.type === 'instrumental' || url.includes('/karaoke_instrumentals/') ||
        (item.processing?.status === 'done' && item.processing?.separator))) return url;
  }
  return null;
}
