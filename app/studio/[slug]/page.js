import React from 'react';
import { notFound } from 'next/navigation';
import { getSongBySlug } from '../../../lib/data-service';
import StudioClientView from './StudioClientView';
import { resolveInstrumental } from '../../../lib/instrumental.mjs';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'गाउ-मिथिला स्टुडियो | Gaau-Mithila Studio',
  description: 'Record your own Maithili folk song cover',
};

export default async function StudioPage({ params }) {
  const { slug } = await params;
  const song = await getSongBySlug(slug);

  if (!song) {
    notFound();
  }

  const instrumentalUrl = await resolveInstrumental(song);
  return <StudioClientView key={song.slug} song={song} instrumentalUrl={instrumentalUrl} />;
}
