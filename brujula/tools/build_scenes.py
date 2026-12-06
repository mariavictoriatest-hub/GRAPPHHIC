"""Generates the animated scene files (compositions/s*.html). Edit copy/timings here, then re-run.
Timings follow the recorded voice-over (assets/voice/vo-*.wav, word times in tools/vo.words.json)."""
import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "compositions")
TEAL, CYAN, SKY, LIME, ROSE = "#016c7a", "#00c4cc", "#90e2ff", "#9afd7f", "#ffe0ea"

HEAD = """<template>
  <style>
    @font-face { font-family: "Brand Display"; src: url("assets/fonts/anybody-900-150.woff2") format("woff2"); font-weight: 900; font-stretch: 150%; }
    @font-face { font-family: "DM Serif Display"; src: url("assets/fonts/dmserif.woff2") format("woff2"); font-weight: 400; font-style: normal; }
    @font-face { font-family: "DM Serif Display"; src: url("assets/fonts/dmserif-italic.woff2") format("woff2"); font-weight: 400; font-style: italic; }
    @font-face { font-family: "DM Sans"; src: url("assets/fonts/dmsans.woff2") format("woff2"); font-weight: 100 1000; }
    #root { position: absolute; inset: 0; overflow: hidden; }
    #root .bg { position: absolute; inset: 0; }
    #root .blk { position: absolute; left: 120px; right: 120px; text-align: center; }
    #root .serif { font-family: "DM Serif Display", serif; font-weight: 400; line-height: 1.02; letter-spacing: -0.01em; }
    #root .it { font-style: italic; }
    #root .disp { font-family: "Brand Display", sans-serif; font-weight: 900; font-stretch: 150%;
      text-transform: uppercase; line-height: 1; letter-spacing: 0; }
    #root .sans { font-family: "DM Sans", sans-serif; font-weight: 700; letter-spacing: -0.015em; line-height: 1.15; }
    #root .w { display: inline-block; }
%CSS%
  </style>
  <div id="root" data-composition-id="%ID%" data-width="1080" data-height="1920">
%HTML%
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    // word-by-word blur-in, voice-over pace
    // a line enters whole (stays centred): quick word stagger, blur to sharp
    function words(ids, t, gap) {
      ids.forEach((s, i) => tl.fromTo(s, { opacity: 0, filter: "blur(6px)", y: 10 },
        { opacity: 1, filter: "blur(0px)", y: 0, duration: 0.18, ease: "power3.out" }, t + i * 0.05));
    }
    function pop(s, t, from) {
      const f = Object.assign({ opacity: 0, scale: 1.6, filter: "blur(10px)" }, from || {});
      const toRot = f.toRot || 0; delete f.toRot;
      tl.fromTo(s, f, { opacity: 1, scale: 1, rotation: toRot, filter: "blur(0px)", duration: 0.32, ease: "back.out(1.9)" }, t);
    }
    function out(sel, t) {
      tl.to(sel, { opacity: 0, filter: "blur(8px)", duration: 0.18, ease: "power2.in" }, t);
    }
%JS%
    window.__timelines["%ID%"] = tl;
  </script>
</template>
"""

def compass(id_, size, ring, north, south, cx, cy):
    return f"""<svg id="{id_}" style="position:absolute; left:{cx-size//2}px; top:{cy-size//2}px; width:{size}px; height:{size}px; overflow:visible" viewBox="-50 -50 100 100">
      <circle id="{id_}-ring" r="44" fill="none" stroke="{ring}" stroke-width="3.5" pathLength="1" stroke-dasharray="1 1"/>
      <g stroke="{ring}" stroke-width="2.5" stroke-linecap="round" id="{id_}-ticks">
        <line x1="0" y1="-44" x2="0" y2="-37"/><line x1="44" y1="0" x2="37" y2="0"/><line x1="0" y1="44" x2="0" y2="37"/><line x1="-44" y1="0" x2="-37" y2="0"/>
      </g>
      <g id="{id_}-needle"><polygon points="0,-33 8,0 -8,0" fill="{north}"/><polygon points="0,33 8,0 -8,0" fill="{south}"/><circle r="3.6" fill="#fff"/></g>
    </svg>"""

def compass_js(id_, t, settle=35):
    return f"""    tl.fromTo("#{id_}-ring", {{ strokeDashoffset: 1 }}, {{ strokeDashoffset: 0, duration: 0.6, ease: "power2.inOut" }}, {t});
    tl.fromTo("#{id_}-ticks", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.2 }}, {t+0.35});
    tl.fromTo("#{id_}-needle", {{ rotation: -300, scale: 0, transformOrigin: "50% 50%" }},
      {{ rotation: {settle}, scale: 1, duration: 1.1, ease: "elastic.out(1, 0.55)" }}, {t+0.2});"""

def wspans(prefix, text, cls="w", style=""):
    ids, out = [], []
    for i, w in enumerate(text.split()):
        ids.append(f"#{prefix}{i}")
        out.append(f'<span class="{cls}" id="{prefix}{i}"{style}>{w}</span>')
    return " ".join(out), ids

def write(id_, fname, css, html, js):
    s = HEAD.replace("%ID%", id_).replace("%CSS%", css).replace("%HTML%", html).replace("%JS%", js)
    open(os.path.join(OUT, fname), "w").write(s)

# ---------- S4 · "Por eso decidimos hacer algo especial antes de empezar el próximo año." (4.6 s)
a, ia = wspans("s4a", "Por eso decidimos")
b, ib = wspans("s4b", "hacer algo")
c, ic = wspans("s4c", "para el")
d, id_ = wspans("s4d", "próximo año.")
write("s4", "s4-especial.html", f"""
    #root .bg {{ background: {TEAL}; }}
    #root .ghost {{ position: absolute; left: 0; right: 0; top: 1130px; text-align: center; font-size: 300px;
      color: transparent; -webkit-text-stroke: 4px {CYAN}; opacity: 0.55; }}
    #root .l {{ font-size: 70px; color: #fff; }}
    #root .hero {{ font-size: 150px; color: {LIME}; }}
    #root .spark {{ position: absolute; width: 60px; height: 60px; }}""",
f"""    <div class="bg"></div>
    <div class="ghost serif" id="s4-ghost" data-layout-ignore>2027</div>
    <div class="blk sans l" style="top:430px">{a}<br>{b}</div>
    <div class="blk serif it hero" style="top:615px"><span class="w" id="s4-hero">especial</span></div>
    <svg class="spark" id="s4-sp1" style="left:150px; top:600px" viewBox="-10 -10 20 20"><path d="M0-10 2.5-2.5 10 0 2.5 2.5 0 10-2.5 2.5-10 0-2.5-2.5Z" fill="{ROSE}"/></svg>
    <svg class="spark" id="s4-sp2" style="left:820px; top:770px" viewBox="-10 -10 20 20"><path d="M0-10 2.5-2.5 10 0 2.5 2.5 0 10-2.5 2.5-10 0-2.5-2.5Z" fill="{SKY}"/></svg>
    <div class="blk sans l" style="top:820px">{c} {d}</div>""",
f"""    tl.fromTo("#s4-ghost", {{ opacity: 0, y: 80 }}, {{ opacity: 0.55, y: 0, duration: 0.9, ease: "expo.out" }}, 0.1);
    words({ia}, 0.33, 0.2);
    words({ib}, 1.58, 0.2);
    pop("#s4-hero", 2.27);
    tl.fromTo(["#s4-sp1","#s4-sp2"], {{ scale: 0, rotation: -90 }}, {{ scale: 1, rotation: 0, duration: 0.4, stagger: 0.08, ease: "back.out(2.5)" }}, 2.42);
    words({ic}, 2.75, 0.2);
    words({id_}, 3.6, 0.22);
    tl.fromTo("#s4-ghost", {{ webkitTextStrokeColor: "{CYAN}" }}, {{ webkitTextStrokeColor: "{LIME}", duration: 0.3 }}, 3.85);""")

# ---------- S5 · "Creamos Brújula al 2027 y vamos a otorgar dos becas para realizar una Sesión Brújula completa, sin costo" (6.2 s)
e, ie = wspans("s5e", "Vamos a otorgar")
f_, if_ = wspans("s5f", "para realizar una Sesión Brújula completa")
write("s5", "s5-brujula.html", f"""
    #root .bg {{ background: {ROSE}; }}
    #root .k {{ font-size: 56px; color: {TEAL}; }}
    #root .t1 {{ font-size: 130px; color: {TEAL}; }}
    #root .t2 {{ font-size: 130px; color: {CYAN}; }}
    #root .pill {{ display: inline-block; padding: 22px 48px 26px; border-radius: 999px; background: {LIME};
      color: {TEAL}; font-size: 92px; box-shadow: 0 12px 0 {TEAL}; }}
    #root .pill2 {{ display: inline-block; padding: 16px 40px 20px; border-radius: 999px; background: {CYAN};
      color: #fff; font-size: 54px; box-shadow: 0 9px 0 {TEAL}; }}""",
f"""    <div class="bg"></div>
    {compass("s5-c", 200, TEAL, CYAN, LIME, 540, 330)}
    <div class="blk sans k" style="top:450px"><span class="w" id="s5-k">Creamos</span></div>
    <div class="blk serif" style="top:515px; line-height:0.9"><span class="w t1" id="s5-t1">Brújula</span><br><span class="w t2" id="s5-t2">al 2027</span></div>
    <div class="blk sans k" style="top:775px; font-size:50px">{e}</div>
    <div class="blk disp" style="top:850px"><span class="pill" id="s5-pill">2 becas</span></div>
    <div class="blk sans k" style="top:1015px; font-size:46px">{f_}</div>
    <div class="blk disp" style="top:1140px"><span class="pill2" id="s5-stamp">sin costo</span></div>""",
compass_js("s5-c", 0.0) + f"""
    words(["#s5-k"], 0.27, 0);
    pop("#s5-t1", 0.93); pop("#s5-t2", 1.63);
    words({ie}, 3.42, 0.17);
    pop("#s5-pill", 4.18, {{ rotation: -10, toRot: -3 }});
    words({if_}, 5.06, 0.17);
    pop("#s5-stamp", 7.85, {{ scale: 2.2, rotation: 12, toRot: 2 }});""")

# ---------- S6 · "Dos espacios para acompañar a dos emprendimientos que hoy necesitan claridad, dirección y un plan para avanzar" (6.2 s)
S6_ROWS = [4.98, 5.98, 7.44]  # claridad · dirección · un plan (vo-espacios + 0.2 s)
g, ig = wspans("s6g", "para acompañar a dos emprendimientos")
h, ih = wspans("s6h", "que hoy necesitan")
items = [("Claridad", LIME), ("Dirección", ROSE), ("Un plan para avanzar", "#ffffff")]
rows = "\n".join(f"""    <div class="row" id="s6-r{i}"><span class="chk" style="background:{c}"><svg viewBox="0 0 24 24" width="44" height="44"><path id="s6-ck{i}" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="{TEAL}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1 1"/></svg></span><span class="sans rt">{t}</span></div>""" for i, (t, c) in enumerate(items))
write("s6", "s6-espacios.html", f"""
    #root .bg {{ background: {SKY}; }}
    #root .t {{ font-size: 120px; color: {TEAL}; }}
    #root .card {{ position: absolute; top: 560px; width: 340px; height: 200px; border-radius: 34px; background: #fff;
      box-shadow: 0 12px 0 {TEAL}; display: flex; align-items: center; justify-content: center; gap: 18px; }}
    #root .card .n {{ font-size: 120px; color: {CYAN}; font-style: italic; }}
    #root .s {{ font-size: 50px; color: {TEAL}; }}
    #root .list {{ position: absolute; left: 0; right: 0; top: 930px; display: flex; justify-content: center; }}
    #root .list > div {{ display: flex; flex-direction: column; gap: 30px; }}
    #root .row {{ display: flex; align-items: center; gap: 26px; }}
    #root .chk {{ width: 80px; height: 80px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 6px 0 {TEAL}; flex: none; }}
    #root .rt {{ font-size: 58px; font-weight: 800; color: {TEAL}; }}""",
f"""    <div class="bg"></div>
    <div class="blk serif t" style="top:310px"><span class="w" id="s6-t">2 espacios</span></div>
    <div class="blk sans s" style="top:450px; font-size:44px">{g}</div>
    <div class="card" id="s6-c1" style="left:176px"><span class="serif n">01</span></div>
    <div class="card" id="s6-c2" style="left:564px"><span class="serif n">02</span></div>
    <div class="blk sans s" style="top:830px">{h}</div>
    <div class="list"><div>
{rows}
    </div></div>""",
f"""    pop("#s6-t", 0.26);
    words({ig}, 1.18, 0.16);
    tl.fromTo("#s6-c1", {{ opacity: 0, y: 120, rotation: -8 }}, {{ opacity: 1, y: 0, rotation: -3, duration: 0.5, ease: "back.out(1.6)" }}, 2.38);
    tl.fromTo("#s6-c2", {{ opacity: 0, y: 120, rotation: 8 }}, {{ opacity: 1, y: 0, rotation: 3, duration: 0.5, ease: "back.out(1.6)" }}, 2.6);
    words({ih}, 3.76, 0.17);
""" + "\n".join(f"""    tl.fromTo("#s6-r{i}", {{ opacity: 0, x: -60 }}, {{ opacity: 1, x: 0, duration: 0.35, ease: "expo.out" }}, {t});
    tl.fromTo("#s6-ck{i}", {{ strokeDashoffset: 1 }}, {{ strokeDashoffset: 0, duration: 0.3, ease: "power2.out" }}, {t + 0.15});""" for i, t in enumerate(S6_ROWS)))

# ---------- S7 · "Si tenés un emprendimiento y sentís que necesitás una brújula para arrancar el 2027, queremos conocerte." (7.0 s)
p1, ip1 = wspans("s7a", "¿Tenés un")
p2, ip2 = wspans("s7b", "Sentís que necesitás una")
p3, ip3 = wspans("s7c", "para arrancar el 2027?")
write("s7", "s7-conocerte.html", f"""
    #root .bg {{ background: {TEAL}; }}
    #root .q {{ font-size: 68px; color: #fff; }}
    #root .hl {{ font-size: 96px; color: {LIME}; }}
    #root .big {{ font-size: 130px; color: {LIME}; }}
    #root .rose {{ font-size: 110px; color: {ROSE}; }}""",
f"""    <div class="bg"></div>
    <div id="s7-g1">
      <div class="blk sans q" style="top:560px">{p1}</div>
      <div class="blk serif it hl" style="top:650px"><span class="w" id="s7-emp">emprendimiento?</span></div>
    </div>
    <div id="s7-g2">
      {compass("s7-c", 210, CYAN, LIME, ROSE, 540, 430)}
      <div class="blk sans q" style="top:580px; font-size:58px">{p2}</div>
      <div class="blk serif it" style="top:650px"><span class="w big" id="s7-bru">brújula</span></div>
      <div class="blk sans q" style="top:810px; font-size:58px">{p3}</div>
    </div>
    <div class="blk serif" style="top:580px"><span class="w rose" id="s7-q1">queremos</span><br><span class="w big" id="s7-q2" style="font-size:130px; font-style:italic">conocerte</span></div>""",
f"""    words({ip1}, 0.3, 0.2);
    pop("#s7-emp", 0.66);
    out("#s7-g1", 1.85);
""" + compass_js("s7-c", 1.95, 45) + f"""
    words({ip2}, 2.16, 0.18);
    pop("#s7-bru", 3.38);
    words({ip3}, 3.94, 0.2);
    out("#s7-g2", 5.75);
    pop("#s7-q1", 6.05); pop("#s7-q2", 6.3, {{ scale: 0.4 }});""")

# ---------- S9 · "¡Queremos ayudarte a empezar el 2027 con dirección!" (3.2 s)
q1, iq1 = wspans("s9a", "¡Queremos ayudarte")
q2, iq2 = wspans("s9b", "a empezar el 2027 con")
write("s9", "s9-direccion.html", f"""
    #root .bg {{ background: {LIME}; }}
    #root .l {{ font-size: 66px; color: {TEAL}; font-weight: 800; }}
    #root .hero {{ font-size: 140px; color: {TEAL}; }}""",
f"""    <div class="bg"></div>
    {compass("s9-c", 200, TEAL, TEAL, "#ffffff", 540, 440)}
    <div class="blk sans l" style="top:600px">{q1}<br>{q2}</div>
    <div class="blk serif it" style="top:780px"><span class="w hero" id="s9-hero">dirección!</span></div>""",
compass_js("s9-c", 0.0, 0) + f"""
    words({iq1}, 0.15, 0.2);
    words({iq2}, 0.6, 0.17);
    pop("#s9-hero", 1.55);
    tl.to("#s9-c-needle", {{ rotation: 720, duration: 0.6, ease: "power3.in" }}, 2.6);""")

# ---------- S10 · Texto final (5.5 s)
write("s10", "s10-cierre.html", f"""
    #root .bg {{ background: {TEAL}; }}
    #root .flood {{ position: absolute; inset: 0; background: {LIME}; }}
    #root .t1 {{ font-size: 140px; color: {LIME}; }}
    #root .t2 {{ font-size: 140px; color: #fff; }}
    #root .l {{ font-size: 54px; color: #fff; font-weight: 800; }}
    #root .s {{ font-size: 44px; color: {SKY}; font-weight: 600; }}
    #root .pill {{ display: inline-block; padding: 20px 38px 24px; border-radius: 999px; background: {ROSE}; color: {TEAL};
      font-size: 34px; font-weight: 800; white-space: nowrap; box-shadow: 0 9px 0 {CYAN}; }}""",
f"""    <div class="bg"></div>
    <div class="flood" id="s10-flood"></div>
    {compass("s10-c", 190, CYAN, LIME, ROSE, 540, 400)}
    <div class="blk serif" style="top:520px; line-height:0.9"><span class="w t1" id="s10-t1">Brújula</span><br><span class="w t2" id="s10-t2">al 2027</span></div>
    <div class="blk sans l" style="top:790px"><span class="w" id="s10-l1">2 becas completas.</span></div>
    <div class="blk sans s" style="top:875px"><span class="w" id="s10-l2">Postulaciones abiertas hasta el 13/12.</span></div>
    <div class="blk sans" style="top:1000px"><span class="pill" id="s10-pill">Postulate desde el link de nuestra bio.</span></div>""",
f"""    tl.fromTo("#s10-flood", {{ clipPath: "circle(100% at 50% 50%)" }}, {{ clipPath: "circle(0% at 50% 50%)", duration: 0.45, ease: "power2.inOut" }}, 0);
""" + compass_js("s10-c", 0.25, 30) + f"""
    pop("#s10-t1", 0.45); pop("#s10-t2", 0.7);
    tl.fromTo("#s10-l1", {{ opacity: 0, filter: "blur(8px)" }}, {{ opacity: 1, filter: "blur(0px)", duration: 0.2 }}, 1.2);
    tl.fromTo("#s10-l2", {{ opacity: 0, filter: "blur(8px)" }}, {{ opacity: 1, filter: "blur(0px)", duration: 0.2 }}, 1.5);
    tl.fromTo("#s10-pill", {{ opacity: 0, y: 40, scale: 0.8 }}, {{ opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "back.out(1.8)" }}, 1.9);""")
print("scenes written")
