"""Builds compositions/captions.html from tools/words.raw.json (faster-whisper, Spanish).
Words are fixed by position (whisper mishearings), mapped from clip time to film time."""
import json, os, html
here = os.path.dirname(os.path.abspath(__file__))
raw = json.load(open(os.path.join(here, "words.raw.json")))

# clip -> (film start, media start, fixes {index: text | None to drop}, merges, groups, keywords)
CLIPS = [
  ("IMG_2130.wav", 0.0, 1.3,
   {0: "Emprender", 1: None, 5: "tener", 9: "todo:", 10: "vender,", 20: "crezca", 22: "negocio"},
   {0: 1.6},  # start overrides (silence detect)
   [[0,2,3],[4,5,6,7],[8,9],[10],[11],[12],[13,14,15],[16,17,18],[19,20,21,22]],
   {8,9,20,22}),
  ("IMG_2138.wav", 7.8, 1.1,
   {0:"Y", 4:"tenés", 9:"Lo", 11:"tenés", 18:"qué", 21:"cambiar"},
   {},
   [[0,1,2],[3,4,5,6],[7,8],[9,10,11,12],[13,14,15],[16,17],[18,19,20,21]],
   {7,8,15,21}),
  ("IMG_2148.wav", 39.86, 0.6,
   {9:"Si", 13:"encontrás", 18:"biografía."},
   {0: 0.8},
   [[0,1],[2,3],[4,5,6,7,8],[9,10,11,12],[13,14,15],[16,17,18]],
   {6,7,8,15,18}),
]

CLIP_END = {"IMG_2130.wav": 7.8, "IMG_2138.wav": 13.45, "IMG_2148.wav": 46.16}
groups_html, js = [], []
gid = 0
for name, fstart, mstart, fixes, starts, groups, keys in CLIPS:
    words = raw[name]
    for g in groups:
        ws = []
        for i in g:
            t = fixes.get(i, words[i][2])
            if t is None: continue
            s = starts.get(i, words[i][0]); e = words[i][1]
            ws.append((i, t, round(fstart + s - mstart, 3), round(fstart + e - mstart, 3)))
        g_start = round(ws[0][2] - 0.08, 3)
        gid += 1
        spans = []
        for k, (i, t, s, e) in enumerate(ws):
            cls = "w key" if i in keys else "w"
            spans.append(f'<span class="{cls}" id="c{gid}w{k}">{html.escape(t)}</span>')
            js.append(f'  word("#c{gid}w{k}", {s}, {"true" if i in keys else "false"});')
        nxt = None
        groups_html.append([gid, g_start, ws[-1][3], " ".join(spans), CLIP_END[name]])
# each group ends when the next one starts (same clip), or 0.35 s after its last word
for n, g in enumerate(groups_html):
    end = g[2] + 0.35
    if n + 1 < len(groups_html) and groups_html[n+1][1] - g[2] < 0.6:
        end = groups_html[n+1][1]
    g.append(round(min(end, g[4]), 3))

out = []
for gid_, s, last, spans, cend, end in groups_html:
    out.append(f'    <div class="grp" id="c{gid_}"><div class="line">{spans}</div></div>')
    js.append(f'  group("#c{gid_}", {s}, {end});')

tpl = open(os.path.join(here, "captions.tpl.html")).read()
tpl = tpl.replace("<!--GROUPS-->", "\n".join(out)).replace("//WORDS", "\n".join(js))
open(os.path.join(here, "..", "compositions", "captions.html"), "w").write(tpl)
print(gid, "groups")
