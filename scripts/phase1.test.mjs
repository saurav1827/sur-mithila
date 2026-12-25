// Run from web with node --test scripts/phase1.test.mjs. No network or live DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ObjectId } from 'mongodb';
import { nextIndex, nextSuggestion } from '../lib/queue.mjs';

const youtube = { slug: 'one', youtube: { video_id: 'one' } };
const audio = { slug: 'two', audio: { hosted_audio_url: 'fixture' } };

test('queue skips unavailable tracks and respects repeat and exhaustion', () => {
  const list = [youtube, {}, { ...audio, is_private: true }, audio];
  assert.equal(nextIndex(list, 0, false), 3);
  assert.equal(nextIndex(list, 3, false), -1);
  assert.equal(nextIndex(list, 3, true), 0);
  assert.equal(nextIndex([{}], 0, true), -1);
  assert.equal(nextIndex([], 0, true), -1);
  assert.equal(nextSuggestion(list, youtube), audio);
});

const require = createRequire(import.meta.url);
const code = require('next/dist/compiled/babel/core').transformSync(
  readFileSync(new URL('../app/api/comments/route.js', import.meta.url), 'utf8'),
  { plugins: [require('next/dist/compiled/babel/plugin-transform-modules-commonjs')] }
).code;

function fixture() {
  let userId = 'a';
  const docs = [];
  const matches = (d, q) => Object.entries(q).every(([key, val]) =>
    val?.$in ? val.$in.includes(d[key]) : String(d[key]) === String(val));
  const db = { collection(name) {
    if (name === 'users') return {
      findOne: async () => ({ name: 'Server name' }),
      find: () => ({ project: () => ({ toArray: async () => [] }) })
    };
    if (name === 'songs') return { findOne: async () => ({ slug: 'test' }) };
    assert.equal(name, 'comments');
    return {
      insertOne: async d => { d._id = new ObjectId(); docs.push(d); return { insertedId: d._id }; },
      findOne: async q => docs.find(d => matches(d,q)),
      countDocuments: async q => docs.filter(d => matches(d,q)).length,
      find(q) {
        let rows = docs.filter(d => matches(d,q));
        return {
          sort(spec) {
            rows.sort((a,b) => {
              for (const [key,dir] of Object.entries(spec)) {
                if (a[key] > b[key]) return dir;
                if (a[key] < b[key]) return -dir;
              }
              return 0;
            });
            return this;
          },
          limit(n) { rows = rows.slice(0,n); return this; },
          skip(n) { rows = rows.slice(n); return this; },
          toArray: async () => rows
        };
      },
      async findOneAndUpdate(q, update) {
        const doc = docs.find(d => matches(d,q));
        if (!doc) return null;
        if (update.$inc) doc.repliesCount++;
        else {
          const [remove, minus, plus] = update[0].$set.likedBy.$cond;
          const voter = plus.$setUnion[1][0];
          assert.equal(minus.$setDifference[1][0], voter);
          assert.equal(update[1].$set.likes.$size, '$likedBy');
          const voters = new Set(doc.likedBy);
          if (remove === true || (remove.$in && voters.has(voter))) voters.delete(voter);
          else voters.add(voter);
          doc.likedBy = [...voters];
          doc.likes = voters.size;
        }
        return doc;
      }
    };
  }};
  const mocks = {
    'next/server': { NextResponse: Response }, mongodb: { ObjectId },
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '../../../lib/mongodb': { getDatabase: async () => db },
    '../../../lib/ai-agents': { moderateComment: async text => ({ isSafe: text !== 'blocked' }) },
    '../../../lib/notification-service': { dispatchMentions: async () => {}, createNotification: async () => {} }
  };
  const handlers = {};
  new Function('exports', 'require', code)(handlers, id => mocks[id]);
  return { docs, login(id) { userId = id; },
    post: data => handlers.POST({ json: async () => ({ songId:'s', text:'मैथिली', ...data }) }),
    like: (commentId, action) => handlers.PATCH({json:async () => ({ commentId, action })}),
    get: async query => (await handlers.GET({url:'http://fixture/?songId=s&' + query})).json()
  };
}

test('authorization, moderation, limits, author identity and valid thread parents', async () => {
  const f = fixture();
  f.login(null);
  assert.equal((await f.post()).status, 401);
  f.login('a');
  assert.equal((await f.post({ text:'blocked' })).status, 403);
  assert.equal((await f.post({ text:'a'.repeat(501) })).status, 400);
  const root = (await (await f.post({authorName:'fake'})).json()).comment;
  assert.equal(root.authorName, 'Server name');
  assert.equal((await f.post({ parentId:root._id, songId:'wrong' })).status,404);
  const reply = (await (await f.post({parentId:root._id})).json()).comment;
  assert.equal((await f.post({parentId:reply._id})).status,404);
  assert.equal(f.docs.length, 2);
});

test('top and newest sorting, full threads and counts across 200+ records', async () => {
  const f = fixture();
  for (let i=0;i<205;i++) await f.post({text:String(i)});
  const id = String(f.docs[0]._id);
  await f.post({parentId:id});
  await f.like(id,'like');
  const top = await f.get('sort=top');
  assert.equal(top.total,206);
  assert.equal(top.comments[0]._id,id);
  assert.equal(top.comments.length,21);
  assert.equal(top.comments.at(-1).parentId,id);
  assert.equal((await f.get('sort=newest')).comments[0].text,'204');
  assert.equal((await f.get('sort=newest&page=10')).hasMore,false);
});

test('idempotent likes, unlike, authenticated viewer and missing comment', async () => {
  const f = fixture();
  const id = (await (await f.post()).json()).comment._id;
  await Promise.all([f.like(id,'like'), f.like(id,'like')]);
  f.login('b');
  await f.like(id,'like');
  assert.equal((await f.get('')).comments[0].likes,2);
  await f.like(id,'unlike');
  const item = (await f.get('')).comments[0];
  assert.equal(item.isLiked,false);
  assert.equal(item.likes,1);
  assert.equal((await f.like(String(new ObjectId()), 'like')).status,404);
});
