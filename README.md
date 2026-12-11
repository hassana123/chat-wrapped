# Hassana × Assad · Dating Wrapped

A private, swipeable recap built from `data/_chat.txt`.

```
npm install
npm run dev        # http://127.0.0.1:3000
npm test           # parser, counting rules, quote checks, soundtrack timing
```

## Where things come from
- **Chat**: `data/_chat.txt` (copied from the WhatsApp export). The browser's worker fetches it from `/api/chat`, which only answers same-origin requests on 127.0.0.1/localhost, and analyses it in the browser. Nothing is cached or stored; it is re-analysed every time the recap opens.
- **Memories**: `data/memories.json`, the `memories` records previously read (read-only) from the forFun Supabase project. Photos and videos load from their public Supabase storage URLs.
- **Soundtrack**: the playlist "Sounds Like Us ❤", embedded with the YouTube IFrame Player API using only the playlist ID, so YouTube plays the tracks in playlist order. It starts playing as the page loads. Browsers block sound until the visitor first taps or presses a key, so if sound is blocked it plays muted and turns the sound on at the first tap (Begin Wrapped counts). The player sits outside the slides, so swiping never restarts a song. Each track plays for up to 60 seconds, fades over the last 4 seconds, then moves to the next; pausing or buffering stops the timer. If YouTube won't play a track in the embed, it skips it, and the bar and the player panel always link to the playlist in YouTube Music.

## Counting rules
Media records (with any caption), album headers, calls, deleted messages and WhatsApp notices are removed first. Talking stage: 28 Jun – 9 Sep 2025. Relationship: 10 Sep 2025 – 10 Dec 2026, inclusive. Times are as printed in the export.

## Editing
- Highlighted exchanges: `lib/curation.ts`. Each line is a fragment matched against the real message; anything that doesn't match is left out.
- The letter is editable on its slide (saved on this device); its default text is in `lib/story.ts`.

`data/` is git-ignored.

## Make your own (the generator)

`/make` turns anyone's WhatsApp export into a Wrapped, and `/w` plays it.

- **Upload:** a `.zip` or `.txt` from WhatsApp's "Export chat → Without media". iPhone and Android formats, day-first or month-first dates, 12- or 24-hour clocks.
- **Choices:**
  - the two people and the names to show
  - date range and an optional "official" date
  - mode: couple, situationship, friends or family
  - mood: romantic, funny, unhinged or calm
  - colour style and which sections to include
  - an optional YouTube or YouTube Music playlist, a custom award, a letter and the closing line
- **Review:** every highlight and award is listed and can be unticked before sharing. Highlights are real messages, word for word, picked by fixed rules: the first message, the first "love you", the lines that got the biggest laughs, the sweetest texts and the all-caps moments. No AI service sees the chat.
- **Privacy:**
  - The chat is read in a Web Worker inside the browser and is never uploaded. "Forget this chat" clears it.
  - The share link holds only the numbers and the kept highlights. That data is compressed and encrypted with AES-GCM, and it sits in the `#fragment` part of the link, which browsers never send to a server. Nothing is stored on any server.
  - An optional passcode derives the key with PBKDF2, so the link alone can't open the Wrapped.
- **Hosting:** to share links with other people, the app has to run somewhere they can reach. `npm run build`, then deploy to any Next.js host. `/` (the Hassana × Assad Wrapped) only works on this computer, because `data/` is never deployed.

## Routes

- **`/`**: the Wrapped Studio, where anyone can turn their own chat into a Wrapped. `/make` redirects here.
- **`/w/<slug>`**: plays a shared, encrypted Wrapped for 24 hours after the link is created.
- Set `CRON_SECRET` in Vercel production to enable the daily cleanup of expired encrypted files in the share-link bucket. The viewer stops serving each link at its own 24-hour deadline. An attempt to open an expired short link also triggers cleanup for that link.
- **`/ours`**: the Hassana × Assad Wrapped. Nothing links to it, and it asks for a key first. The key lives in `.env.local` as `WRAPPED_KEY`, which is git-ignored and never sent to the browser. It is checked on the server; a correct key sets a 30-day httpOnly cookie. The chat data (`/api/chat`) also requires that cookie and only answers on this computer. To change the key, edit `.env.local` and restart. Every unlocked device then has to enter the new key.

## Deploying `/ours` (Vercel)

The chat export and memory records are stored in the **private** `wrapped-private` bucket of the forFun Supabase project. The server reads them with the service-role key, which is never sent to the browser. The chat is sent to the browser only after the key has been entered, gzip-compressed (about 1.3 MB). Locally, without these settings, `data/` is used instead.

Set these in Vercel → Project → Settings → Environment Variables:

| Name | Value |
|---|---|
| `WRAPPED_KEY` | the key for `/ours` |
| `SUPABASE_URL` | forFun's Supabase URL (same as its `NEXT_PUBLIC_SUPABASE_URL`) |
| `SUPABASE_SERVICE_ROLE_KEY` | forFun's service-role key. Do **not** add a `NEXT_PUBLIC_` prefix. |

To update the stored chat, upload a new `_chat.txt` to the `wrapped-private` bucket (Supabase dashboard → Storage), replacing the old one.

## AI slang analysis (studio)

When "Explain our slang with AI" is on (the default), the studio sends **only** the slang candidates to `/api/analyze`: the most-used non-everyday words, with up to 3 real example messages each, and the two people shown as "A" and "B". The whole chat is never sent. The server asks an AI model (Groq’s free plan by default) which candidates are slang and what each means. It then keeps only terms that are on the list, with example messages that really exist. Counts always come from the chat, and observations that contain numbers are dropped. Nothing is stored.

Supported imports: WhatsApp (.zip/.txt), Instagram and Messenger (Meta JSON download), Telegram (result.json), Discord (DiscordChatExporter JSON/CSV), Snapchat (chat_history.json), LINE (.txt), SMS Backup & Restore (.xml) and any CSV with date, sender and message columns. When an export holds many chats, the studio asks which one.

Add to Vercel's Environment Variables: `GROQ_API_KEY`, a free key from https://console.groq.com/keys (no card needed). Optional: `AI_MODEL` (default: `openai/gpt-oss-120b`, falling back to `openai/gpt-oss-20b` and `qwen/qwen3.8-27b` if Groq retires one) and `AI_MAX_CHARS` (default 14,000 for Groq, to stay inside the free plan's per-minute limit). For another OpenAI-style provider set `AI_API_KEY`, `AI_BASE_URL` and `AI_MODEL`; `OPENAI_API_KEY` still works and is used only when no other key is set. If no key is set, the key is wrong, or the free limit is reached, the Wrapped still works and shows most-used words instead.
