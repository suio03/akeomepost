# Marketing videos

Vertical videos for TikTok and Instagram Reels (YouTube Shorts takes the same file). Rendered media lives in `<video>/out/` and is git-ignored; rebuild it from the code.

## longest-night 「いちばん長い夜」

A 56 s paper-diorama film, no narration: one message leaves a phone on New Year's Eve, crosses the roofs and the islands, waits sealed in the post while the temple bell counts to 108, and opens at the first sunrise.

```sh
cd marketing/longest-night
pnpm install
node render.mjs --serve          # preview: /film.html?play or /film.html?t=12.5
./sheet.sh check 0 12 28 34.5    # stills side by side -> out/check.png
node audio.mjs                   # score -> out/score.wav (about -14 LUFS)
node render.mjs                  # out/longest-night.mp4, out/cover.png, out/contact-sheet.png
```

| File | What it holds |
|---|---|
| `timing.js` | The one timing table: scene times `T`, the 108 bell strikes, every on-screen line (`CUES`), place labels. Picture and score both read it. |
| `film.js` | The three.js scenes. `window.FILM.renderFrame(f)` draws frame `f`; every frame depends only on its time. |
| `audio.mjs` | The score, synthesized in Node: temple bell, koto, shakuhachi, taiko, hyoshigi, suzu. |
| `render.mjs` | Headless Chrome screenshots piped into ffmpeg, then the mux. Needs Google Chrome and ffmpeg. |

Rules this film follows:

- 1080×1920, 30 fps. Text stays inside x 60–928, y 250–1498.
- Frame 0 is the cover: the hook is fully drawn, with no entry animation.
- No narration (no voice has been picked for this series).
- No Japan Post postbox or logo.
- Figures on screen: 約44億枚 (2004年用, the peak) and 5.6億枚 (2027年用, initial print run) from Japan Post; about 3 cards per person delivered on 1 Jan 2026. Recheck before reusing them next season.

### Hook variants

The hook is the first cue in `timing.js` (0–1.3 s). Change the text, then run `node render.mjs`.

| | Hook | Angle |
|---|---|---|
| A (rendered) | この一通、どこへ行く？ | curiosity |
| B | 年賀状、今年は何通届く？ | the viewer's own count |
| C | 元旦まで、開けられない手紙。 | the product's rule |

### Publish copy

TikTok:

```
デジタル年賀状、今年は「元旦まで開けられない」やつにしない？📮
除夜の鐘が108回鳴りおわるまで、みんなの手紙はポストの中。住所も登録もいらないよ。
あなたのポストには何通届くと思う？
プロフィールのリンクから👆
#年賀状 #デジタル年賀状 #あけおめ #大晦日 #除夜の鐘
```

Instagram Reels:

```
デジタル年賀状を、元旦までおあずけに。📮
友だちがひとことずつ投函して、1月1日の0時にまとめて開く「あけおめポスト」。
ピーク時に約44億枚あった年賀はがきは、2027年用で5.6億枚。紙は減っても、「あけおめ」を言いたい気持ちは減っていないはず。
住所も登録もいりません。プロフィールのリンクからポストを作れます。
今年、いちばん最初に「あけおめ」を言いたい人は誰ですか？
#年賀状 #デジタル年賀状 #あけおめ #年賀状じまい #お正月
```

The Japanese on screen and in the copy has not been checked by a native speaker yet.
