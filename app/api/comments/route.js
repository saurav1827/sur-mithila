import { NextResponse } from 'next/server';
import { auth, currentUser } from '@clerk/nextjs/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '../../../lib/mongodb';
import { moderateComment } from '../../../lib/ai-agents';
import { createNotification, dispatchMentions } from '../../../lib/notification-service';

export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
    }

    const data = await request.json().catch(() => ({}));
    if (typeof data.songId !== 'string' || !data.text || !data.songId || typeof data.text !== 'string' || data.text.trim().length === 0) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    if (data.text.length > 500) {
      return NextResponse.json({ success: false, error: 'Comment too long (max 500 characters)' }, { status: 400 });
    }

    // AI Comment Moderation Pipeline
    const moderationResult = await moderateComment(data.text);

    if (!moderationResult.isSafe) {
      return NextResponse.json({ 
        success: false, 
        error: 'Comment blocked by AI moderator.',
        reason: moderationResult.reason 
      }, { status: 403 });
    }

    const db = await getDatabase();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    const parentId = data.parentId ? String(data.parentId) : null;
    if (parentId && (!ObjectId.isValid(parentId) || !await db.collection('comments').findOne({
      _id: new ObjectId(parentId), songId: data.songId, parentId: null, status: 'published'
    }, { projection: { _id: 1 } }))) {
      return NextResponse.json({ error: 'This discussion is no longer available.' }, { status: 404 });
    }

    const profile = await db.collection('users').findOne({ id: userId });
    const clerkUser = !profile?.name || profile.name === 'Community Member' ? await currentUser() : null;
    const authorName = clerkUser?.fullName || clerkUser?.username || profile?.name || 'Member';
    const authorAvatar = profile?.avatar || clerkUser?.imageUrl || null;
    const song = await db.collection('songs').findOne({ id: data.songId }, { projection: { slug: 1 } });
    const targetUrl = '/songs/' + encodeURIComponent(song?.slug || data.songId) + '#discussion';

    const comment = {
      songId: data.songId,
      parentId,
      text: data.text.trim(),
      userId,
      authorName,
      authorAvatar,
      likes: 0,
      likedBy: [],
      repliesCount: 0,
      createdAt: new Date().toISOString(),
      status: 'published'
    };

    const result = await db.collection('comments').insertOne(comment);

    // If this is a reply, increment the parent comment's repliesCount and notify author
    if (parentId && ObjectId.isValid(parentId)) {
      try {
        const parentDoc = await db.collection('comments').findOneAndUpdate(
          { _id: new ObjectId(parentId) },
          { $inc: { repliesCount: 1 } },
          { returnDocument: 'after' }
        );

        if (parentDoc?.userId && parentDoc.userId !== userId) {
          createNotification({
            recipientId: parentDoc.userId,
            actorId: userId,
            actorName: authorName,
            actorAvatar: authorAvatar,
            type: 'comment_reply',
            resourceId: data.songId,
            resourceTitle: 'गीतक टिप्पणी',
            textPreview: data.text,
            targetUrl
          }).catch(console.error);
        }
      } catch (err) {
        console.error('Failed to increment parent repliesCount & notify:', err);
      }
    }

    // Dispatch any @mentions found in the comment text
    dispatchMentions({
      text: data.text,
      actorId: userId,
      actorName: authorName,
      actorAvatar: authorAvatar,
      resourceId: data.songId,
      resourceTitle: 'गीत चर्चा',
      targetUrl
    }).catch(console.error);

    return NextResponse.json({
      success: true,
      id: result.insertedId,
      comment: { ...comment, _id: result.insertedId.toString() }
    });
  } catch (error) {
    console.error('[Comments API] Error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const songId = searchParams.get('songId');

  if (!songId) {
    return NextResponse.json({ success: false, error: 'Missing songId' }, { status: 400 });
  }

  try {
    const { userId: currentUserId } = await auth();
    const db = await getDatabase();
    if (!db) return NextResponse.json({ success: false, error: 'DB down' }, { status: 503 });

    const page = Math.max(0, Math.min(10000, parseInt(searchParams.get('page'), 10) || 0));
    const size = 20;
    const filter = { songId, status: 'published' };
    const collection = db.collection('comments');
    const sort = searchParams.get('sort') === 'newest'
      ? { createdAt: -1, _id: -1 } : { likes: -1, createdAt: -1, _id: -1 };
    // Page whole conversations so an older parent is never dropped from a reply.
    const [parents, total] = await Promise.all([
      collection.find({ ...filter, parentId: null }).sort(sort).skip(page * size).limit(size + 1).toArray(),
      collection.countDocuments(filter),
    ]);
    const hasMore = parents.length > size;
    const roots = parents.slice(0, size);
    const replies = roots.length ? await collection.find({
      ...filter, parentId: { $in: roots.map(c => c._id.toString()) }
    }).sort({ createdAt: 1, _id: 1 }).toArray() : [];
    const rawComments = [...roots, ...replies];

    const userIds = [...new Set(rawComments.map((c) => c.userId).filter((id) => id && !id.startsWith('anon')))];
    const users = userIds.length
      ? await db.collection('users').find({ id: { $in: userIds } }).project({ id: 1, name: 1, avatar: 1 }).toArray()
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const comments = rawComments.map((c) => {
      const u = userMap.get(c.userId);
      const likedBy = Array.isArray(c.likedBy) ? c.likedBy : [];

      const authorName = (c.authorName && c.authorName !== 'Community Member')
        ? c.authorName
        : (u?.name || 'Member');
      const authorAvatar = c.authorAvatar || u?.avatar || null;

      return {
        _id: c._id.toString(),
        songId: c.songId,
        parentId: c.parentId || null,
        text: c.text,
        userId: c.userId,
        authorName,
        authorAvatar,
        likes: typeof c.likes === 'number' ? c.likes : likedBy.length,
        isLiked: currentUserId ? likedBy.includes(currentUserId) : false,
        repliesCount: c.repliesCount || 0,
        createdAt: c.createdAt || new Date().toISOString(),
      };
    });

    return NextResponse.json({ comments, total, hasMore });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 });
    }

    const { commentId, action } = await request.json().catch(() => ({}));
    if (!commentId || !ObjectId.isValid(commentId)) {
      return NextResponse.json({ success: false, error: 'Invalid commentId' }, { status: 400 });
    }

    const db = await getDatabase();
    if (!db) return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });

    if (!['like', 'unlike', 'toggle'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
    const voters = { $ifNull: ['$likedBy', []] };
    const remove = action === 'toggle' ? { $in: [userId, voters] } : action === 'unlike';
    const updated = await db.collection('comments').findOneAndUpdate(
      { _id: new ObjectId(commentId), status: 'published' },
      [
        { $set: { likedBy: { $cond: [remove,
          { $setDifference: [voters, [userId]] }, { $setUnion: [voters, [userId]] }
        ] } } },
        { $set: { likes: { $size: '$likedBy' } } },
      ],
      { returnDocument: 'after', projection: { likes: 1, likedBy: 1 } }
    );
    if (!updated) return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    return NextResponse.json({ success: true, likes: updated.likes, isLiked: updated.likedBy.includes(userId) });
  } catch (error) {
    console.error('[Comments PATCH Like Error]:', error);
    return NextResponse.json({ success: false, error: 'Failed to update like' }, { status: 500 });
  }
}
