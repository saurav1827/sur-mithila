import { Suspense } from 'react';
import { getCategories } from '../lib/data-service';
import { getFeedRows } from '../lib/feed-service';
import { CULTURAL_CATEGORIES, getCategoryMeta } from '../lib/categories';
import Sidebar from '../components/home/Sidebar';
import Spotlight from '../components/home/Spotlight';
import HomeFeed from '../components/home/HomeFeed';
import CategoryChips from '../components/CategoryChips';
import TranslatedText from '../components/TranslatedText';
import { playable } from '../lib/queue.mjs';



let categoryCache;
async function CategoryRail({ category }) {
  if (!categoryCache || categoryCache.expires < Date.now()) {
    categoryCache = { expires: Date.now() + 300000, value: getCategories().catch(() => CULTURAL_CATEGORIES.slice(1)) };
  }
  return <Sidebar activeCategory={category} categories={await categoryCache.value} />;
}

async function Music({ category }) {
  // Only the public trending shelf may be included in the statically generated home.
  const feed = await getFeedRows({ cursor: 0, count: 1, category, firstShelf: true });
  const songs = feed.rows[0]?.songs || [];
  const picks = songs.filter(s => s.slug && playable(s) && !s.is_cover);
  const featured = [...picks.filter(s => s.poster?.image_url), ...picks.filter(s => !s.poster?.image_url)].slice(0, 6);
  return <>
    {category === 'all' && featured.length > 0 && <Spotlight songs={featured} />}
    <HomeFeed key={category} initialRows={feed.rows} initialCursor={feed.nextCursor} category={category} />
  </>;
}

export default function Catalog({ category = 'all' }) {
  const meta = getCategoryMeta(category);
  return <div className="feed-layout explore">
    <Suspense fallback={<aside className="feed-sidebar load-shape" />}><CategoryRail category={category} /></Suspense>
    <div className="feed-main">
      <div className="feed-mobile-chips"><Suspense fallback={null}><CategoryChips activeCategory={category} /></Suspense></div>
      {category !== 'all' && <h1 className="font-traditional"><TranslatedText maithili={meta.name} english={meta.en} pure={meta.pure} /></h1>}
      <Suspense key={category} fallback={<div className="load-shape" role="status" aria-label="Loading music" />}>
        <Music category={category} />
      </Suspense>
    </div>
  </div>;
}
