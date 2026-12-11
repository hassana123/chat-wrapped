# Wrapped Studio

Wrapped Studio turns an exported chat into an interactive recap. It counts how people text, finds exchanges worth revisiting, and tells the story in a swipeable deck. Two-person chats get personal highlights and running jokes. Group chats focus on the biggest conversations, the people who shaped them, and the roles people played. Creators can preview their recap, make a 24-hour viewing link, and save the end cards as PNGs.

## Make a Wrapped

1. Open the studio at `/` and choose or drag in a chat export. If the export contains multiple conversations, select the chat to recap. The import needs messages from at least two senders.
2. Leave **Let AI decide** selected for relationship and mood. The studio preselects its suggestions after analysis. In the ready screen, you can turn off any suggestion and select one or more tags of your own without running the analysis again. Relationship tags include couple, situationship, friends, besties, family, and group. Moods include romantic, funny, unhinged, and soft.
3. Open **Personalize** if you want to change the dates, correct an ambiguous day/month order, rename a group, pick colours and sections, add a YouTube soundtrack, give a custom award, write a letter, or change the closing line.
4. Create the Wrapped, then open **Edit your story** to review the picks. Pin, hide, swap, or add highlights. Use **Wrong context** to rebuild a quote around the original message and add your own explanation.
5. Preview the deck or choose **Get link**. Add a passcode before making the link if you want viewers to enter one. Use the deck's side arrows, swipe gestures, or keyboard controls to move between slides.

### Supported exports

| App | Format |
| --- | --- |
| WhatsApp | Export Chat as text or ZIP. The in-app guide recommends exporting without media. |
| Instagram and Facebook Messenger | Meta's message export in JSON, typically inside a ZIP. Split files for the same conversation are combined. |
| Telegram | Telegram Desktop's machine-readable JSON export. |
| Discord | JSON or CSV from DiscordChatExporter. |
| Snapchat | JSON Chat History from My Data. |
| LINE | Exported chat text. |
| SMS and iMessage | Android SMS Backup & Restore XML, or a compatible CSV for iMessage. |
| Other chats | CSV with date or timestamp, sender, and message columns. |

### Your chat, from both sides

For a two-person chat, you can add a second export from the other participant. Pick the matching conversation if the file contains several. The studio uses distinctive shared texts to suggest which sender names refer to the same person and, when the matches agree, how far to shift the second file's clock. Confirm the mapping and review the combined conversation before creating a Wrapped.

The merge keeps messages unique to either export in chronological order. The review shows how many texts and otherwise empty days each file contributes, the duplicates removed, possible conflicts, and the final count. You can filter by export, see source records, and decide which version to keep when text or timestamps conflict. Unresolved messages can be kept as separate entries. If automatic matching finds too little overlap but the sender names match, you can confirm that both exports are from the same chat and review the combined records. The app keeps the original source references on-device.

The accepted conversation feeds the usual highlights, reply statistics, language, topics and awards. A merged Wrapped also measures who opened and closed conversations, who restarted the chat after a full day of quiet, who said goodnight first, the longest text, and how activity and message length changed by month.

## What appears in the recap

| Section | What viewers see |
| --- | --- |
| By the numbers | Message totals, who sent what, daily streaks and quiet periods, busy hours and days, activity by month, and interactive guesses. |
| How you talk | An emoji quiz, a compact summary of slang or signature phrases, and recurring observations when there is enough evidence. |
| What you talked about | Estimated main topics and the conversations they came from. |
| Highlights and running jokes | For two-person chats, real exchanges and repeated phrases, opening rituals, or familiar replies from different dates. |
| Biggest conversations and group dynamics | For groups, debates and lively threads, frequent back-and-forths, who sparked discussion or made people laugh, and cast roles backed by chat activity. |
| Amebo | For eligible friend and group recaps, possible gossip or news-sharing stretches. The counts are based on cues such as “did you hear” and “apparently.” |
| Awards and letter | Awards based on counted habits, an optional custom award, and a letter if the creator wrote one. |
| Closing and cards | A closing line, a chat personality based on measured habits, and downloadable summary cards. |

Available slides depend on the chat, selected sections, and the evidence the app finds. At the end, **Your year on one card** offers **Our year**, **Head to head** or **The cast** when available, and **Records**. The year card has Tiles, Poster, and Headline layouts. The browser draws the selected card and colour on a canvas and prepares a PNG. **Save image** downloads it. **Share** uses the device's file-sharing menu when supported and otherwise starts a download. The card is a separate file that can be kept and shared after the viewing link expires.

An optional YouTube or YouTube Music soundtrack stays mounted between slides. Playlist tracks play for up to 60 seconds of actual playback and fade before advancing. A single song repeats. Playback and sound depend on the browser's autoplay rules and the video's availability in embeds.

## How the public analysis works

1. **Read and clean on-device.** A Web Worker unpacks the export and converts each supported format into timestamped records. Media and its attached captions, calls, deleted messages, empty records, and app notices are excluded where the format identifies them. Removed media can mark a break in the conversation, so the highlight picker can avoid treating a reaction to a missing photo as a reply to the preceding text.
2. **Count messages and detect patterns.** The worker filters to the selected dates, then computes the numbers used in the slides and cards. For example, a chat start is the first recorded text or a text after at least six quiet hours. A double text is another message from the same person after at least 30 minutes without an intervening reply. Topic estimates group messages into conversations separated by gaps of at least 90 minutes and look for repeated topic vocabulary. Running jokes and group dynamics use their own rules for repeated phrases, replies, reactions, and participation.
3. **Pick highlights from recurring patterns.** The studio looks for phrases, rituals, and exchanges repeated across different days. It uses reply references where available in Telegram or Discord exports. Without one, it checks for shared wording or a repeated reply. If a quote's context is uncertain, it leaves the surrounding text out. Merged exports with uncertain alignment have breaks between sources to avoid guessing reply relationships.
4. **Ask AI to review selected evidence.** The studio sends bounded samples to `/api/analyze`. AI can suggest tags, explain language, review recurring patterns, and name locally detected topics or group conversations. Pattern annotations need citations to the matching lines on two dates. Group thread annotations need evidence from at least two speakers. Speaker labels replace names in the prompt structure, though quoted text may contain names or private details.
5. **Validate and preview.** The app checks returned tags against its allowed choices and matches AI picks to known terms and excerpt IDs. Recurring observations must cite at least two distinct sampled exchanges. Counts and quotes come from the export. Topic labels and relationship guesses are interpretations. If the AI service is unavailable or rate-limited, the studio can still build a recap using local rules.
6. **Render one recap in both places.** The worker's results, accepted AI annotations, and creator edits form a versioned `Recap`. The studio preview and shared viewer both render it with the same deck component.

## Sharing, privacy, and expiration

- The public studio reads the full export in the browser. It sends selected text samples and counts to the configured AI provider for analysis. **Remove** clears the loaded chat from the studio and worker.
- When you create a link, the browser compresses and encrypts the finished recap with AES-GCM before sending it to `/api/share`. The server stores the encrypted recap in a private Supabase Storage bucket. Local development can use the git-ignored `.links/` directory.
- The short URL points to `/w/<slug>`. Without a passcode, the decryption key is in the URL fragment after `#` and stays in the browser. With a passcode, the browser derives the key using PBKDF2. The recipient needs the entire URL, plus the passcode if one was set.
- Access ends **24 hours after the link was created**. The server checks the deadline on open, and the viewer checks it while the deck is open. Opening an expired short link attempts to remove its stored file. A daily Vercel job removes expired Supabase objects that nobody reopened when `CRON_SECRET` is configured. Storage deletion can occur after the viewing deadline. Older fragment-only URLs are disabled.

## Routes and code map

| Route | Purpose |
| --- | --- |
| `/`, `/make` | Public studio. `/make` redirects to the home page. |
| `/w/<slug>`, `/w` | Encrypted recap viewer and the unavailable screen for old fragment-only URLs. |
| `POST /api/analyze` | Server-side AI requests for slang, tags, excerpts, and topics. |
| `POST /api/share` | Stores a sealed recap and returns its slug and expiry. |
| `GET /api/share/cleanup` | Authenticated job that deletes expired share files. |
| `/ours`, `POST /api/unlock`, `GET /api/chat` | Separate private recap, key check, and protected chat delivery. |

| Files | Responsibility |
| --- | --- |
| [`app/make/studio.tsx`](app/make/studio.tsx), [`story-editor.tsx`](app/make/story-editor.tsx) | Upload, configuration, review, preview, and link creation. |
| [`lib/gen-worker.ts`](lib/gen-worker.ts), [`formats.ts`](lib/formats.ts), [`whatsapp.ts`](lib/whatsapp.ts) | Worker, format recognition, and message cleanup. |
| [`lib/generic.ts`](lib/generic.ts), [`topics.ts`](lib/topics.ts), [`recurring.ts`](lib/recurring.ts), [`group.ts`](lib/group.ts) | Statistics, highlights, topics, recurring exchanges, and group activity. |
| [`app/recap.tsx`](app/recap.tsx), [`deck.tsx`](app/deck.tsx), [`summary-card.tsx`](app/summary-card.tsx) | Slides, navigation, and PNG download and sharing. |
| [`lib/seal.ts`](lib/seal.ts), [`links.ts`](lib/links.ts), [`app/w/viewer.tsx`](app/w/viewer.tsx) | Encryption, link storage and expiration, and browser decryption. |

### The private `/ours` recap

The original Hassana × Assad Wrapped has its own curated exchanges, timeline, memory gallery, soundtrack, editable letter, PDF report, and PNG memory cards. The server checks `WRAPPED_KEY` and sets a 30-day HttpOnly cookie. Only an unlocked same-origin worker request can fetch the compressed chat from `/api/chat`. The export and memory records come from the private `wrapped-private` bucket in production or the git-ignored `data/` folder when Supabase is unconfigured. The gallery uses the public media URLs in those records. This route is independent of the public generator and its 24-hour links.

## Run and configure

```sh
npm install
npm run dev
npm test
npm run eval
npm run build
```

The dev server opens at `http://127.0.0.1:3000`. The test suite checks imports, counts, selected quotes, group behaviour, encryption, and expiration. The evaluation command checks highlight and running-joke picks on synthetic chats. See the [evaluation guide](eval/README.md) for optional AI comparison and consented chat evaluation.

| Environment variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` or `OPENAI_API_KEY` | Enables AI analysis. The built-in configuration prefers Groq when both are set. |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | Configure a custom OpenAI-compatible provider and model. |
| `AI_VET_MODEL`, `AI_MAX_CHARS`, `OPENAI_MODEL` | Optional overrides for the review model, prompt budget, or OpenAI fallback model. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-side access to Supabase. Required for short links on Vercel. |
| `WRAPPED_LINKS_BUCKET` | Optional override for the share bucket, which defaults to `wrapped-links`. |
| `CRON_SECRET` | Authenticates the daily Vercel cleanup request. |
| `WRAPPED_KEY`, `WRAPPED_BUCKET` | Unlock key and optional bucket override for the separate `/ours` recap. |

Keep keys in `.env.local` for local use or in the hosting platform's server environment. For Vercel deployments, configure the production variables before deploying. Do not expose the Supabase service-role key through a `NEXT_PUBLIC_` variable.
