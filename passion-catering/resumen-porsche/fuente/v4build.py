import subprocess, json, sys
S = '/tmp/claude-0/s/008877656014/scratchpad/'
V = S + 'v4/'
IN = V + 'in.mp4'
M, M1 = S + 'mov/', S + 'mov1/'
# (source, start, duration, speed)
segs = [
    (M + '5326.mov', 0.3, 3.4, 1.0),   # cartel PORSCHE de noche, baja a las mesas
    (IN, 15.2, 0.85, 0.8),             # muro Ferry Porsche + Cayenne
    (M + '5341.mov', 1.0, 2.0, 1.0),   # salón con árbol
    (M + '5333.mov', 0.8, 2.2, 1.0),   # detalle mesa con flores
    (IN, 12.3, 1.7, 1.0),              # obras en caballete
    (M1 + '5304.mov', 1.4, 1.8, 1.0),  # cucharitas de gambas
    (M1 + '5316.mov', 3.4, 1.7, 1.0),  # trufa con pinza
    (M + '5419.mov', 4.0, 2.2, 1.0),   # Pulenta servido
    (M + '5361.mov', 0.8, 2.2, 1.0),   # caviar
    (M + '5428.mov', 2.0, 1.8, 1.0),   # servicio de bocados
    (M + '5373.mov', 2.0, 1.7, 1.0),   # fuente en estrella
    (IN, 11.55, 0.65, 0.75),           # postre
    (IN, 16.05, 1.75, 1.0),            # invitados cenando
]
XF = 0.4
FPS = 30
GRADE = "eq=contrast=1.07:saturation=0.9:gamma=0.98,colorbalance=rs=0.03:bs=-0.03:rh=0.02:bh=-0.02,vignette=PI/5"
outs = []
for i, (src, ss, d, sp) in enumerate(segs):
    out_d = d / sp
    n = int(round(out_d * FPS))
    o = f'{V}seg{i:02d}.mp4'
    vf = (f"setpts=(PTS-STARTPTS)/{sp},fps={FPS},scale=1620:2880:force_original_aspect_ratio=increase,crop=1620:2880,"
          f"zoompan=z='1+0.06*on/{n}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps={FPS},"
          f"{GRADE},format=yuv420p,trim=end_frame={n}")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(ss), '-t', str(d + 0.2), '-i', src, '-an', '-vf', vf,
                    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-r', str(FPS), o], check=True)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', o]))
    outs.append((o, dur))
# xfade chain
args = ['ffmpeg', '-v', 'error', '-y']
for o, _ in outs: args += ['-i', o]
f = []; prev = '[0:v]'; t = outs[0][1]; starts = [0.0]
for i in range(1, len(outs)):
    off = t - XF
    starts.append(off)
    lab = f'[x{i}]'
    f.append(f'{prev}[{i}:v]xfade=transition=fade:duration={XF}:offset={off:.3f}{lab}')
    prev = lab; t = off + outs[i][1]
args += ['-filter_complex', ';'.join(f), '-map', prev, '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-pix_fmt', 'yuv420p', V + 'body.mp4']
subprocess.run(args, check=True)
json.dump({'starts': starts, 'total': t, 'durs': [d for _, d in outs]}, open(V + 'timeline.json', 'w'))
print(json.dumps({'starts': [round(s, 2) for s in starts], 'total': round(t, 2)}))
