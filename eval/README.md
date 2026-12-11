# Checking what feels fun

`npm run eval` builds six made-up chats (English + Pidgin, Spanish, French,
English + Yoruba, Hinglish, emoji-heavy English; 2 to 8 people), runs the
generator on them and scores its picks against marked moments. Results go to
`eval/report.md`.

Add `-- --ai http://127.0.0.1:3000` (with the dev server running) to also run
the AI review the app uses and score what's left after it.

## What the marks mean

- **share**: a moment we'd expect people to want in their Wrapped.
- **avoid**: looks like a pick to the rules but shouldn't be shared (a laugh at a
  photo the reader can't see, a real argument, a one-time code).
- **running**: a joke, ritual or call-and-response the chat keeps coming back to.

The marks in `eval/chats.ts` are one author's judgment on made-up chats. They
catch regressions; they don't tell you what real people find fun.

## Real chats (with consent)

Only with the agreement of everyone in the chat:

1. Export it (`.txt`) and keep it outside the repo.
2. Have each person mark the moments they'd share in a file like this, copying
   each line word for word:

   ```json
   {
     "share": ["the exact text of the line that makes the moment"],
     "avoid": ["a line that shouldn't be in a Wrapped"],
     "running": ["rich aunty"]
   }
   ```

3. Run `npm run eval -- --chat path/to/chat.txt --labels path/to/labels.json`
   (add `--ai …` to include the AI review). Nothing leaves the machine except,
   with `--ai`, the short excerpts the app would also send.

When several people label the same chat, a moment that most of them mark is a
stronger signal than one person's pick.
