# Sur-Mithila | Phase 1 design and engineering plan

**Scope**  Home, category results in the home feed, and song detail, including original and cover links. Change shared navigation, player, and comments where these journeys require it. Keep existing URLs, language modes, favorites, playlists, privacy checks and studio entry points. No changes to the audio catalog or instrumental extraction.

**Primary journey**  Find a song → hear it → follow its lyrics → sing or discuss it → continue listening. Each step should preserve playback and the listener’s place where appropriate.

## 1. Evidence and priorities

Reviewed the supplied 1439 × 769 homepage image, the supplied detail content for हे गे बुधनी मै, and current source. The local server did not respond on port 3000 during this review. These are code and design findings. No live speed, production failure rate or browser autoplay measurements are claimed.

| Priority | Evidence in the current project | Effect and decision |
|---|---|---|
| P0 | GlobalPlayer.js handles audio end and YouTube state 0 by stopping. SongHeroVideo.js also stops on video end. PlayerContext.js has playNext but these handlers do not call it. | A queue can stop at the first song. Introduce one end-of-track decision shared by the active player surfaces. |
| P0 | PlayerContext.js sets isPlaying when starting a track. Home Spotlight and SongCard invoke playTrack directly. | A request can be mistaken for audible playback. Standalone starts need an explicit queue policy. |
| P0 | CommentsSection.js only populates on a successful load, logs failures and clears loading. Like failures have no rollback. | Failed loads can look empty. A rejected like can remain on screen. Add visible recovery and authoritative state. |
| P0 | app/api/comments/route.js reads the latest 200 published records including replies, then the client groups and sorts. Parent lookup follows insertion. Likes read a count and write it back. | Older parents and popular comments can disappear. Validate parent first, paginate threads and update likes atomically. |
| P1 | app/page.js forces dynamic rendering and waits for stats, feed, spotlight, popular fallback and categories. getDatabaseStats performs five counts though Sidebar displays two. getFeedRows awaits rows serially. | Nonessential work can delay first content. Measure each path, stream secondary content, reuse the popular row and cache public aggregates. |
| P1 | Both generateMetadata and SongDetailPage call getSongBySlug, which loads the song and recordings. There are no route loading files in app. | Potential duplicate reads and limited visual feedback on navigation. Deduplicate per request and show matching skeletons immediately. |
| P1 | The screenshot shows two Community links, a narrow search entry, a large feature and a second oversized recommendation header. At the fold only card tops are visible. Spotlight uses square art and hides the foreground image under 720px. | Reduce navigation height, preserve artwork proportions and bring recognizable song choices into the first screen. |
| P1 | AIFeedSection requests personalized results on mount. Recommendations fetches 20 results on the client. HomeFeed already has a loading guard, row deduplication, retry and a 900px observer margin. | Keep working behavior. Avoid requests racing each other, loading excessive rows or delaying playback. |

## 2. Visual direction

Keep the dark music experience recognizable. Use charcoal #101014 for the canvas, #1B1B22 for surfaces, warm ivory #FFF6E6 for primary text, #C0BBC6 for secondary text and saffron #FFC247 with dark text for Play. Use a quiet red accent for karaoke and active recording. Use a narrow Mithila-inspired line border on the feature artwork only. Avoid busy patterns behind Devanagari text.

- Use the existing Hind and Inter families with local or optimized font loading where available. Devanagari title 32–44px desktop and 26–32px mobile with generous space above vowel marks. Lyrics 19–22px with 1.7 line height. Controls at least 44px tall, visible keyboard focus and readable contrast.
- Use one spacing scale of 4, 8, 12, 16, 24 and 32px. Limit strong shadows and filled buttons to primary actions. Match all loading placeholders to final geometry.
- Keep Maithili primary in Maithili mode. Use the existing language settings for English and pure Maithili. Avoid long bilingual labels on every control. Use accessible names and explanatory text where a short label is ambiguous.
- Desktop gets a compact header with prominent search and one Community destination. On phones keep logo, search and account visible. Put remaining links in the existing menu and avoid adding another fixed bar over the mini-player.

## 3. Homepage design

Desktop, from top to bottom

    Brand     Search songs and artists     Browse   Artists   Playlists   Community   Account
    ──────────────────────────────────────────────────────────────────────────────────────
    Categories     Featured song title + singer                  Landscape artwork
    Popular        [Play] [Lyrics]                              Previous  1/6  Next
    Favorites      Continue listening, when history exists
    Festivals      Trending now                                      See all
    More…          [Artwork + title + singer]  [Song]  [Song]  [Song]
                   For you   Mood filters   Refresh
                   Community covers and category shelves

1. Keep the desktop category rail around 200–220px and collapse the long tail behind All categories. Maintain selected category in the URL. Use a swipeable category strip on phones. Avoid duplicating desktop and mobile controls in the tab order.
2. Make the spotlight approximately 240–280px high on desktop. Use a 16:9 frame for video thumbnails and preserve square cover art in a matching frame. Provide a title-based fallback. Show singer, genre, Play and Lyrics. Remove redundant AI labels and repeated taglines. Preserve the eight-second slide interval, add a visible pause control and honor reduced motion. Slide rotation never starts audio.
3. Show at least one complete row of real song choices at 1440 × 768. Aim for one clear playable card at 390 × 844. With listening history, use a compact resume item with saved progress. Without it, start with Trending. Do not manufacture listening history.
4. Card body opens details. Play starts or pauses in place. Favorite and menu actions are separate accessible controls without nested links or accidental navigation. Keep karaoke reachable. Show the current song and queue context on the card.
5. Place personalized suggestions below the first usable shelf. Use a compact heading, scrollable mood chips and a refresh action. Cancel stale responses, keep the previous list during refresh, and show a localized retry beside the failed shelf. Remove obvious duplicate songs across neighboring shelves without hiding distinct cover versions.
6. Preserve category, horizontal scroll and loaded rows when returning from detail. Keep Trending anchors working after streaming and do not reset the current song on filter changes.

**Home acceptance**  Check first-time and returning listeners, signed-out and signed-in views, a category with few songs, missing artwork, a failed recommendation request, repeated mood clicks and browser Back. Verify search, playlists, account, language, favorites and Community remain reachable.

## 4. Song detail design

    Back to results             Lyrics · Comments                 Save · Share
    ┌─────────────────────────────────────────┐  Up next    Auto-next [on/off]
    │ Video or cover    Title and artist      │  Current queue
    │                   [Play] [Sing karaoke] │  Next song + artist
    └─────────────────────────────────────────┘  More recommendations
    Versions when available · Credits
    Lyrics     Maithili / Roman      Auto-scroll [off]    Text size    Copy
    Scrollable lyrics with a stable active line
    Comments with count, sort, composer and threads
    Streaming destinations · Sources and suggest edit

- Use the selected song title once as the main heading. Prioritize singer and version. Put secondary credits in a compact expandable area. Keep verification only when backed by data. Retain source URLs, known dates and Suggest edit. Avoid empty placeholders and invented dates.
- Desktop uses a wide reading area and a 300–340px queue. On phones stack media, title, actions, lyrics and comments. Put Up next in a compact expandable sheet. Reserve bottom space for the existing player, keyboard and device safe area. Keep a single video instance through layout changes.
- Preserve manual lyrics on every new song. When enabled, auto-scroll moves only the lyrics box. Pause following after a manual drag and show Resume following. Use valid timestamps first. Label estimated timing when no usable mapping exists. Clicking a line must never seek another song. Disable seeking or offer Play this song first when the track is inactive.
- Preserve repeat lines as performed. Test all 46 lines in the supplied example, including lines 1 and 46, Roman text, missing Hindi translation, long verses, no lyrics, text zoom, keyboard controls and clipboard rejection. Show a single active line with readable contrast. Avoid implying English translation for Roman transliteration.
- Keep dedicated Play, Save, Share and Sing karaoke actions. Opening karaoke should pause existing playback, keep the intended song through sign-in and allow a predictable return. Preserve separate original and cover discussions.

## 5. Playback contract

Proposed default for this phase: browsing stays silent. An explicit Play action starts listening. Auto-next is on for a queue started by the listener, with a visible persistent switch. Opening lyrics for the current song continues without a restart. Auto-scroll is independent and remains off initially.

| Event | Expected result |
|---|---|
| Play from spotlight, row or search result | Start selected recording and snapshot playable items in that ordered list. Skip unavailable entries and respect cover access. A new standalone play must not inherit a stale playlist. |
| Play from a direct detail link | Start that song on request. If auto-next is enabled, show the next eligible recommendation once available. If none exists, end cleanly. |
| Navigate during playback | Maintain one playback owner. Move between inline, mini and full-screen views without duplicate sound, lost time or accidental replay. |
| Track completes | Accept one end event for the active recording. Advance once when enabled, stop when disabled or exhausted, and honor explicit repeat and shuffle choices. Keep the queue visible. |
| Player cannot start | Distinguish loading, buffering, blocked, unavailable and paused. Offer a visible Tap to play or Retry. Do not claim playback or count a successful listen until confirmed. Bound automatic skips to avoid loops. |
| Rapid changes, sign-in or private cover | Ignore stale player events and late responses. Do not reveal inaccessible audio, continue a stale queue or play over the studio. |

Implement in PlayerContext, GlobalPlayer, SongHeroVideo and the actual Play entry points. Preserve each recording identity, not just the song slug. Drive controls and lyrics from confirmed media events. Test with controlled fixtures and then in real desktop and mobile browsers with permission and autoplay restrictions. Browser policy can require a user gesture.

## 6. Comments reliability

- **Reading** — Distinguish loading, zero published comments, offline, authentication failure and server error. Add retry, cancel requests on song changes, and reconcile a late read with posts made while loading. Never display a failed response as zero.
- **Writing** — Retain the existing sign-in requirement, moderation and 500-character limit. Add a counter, localized validation, pending state and duplicate-submit prevention. Preserve drafts on recoverable errors and through sign-in for the same song and user. Clear only after server confirmation. Show the new comment and update counts without refreshing.
- **Threads** — Validate that a parent belongs to the same song and is visible before saving. Keep replies grouped with their parent. Sort top-level comments on the server using Top or Newest with a stable ID tie-break. Load replies separately as needed. Use consistent counting rules and show reply totals. Test threads spanning more than 200 records.
- **Identity and likes** — Resolve author identity from authenticated server data. Move profile repair writes out of normal comment reads. Use atomic like and unlike operations, reconcile optimistic UI with server responses, and roll back failed updates. Review query plans before adding indexes.
- **Covers** — Keep SongDetailComments and the community thread separate. Label which recording is being discussed. Check deep links, switching versions, private covers and returning to the original. Avoid changing playback merely to read a different discussion.
- **Validation** — Use a test database and two test accounts. Verify refresh persistence, concurrent likes, reply expansion, repeated taps, expired sessions, moderation rejection, network failures, long Maithili input and IME composition. Never seed test comments on live songs.

## 7. Speed and navigation

1. Establish baseline on a production build. Record five cold and five warm runs per route for desktop and throttled mobile. Time home → detail, detail → Back, category switch, Play → media starts, and comment read and write. Record server query duration, transferred bytes, first visible content, failed requests and device profile. Separate provider startup from app latency.
2. Add route-level loading states and independent boundaries for categories, recommendations, comments and below-fold shelves. Reuse a request-scoped song lookup for metadata and the page. Keep private cover authorization outside shared caches.
3. Reduce data work. Request only displayed home counters. Avoid running a second popular-song query just for fallback. Fetch a bounded group of independent feed rows concurrently, retaining stable order and cursor behavior. Check whether recommendation scoring needs complete lyrics for all 250 candidates before reducing projection. Keep existing public row caching and isolate personal data.
4. Give the leading image explicit dimensions and responsive sizes. Prioritize only visible hero art. Lazy-load later images and inactive players. Avoid duplicate video initialization and reduce repeated lyric parsing on time updates. Profile playback renders before splitting shared context.
5. Preserve framework links for internal navigation. Prefetch likely destinations on intent within a measured data budget. Avoid preloading every infinite-feed link. Provide immediate pressed and pending states, keyboard activation and clear retry. Verify all links originating on the two pages, including external destinations and return paths.

### Proposed release targets, not current measurements

| Metric | Target and evidence |
|---|---|
| Visual response | Pressed or pending state within 100ms. No blank navigation on slow links. |
| Warm navigation | Song heading or first useful home row within 800ms median on the agreed test profile. Report cold results separately. |
| Page experience | Aim for LCP ≤ 2.5s, INP ≤ 200ms and CLS ≤ 0.1 at the 75th percentile when field data is available. Report lab results separately. |
| Playback | One active player, no duplicated advances or background overlap across ten consecutive transitions. All blocked starts recoverable. |
| Comments | No lost drafts in tested failure cases, no duplicate posts on repeated submit, correct counts after refresh, no cross-song or cross-cover leakage. |
| Layout | No clipped Devanagari, obscured controls or horizontal page overflow at 320, 390, 768, 1024, 1366 and 1440px, plus 200% zoom. |

## 8. Delivery order and sign-off

| Step | Deliverable | Exit check |
|---|---|---|
| 1. Baseline | Route and playback traces, screenshot set, link inventory, comment fixtures | Reproduce issues and document any environment blockers. |
| 2. Shared foundations | Scoped theme, header, loading states and efficient data reads | Search and navigation work in all languages. Other routes retain their existing behavior. |
| 3. Playback | Unified end handling, queue and permission recovery | Pass original, cover, repeat, shuffle, blocked start, navigation and rapid-click cases. |
| 4. Home | Spotlight, category rail, compact cards, personalized shelves | Reach a playable song on the first screen without layout shift. |
| 5. Detail and comments | Responsive reading layout, up-next control, comment API and thread states | Complete both original and cover journeys with keyboard, phone and desktop. |
| 6. Release review | Production build, lint changed files, regression suite, before/after report | Compare against targets, document remaining issues, and retain a rollback path for layout and API changes. |

After Phase 1, prioritize the remaining site using observed friction. Candidates include search spelling and Roman-script matching, artist pages, playlist management, community discovery, studio onboarding and account settings. Extend the shared patterns only after validating them on these two journeys.
