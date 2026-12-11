# Checking what feels fun

`npm run eval` builds six made-up chats (English + Pidgin, Spanish, French,
English + Yoruba, Hinglish, emoji-heavy English; 2 to 8 people), runs the
generator on them and scores its picks against marked moments. Results go to
`eval/report.md`.

Add `-- --ai http://127.0.0.1:3000` (with the dev server running) to also run
the AI review the app uses and score what's left after it.

## What the marks mean

- **goodPick** means the reviewer would keep this excerpt. The older `share` label also works.
- **wrongContext** means the excerpt connects messages that don't belong together. The older `avoid` label counts in this column.
- **tooPrivate** means the line should stay out even when the surrounding context is correct.
- **missedBetter** marks a moment someone wanted the app to find.
- **running** identifies a joke, ritual or call-and-response that recurs.

The marks in `eval/chats.ts` are one author's judgment on made-up chats. They
catch regressions; they don't tell you what real people find fun.

## Real chats (with consent)

Only with the agreement of everyone in the chat:

1. Export it (`.txt`), replace names and sensitive details consistently in both the export and labels, and keep the files outside the repo.
2. Have each person mark the moments they'd share in a file like this, copying
   each line word for word:

   ```json
   {
     "goodPick": ["the exact text of the line that makes the moment"],
     "wrongContext": ["a reaction to another conversation"],
     "tooPrivate": ["a synthetic stand-in for a private line"],
     "missedBetter": ["a better moment the recap missed"],
     "running": ["rich aunty"]
   }
   ```

3. Run `npm run eval -- --chat path/to/chat.txt --labels path/to/labels.json --out path/to/results.md`
   (add `--ai …` to include the AI review). Nothing leaves the machine except,
   with `--ai`, the short excerpts the app would also send.

When several people label the same chat, a moment that most of them mark is a
stronger signal than one person's pick.

## Rating a real chat without writing the file by hand

Open `/rate` (run `npm run dev`), add the chat export and mark each candidate
moment **Keep**, **Wrong context** or **Too private**. Tick the running jokes
that are real, and search for moments it missed. **Save labels.json**, then
score it as above. Everything stays in your browser tab; save the chat and
labels under `eval/real/` (git-ignored). Rate 20 or more moments so the score
means something. Group chats have no picked highlights, so rate pair chats.

## Checking the phrase lists on a new chat

Laughs, sweet lines and questions come from word lists, so recheck them when
the language mix changes:

```
npm run phrases -- --chat path/to/_chat.txt
```

It prints how much of the chat the lists recognise, whether the chat looks
mostly non-English, and the short texts sent again and again that no list
recognises. Add real laughs or sweet lines from that list to `lib/laugh.ts`
or `SWEET` in `lib/generic.ts`, then run `npm test` and `npm run eval`. The
generator shows the same language warning when it reads a chat.
