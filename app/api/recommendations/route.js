import { NextResponse } from 'next/server';
import { slim } from '../../../lib/feed-service';
import { getRecommendations } from '../../../lib/data-service';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const songId = searchParams.get('songId');
  const limit = Math.min(24, Math.max(1, Number.parseInt(searchParams.get('limit'), 10) || 10));
  const filter = searchParams.get('filter') || 'all';

  if (!songId) {
    return NextResponse.json({ error: 'songId is required' }, { status: 400 });
  }

  try {
    const recommendations = await getRecommendations(songId, limit, filter);
    return NextResponse.json({ recommendations: recommendations.map(song => slim(song)) });
  } catch (error) {
    console.error('[API] Error fetching recommendations:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
