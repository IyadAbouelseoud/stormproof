# Copy deck

**The live words are in `web/src/i18n/game/source/<lane>.txt`**, one line per key: `key | English | العربية`. `cadet.<key>` overrides a line for Cadet. `node qa/play/text.mjs` builds the JSON. The first rebuild's deck is in git history and in `docs/archive/rebuild-v1/GAME_REBUILD_BRIEF.md`.


Rules for a line:
- One tone: a calm flight crew on the loop. Short, concrete, dry. Drama comes from what happens, not from adjectives.
- Numbers always come from the engine through a `{placeholder}`. Never type one into the copy. A line must be true for every flight it can be shown on.
- A counted thing is written `{n:day}`: the word then follows the number in both languages (يوم، يومان، 3 أيام، 11 يومًا). The words are in `web/src/game/core/text.ts`, `COUNTED`.
- Arabic is written as Arabic, not translated. Speak to one player without a gender where it can be done (noun phrases, "the crew"). Jokes stay kind and never about gambling, food or looks.
- Every new line gets both languages. List Arabic you are unsure of in your handoff note.

One word for one thing:

| Thing | English | Arabic |
|---|---|---|
| What the 2019 forecast said | promised | الموعود |
| What happened | flown, the Sun allowed | الفعلي |
| A storm | geomagnetic storm; Cadet: a storm in Earth's magnetic field. Never "solar storm" | عاصفة جيومغناطيسية؛ للمتدرب: عاصفة في المجال المغناطيسي للأرض |
| 24 November 2022 in Jeddah | the flood | السيل، وسيول جدة للحدث نفسه |
| Places | Cunene, Funda | كونيني، فوندا |
| The agency | NASA | NASA |
| The archive | the black box | الصندوق الأسود |
| One pass of the camera | strip; three strips make a photo | شريط؛ ثلاثة أشرطة تصنع صورة |

---

## Editorial rules: keep the game copy human and specific

The supplied Wikipedia link leads to a community-maintained advice page, not a validated AI detector and not a universal writing rulebook. It explicitly says its list is descriptive, that the indicators are not proof of AI authorship, and that some examples may not apply outside Wikipedia. Treat it as a useful warning list, not a “humanizer” recipe.

For STORMPROOF copy:

- Prefer a specific line tied to the player's current action over a broad statement about the importance of space.
- Use ordinary verbs: install, rotate, inspect, launch, pause, send, re-enter.
- Avoid inflated claims such as “revolutionary”, “seamless”, “unprecedented”, “next-generation” and “immersive experience” in player UI.
- Avoid repeatedly framing text as “not X, but Y”.
- Do not use “serves as”, “stands as” or “represents” where a direct verb works.
- Avoid repeating the same three-clause rhythm on every screen.
- Do not make every sentence a slogan. Some labels should simply be labels.
- Do not overuse em dashes, colon-led explanations or title-case headings.
- Avoid false certainty and invented quotes from mission control.
- Keep source-specific technical copy factual. Do not turn a game-balanced result into a scientific claim.
- Read all text aloud. Rewrite any line that sounds like a slide deck instead of something a player would see during play.
