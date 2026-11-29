/**
 * What the assistant is told and what it may call (PLAN 44i-2g-0): the
 * server's guide and its tool list, moved out of `youtube-mcp.js` unchanged.
 *
 * Why it moved. The server was 93,882 bytes of the 100 KB ceiling that
 * `npm run sizes` holds (44i-2e-2), and Vimeo (44i-2g) comes next with its
 * own tools and guide lines. The guide and the list are the one part of the
 * server that is a description and not a behaviour: they answer
 * `initialize` and `tools/list` and nothing else reads them, so they leave
 * as one piece and the server keeps every line that does something.
 *
 * Two constants came with them because the list is their first reader:
 * `PRIVACY`, the three privacy values an upload may name (the server still
 * checks against it, so it imports it back), and `FOLDER_SHARED`, which
 * fields of a `queue_folder` call are shared by every film (the server's
 * queueFolder reads it too). Their values are as they were.
 */
import { CAPTION_UNITS } from './captions.js';
import { COMMENT_TOOLS } from './comments.js';
import { MANIFEST_STATUS } from './manifest.js';
import { VIMEO_TOOLS } from './vimeo.js';
import { TIKTOK_TOOLS } from './tiktok.js';

export const PRIVACY = ['private', 'unlisted', 'public'];
export const FOLDER_SHARED = ['description', 'tags', 'privacy', 'category_id', 'made_for_kids', 'language', 'playlist_id', 'music', 'credits', 'short'];

export const GUIDE = `You manage the owner's YouTube channel through sendreel (the owner is the person you are working for).

- Uploads go up PRIVATE unless you pass privacy. Make a video unlisted or public, or schedule it (publish_at), or run release_plan, only when the owner said so in this conversation. A scheduled video is private until its time; YouTube only schedules a private video.
- Before uploading, say what you will upload: the file, the title, the privacy. Credit the music's source in the description when the owner has one (where a recording came from and its date).
- Credits: when settings.json has a credits line, every new upload's description ends with it (and each other language's). If the line holds {music}, pass music (the title of the piece); for a film with other music pass a credits line of its own, or credits: false only when the owner said the film needs none.
- Chapters: pass chapters (lines like "0:00 Intro", or { at, title }) and they go into the description as YouTube reads them: first at 0:00, three or more, each ten seconds or longer. update_video with chapters replaces the old list.
- Captions: an upload's captions (.srt or .vtt, with a language) are added once it is up; add_captions adds one to a video already up. Each costs 400 quota units, so say so first.
- Other languages: localizations ({"es": {"title", "description"}}) need the video's own language (language).
- If a file has a sidecar card beside it (<file without extension>.youtube.json), upload_video, queue_upload and replace_video read it for any field the call leaves out (call wins); unknown fields in the card are refused.
- upload_video answers within about 45 seconds: a short film is done by then; a long one answers "uploading" and carries on. Check it with upload_status. If an upload stops (the computer slept, the app closed), ask upload_video again with the same file and title: it carries on where it stopped and never makes a second copy unless you pass again: true.
- A job in state "queued" (from queue_upload, replace_video, or from upload_video hitting YouTube's daily upload limit or quota) is NOT a failure: this computer's hourly drain finishes it on its own after not_before (shown in the settings time zone) and shows a notification when done or failed. Do not retry it by hand.
- Shorts: pass short: true (or "short": true in the card) and the film is held to YouTube's rule, measured from the file: 3:00 or less, square or vertical (a landscape film, such as most best.mp4 clips from reelreader, is refused: cut a 9:16 copy first); #Shorts is added to the description unless the title or description has it. A short, tall film uploaded without short: true is still a Short on YouTube; its job says so under shorts. A Short over a minute with a Content ID claim on its music is blocked everywhere, so say so when the music is not the owner's or CC.
- queue_folder queues every film directly in a folder (each one's card wins over the call's shared fields; title_from_name makes a title from a file name with no card). Run it with dry_run: true first and show the owner the list. One refused film queues nothing unless skip_refused: true; films already queued or up are left alone. Then release_plan can space them out.
- Use queue_upload to line up several films without uploading them immediately, and replace_video to queue a re-rendered file carrying the old video's title, description, tags, category and playlists (without deleting or changing the old video; deleting stays in YouTube Studio).
- Use manifest (with sync: true to pull all pages from the channel, 1 quota unit a page, including views and likes) and mark_video to track which videos are ok, need rerecord, are queued, replaced or removed.
- YouTube processes a video for a few minutes after the upload; its upload_status in list_videos says when it is "processed".
- analytics: watch time, average view, retention (who is still watching at each tenth of the film and the steepest drop) and traffic sources for one video (video_id or key, plus the search terms that found it), or the channel's videos by watch time. Dates are YouTube's, in Pacific time, the last 28 days by default; numbers arrive a day or three late. It needs the owner to have run login --add analytics once; if it says so, pass that on, do not retry.
- comments: the comments on one video (video_id or key) or the whole channel, newest first; unanswered: true keeps the threads nobody on the channel has replied to, held: true the ones YouTube holds for review. reply_comment posts in public under the channel's name and cannot be taken back here: show the owner the comment and your words first, and reply only when the owner said so in this conversation (50 quota units each). Both need the owner to have run login --add comments once; if a tool says so, pass that on.
- Deleting is not here on purpose: tell the owner to delete in YouTube Studio.
- Vimeo, a preview in this release (the vimeo_ tools, after the owner ran vimeo-login once): vimeo_upload goes up ONLY ME (privacy nobody) unless the owner said otherwise in this conversation, and resumes like upload_video when asked again with the same file and title. showcase_id puts it in a showcase (vimeo_showcases lists them; vimeo_create_showcase makes one, only-me unless the owner said public). Vimeo transcodes for a few minutes after the bytes are up: vimeo_status with the video_id says when it plays. If a tool says the token lacks a scope or Vimeo is not signed in, pass that on: the token is made by hand on Vimeo's site and never passes through you. A free Vimeo account holds 3 GB of private films; vimeo_account shows the space left. Deleting is on vimeo.com.
- TikTok drafts, a preview in this release (the tiktok_ tools, after the owner ran tiktok-login once): tiktok_upload sends a film to the owner's TikTok inbox as a DRAFT and posts nothing; tell the owner to open the inbox notification in the TikTok app to finish and post it there (tiktok_status with the job says when it has arrived). TikTok holds at most five waiting drafts a day, so send one only when the owner asked for that film on TikTok, and never again: true unless the owner wants a second draft. If a tool says TikTok is not signed in or lacks a scope, pass that on.
- Quota: 100 uploads a day; an update, thumbnail or playlist change costs 50 of 10,000 a day (release_plan costs 50 per live video updated, 0 per queued job — state the cost first); reading (and each manifest sync page or playlist scan) costs 1.`;

const str = { type: 'string' };
/* The parts of the description and the other languages (44i-2b), shared by uploads and update_video. */
const wordProps = {
  chapters: { description: 'Chapters written into the description: lines like "0:00 Intro" (one string or a list), or [{ at: "1:30" or seconds, title }]. First at 0:00, three or more, each ten seconds or longer.', anyOf: [str, { type: 'array', items: { anyOf: [str, { type: 'object', properties: { at: { anyOf: [str, { type: 'number' }] }, title: str } }] } }] },
  music: { ...str, description: 'The title of the piece of music, for a credits line in settings.json that holds {music}.' },
  credits: { description: 'This upload\'s own credits line instead of the one in settings.json, or false for none.', anyOf: [str, { type: 'boolean' }] },
  localizations: { type: 'object', description: 'Title and description in other languages: {"es": {"title": "...", "description": "..."}}; needs language. A language without a description gets the default one. On update_video, null for a language removes it.', additionalProperties: { anyOf: [{ type: 'object', properties: { title: str, description: str } }, { type: 'null' }] } },
};
const uploadProps = {
  file: { ...str, description: 'Full path to the video file on this computer.' },
  title: { ...str, description: 'At most 100 characters (may come from <file>.youtube.json).' },
  description: str,
  tags: { type: 'array', items: str },
  privacy: { type: 'string', enum: PRIVACY, description: 'Default private. Only another value when the owner asked for it.' },
  publish_at: { ...str, description: 'Schedule: an ISO 8601 time in the future; the video stays private until then.' },
  category_id: { ...str, description: 'YouTube category id; default from settings.json (categoryId, else 22 People & Blogs). 10 is Music, 24 Entertainment, 1 Film & Animation.' },
  made_for_kids: { type: 'boolean', description: 'Default false.' },
  language: { ...str, description: 'e.g. en' },
  playlist_id: { ...str, description: 'Add it to this playlist once it is up.' },
  thumbnail: { ...str, description: 'Full path to a .jpg or .png (16:9, at most 2 MB) to set once it is up.' },
  key: { ...str, description: 'Optional short film id (e.g. "hymn-to-the-dawn") recorded in the channel manifest.' },
  replaces: { ...str, description: 'Optional existing video id this upload replaces in the manifest.' },
  again: { type: 'boolean', description: 'Upload a second copy of a file already up with this title.' },
  short: { type: 'boolean', description: 'A YouTube Short: refused unless the file is 3:00 or less and square or vertical (measured from it); #Shorts added to the description.' },
  ...wordProps,
  captions: { type: 'array', description: 'Caption files to add once it is up (400 quota units each): a path, or { file, language, name, draft }. language defaults to the upload\'s.', items: { anyOf: [str, { type: 'object', required: ['file'], properties: { file: str, language: str, name: str, draft: { type: 'boolean' } } }] } },
};
const LISTED = [
  ...COMMENT_TOOLS,
  ...VIMEO_TOOLS,
  ...TIKTOK_TOOLS,
  {
    name: 'analytics',
    description: "How videos are watched (YouTube Analytics, after login --add analytics): for one video (video_id or the manifest's key) its views, watch minutes, average view, share watched, retention at each tenth of the film with the steepest drop, traffic sources and the search terms that found it; with no video, the channel's totals, its videos by watch time and its traffic sources. Dates in Pacific time, as YouTube counts them: the last 28 days unless days or start/end say otherwise. Read-only; costs 1 Data API unit for a named video's title and length.",
    inputSchema: {
      type: 'object',
      properties: {
        video_id: str, key: { type: 'string', description: "A manifest key in place of video_id." },
        days: { type: 'integer', minimum: 1, description: 'Days ending today (or end), 28 by default.' },
        start: { type: 'string', description: 'First day, YYYY-MM-DD (Pacific).' }, end: { type: 'string', description: 'Last day, YYYY-MM-DD (Pacific), today by default.' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: "The channel's top videos by watch time, 25 by default." },
        detail: { type: 'boolean', description: 'All 100 retention points, not eleven.' },
      },
    },
  },
  { name: 'channel', description: 'The signed-in channel: its name, link, subscribers, views and video count.', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_videos', description: "The channel's latest uploads, newest first: id, link, title, privacy, schedule, processing state, views.", inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 50, description: 'How many (default 10).' } } } },
  {
    name: 'upload_video',
    description: 'Upload a video file from this computer (reads <file>.youtube.json sidecar for omitted fields; call wins). Private unless privacy says otherwise. Resumes an interrupted upload of the same file and title. If YouTube answers with the daily upload limit or quota, queues the job for automatic retry on the Mac instead of failing.',
    inputSchema: { type: 'object', required: ['file'], properties: uploadProps },
  },
  {
    name: 'queue_upload',
    description: 'Save a video upload job in state "queued" without uploading yet (reads <file>.youtube.json sidecar for omitted fields; call wins); this computer drains the queue on its own. Refuses if the same file and title is already queued or up.',
    inputSchema: { type: 'object', required: ['file'], properties: uploadProps },
  },
  {
    name: 'queue_folder',
    description: 'Queue every film directly in a folder (MP4, MOV, WebM...; not its subfolders), in name order, each judged as queue_upload would. Each film\'s <file>.youtube.json card wins over the shared fields given here. If any film is refused nothing is queued, unless skip_refused. Films already queued or up with the same title are left alone. Run with dry_run first.',
    inputSchema: {
      type: 'object', required: ['folder'],
      properties: {
        folder: { ...str, description: 'Full path to the folder on this computer.' },
        dry_run: { type: 'boolean', description: 'List what would be queued and what is refused, queue nothing.' },
        skip_refused: { type: 'boolean', description: 'Queue the films that pass even when others are refused.' },
        title_from_name: { type: 'boolean', description: 'A film with no title in its card is titled from its file name ("hymn-to-the-dawn.mp4" -> "Hymn to the dawn").' },
        ...Object.fromEntries(FOLDER_SHARED.map((k) => [k, uploadProps[k]])),
      },
    },
  },
  {
    name: 'replace_video',
    description: 'Read an old video (snippet, status and playlists) and queue a replacement upload of a new file with the old title, description, tags, category, playlists and manifest key (unless overridden by call or <file>.youtube.json sidecar), privacy private, replaces = old video_id. Never deletes or modifies the old video.',
    inputSchema: {
      type: 'object',
      required: ['video_id', 'file'],
      properties: {
        video_id: { ...str, description: 'Existing video id being replaced.' },
        ...uploadProps,
      },
    },
  },
  { name: 'upload_status', description: 'How the uploads are going (or one, by its job id): MB sent, queued jobs with not_before in the settings time zone (not a failure; this computer finishes them on its own — do not retry by hand), done, failed and why, the link once up.', inputSchema: { type: 'object', properties: { job: str } } },
  {
    name: 'update_video',
    description: "Change a video's title, description, chapters, credits, other languages, tags, category, privacy or schedule. Only the fields you pass change; new chapters replace the old list.",
    inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: str, title: str, description: str, tags: { type: 'array', items: str }, category_id: str, language: str, privacy: { type: 'string', enum: PRIVACY }, publish_at: { ...str, description: 'ISO time to go public; empty string to unschedule.' }, made_for_kids: { type: 'boolean' }, ...wordProps } },
  },
  {
    name: 'add_captions',
    description: `Add a caption track to a video already up, from an .srt or .vtt file on this computer (${CAPTION_UNITS} quota units).`,
    inputSchema: { type: 'object', required: ['video_id', 'file', 'language'], properties: { video_id: str, file: str, language: { ...str, description: 'e.g. en, es, pt-BR' }, name: { ...str, description: 'The track\'s name as viewers see it (optional).' }, draft: { type: 'boolean', description: 'Keep it hidden from viewers until published in Studio.' } } },
  },
  { name: 'list_captions', description: "A video's caption tracks: id, language, name, draft (50 quota units).", inputSchema: { type: 'object', required: ['video_id'], properties: { video_id: str } } },
  {
    name: 'release_plan',
    description: 'Schedule a release across private live videos and queued upload jobs, one slot apart at a clock time in the settings time zone (the computer\'s own unless settings.json names one). Only run this without dry_run when the owner asked for that release in this conversation. Live video updates cost 50 quota units each (queued jobs cost 0); YouTube only schedules a private video.',
    inputSchema: {
      type: 'object',
      required: ['start'],
      properties: {
        keys: { type: 'array', items: str, description: 'Manifest keys of videos or queued jobs to schedule in order.' },
        video_ids: { type: 'array', items: str, description: 'YouTube video ids to schedule in order.' },
        start: { ...str, description: 'First release date (YYYY-MM-DD, in the settings time zone).' },
        every: { type: 'number', description: 'Hours between slots (default 24).' },
        at: { ...str, description: 'Clock time HH:MM in the settings time zone (default "10:00").' },
        privacy: { type: 'string', enum: PRIVACY, description: 'Target release privacy (default "public"; YouTube schedules private videos to become public).' },
        dry_run: { type: 'boolean', description: 'Return the computed plan and quota cost without changing anything.' },
      },
    },
  },
  { name: 'set_thumbnail', description: "Set a video's thumbnail from a .jpg or .png on this computer (needs the channel phone-verified).", inputSchema: { type: 'object', required: ['video_id', 'file'], properties: { video_id: str, file: str } } },
  { name: 'list_playlists', description: "The channel's playlists: id, title, privacy, how many videos.", inputSchema: { type: 'object', properties: {} } },
  { name: 'create_playlist', description: 'Make a playlist (private unless privacy says otherwise).', inputSchema: { type: 'object', required: ['title'], properties: { title: str, description: str, privacy: { type: 'string', enum: PRIVACY } } } },
  { name: 'add_to_playlist', description: 'Add a video to a playlist.', inputSchema: { type: 'object', required: ['video_id', 'playlist_id'], properties: { video_id: str, playlist_id: str } } },
  {
    name: 'manifest',
    description: 'Show the channel manifest table (key, title, id, privacy, views, likes, status, replacedBy), optionally filtered by status. Pass sync: true to page through the whole channel (including views and likes) and merge without overwriting local fields; sync costs 1 quota unit a page (plus 1 per 50 videos).',
    inputSchema: { type: 'object', properties: { sync: { type: 'boolean', description: 'Page through all uploads on the channel first (1 unit a page).' }, status: { type: 'string', enum: MANIFEST_STATUS, description: 'Filter table rows by status.' } } },
  },
  {
    name: 'mark_video',
    description: 'Set local manifest fields (status, reason, replaced_by, notes, key) on one video by video_id or key, or set one status change across a list of video_ids.',
    inputSchema: {
      type: 'object',
      properties: {
        video_id: str,
        video_ids: { type: 'array', items: str, description: 'Batch update multiple video ids in one call.' },
        key: { ...str, description: 'Film id to look up (when no video_id) or to set (when video_id is given).' },
        status: { type: 'string', enum: MANIFEST_STATUS },
        reason: str,
        replaced_by: str,
        notes: str,
      },
    },
  },
];


/* What each tool does to the world, as MCP's tool annotations say it (2025-03-26 and later):
 * readOnlyHint (it changes nothing), destructiveHint (it can change or overwrite what is
 * already there, not only add), idempotentHint (asking twice does no more than once) and
 * openWorldHint (it reaches past this computer). A client reads them to ask the owner less:
 * Claude and others let a read-only tool through without a prompt and ask before a
 * destructive one, and Anthropic's directory expects every tool to carry them. They are
 * hints, never the guard: the guards stay in the server, and a client that ignores these
 * loses nothing that keeps the channel safe.
 *
 * "Destructive" here is wider than "deletes" (nothing here deletes): it is every tool that
 * changes what the channel already shows the world, or puts words in public under the
 * owner's name that cannot be taken back from here, because those are the calls an owner
 * would want asked about. So update_video, release_plan (privacy and schedules of live
 * videos), set_thumbnail, vimeo_update and reply_comment are destructive; an upload that
 * goes up private, a caption, a playlist or a showcase only add, and are not. The
 * scenario's `annotations` and `writeHints` lines hold this list; a tool added without an
 * entry here fails `annotations` (its hints come out undefined). */
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const LOCAL = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const ADD = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
const RESUMES = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }; // asked again, it carries on, never a second copy
const CHANGE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true };
const PUBLIC_WORDS = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true };
const HINTS = {
  analytics: ['Channel analytics', READ],
  channel: ['Channel', READ],
  list_videos: ['Latest videos', READ],
  upload_video: ['Upload a video (private)', RESUMES],
  queue_upload: ['Queue an upload', RESUMES],
  queue_folder: ['Queue a folder of films', RESUMES],
  replace_video: ['Queue a replacement', RESUMES],
  upload_status: ['Upload status', { ...READ, openWorldHint: false }],
  update_video: ["Change a video's details", CHANGE],
  add_captions: ['Add captions', ADD],
  list_captions: ['Caption tracks', READ],
  release_plan: ['Plan releases', CHANGE],
  set_thumbnail: ['Set a thumbnail', CHANGE],
  list_playlists: ['Playlists', READ],
  create_playlist: ['Make a playlist', ADD],
  add_to_playlist: ['Add to a playlist', ADD],
  manifest: ['Channel manifest', { ...LOCAL, openWorldHint: true }],
  mark_video: ['Mark a video', LOCAL],
  comments: ['Comments', READ],
  reply_comment: ['Reply to a comment (public)', PUBLIC_WORDS],
  vimeo_account: ['Vimeo account', READ],
  vimeo_upload: ['Upload to Vimeo (only me)', RESUMES],
  vimeo_status: ['Vimeo video status', READ],
  vimeo_update: ['Change a Vimeo video', CHANGE],
  vimeo_showcases: ['Vimeo showcases', READ],
  vimeo_create_showcase: ['Make a Vimeo showcase', ADD],
  vimeo_add_to_showcase: ['Add to a Vimeo showcase', RESUMES],
  // A TikTok draft lands in the owner's own inbox and shows nobody anything: it adds, and asked again resumes.
  tiktok_account: ['TikTok account', READ],
  tiktok_upload: ['Send a TikTok draft (inbox only)', RESUMES],
  tiktok_status: ['TikTok draft status', READ],
};
export const TOOLS = LISTED.map((t) => ({ ...t, annotations: { title: HINTS[t.name]?.[0], ...HINTS[t.name]?.[1] } }));
