"""Iguala todas las voces (clips en cámara + locución) para que suenen del mismo lugar.
1) limpieza común (rumble, ruido, sala), un poco más fuerte en la toma cenital (IMG_2142, micrófono lejos)
2) EQ de igualación: cada pista se lleva al timbre promedio de todas (espectro de largo plazo, bandas de 1/3 oct)
3) misma compresión y -16 LUFS por tramo usado
Salida: assets/voice/<id>.wav, listos con data-media-start="0"."""
import json, os, subprocess, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
os.chdir(ROOT)
SR = 48000
UNITS = {  # id: (source, start, end, cleanup strength)
  "cam-emprender":     ("assets/raw/IMG_2130.mp4", 1.3, 9.1, "std"),
  "cam-parar":         ("assets/raw/IMG_2138.mp4", 1.1, 6.85, "std"),
  "cam-cambia":        ("assets/raw/IMG_2142.mp4", 4.64, 7.00, "far"),
  "cam-postulaciones": ("assets/raw/IMG_2148.mp4", 0.6, 7.2, "std"),
  "vo-full":           ("assets/vo/vo-original.m4a", 0.0, 35.9, "std"),
}
VO_CUTS = {  # tramos de la locución que coinciden con el texto de cada animación
  "vo-especial":  (0.50, 4.76),
  "vo-creamos":   (4.95, 7.90),
  "vo-becas":     (8.30, 12.69),   # se omite "porque sabemos que emprender no es fácil"
  "vo-espacios":  (17.20, 25.60),
  "vo-tenes":     (26.15, 27.60),
  "vo-sentis":    (28.25, 32.09),
  "vo-conocerte": (33.35, 34.86),
}
CLEAN = {
  "std": "highpass=f=85,lowpass=f=14000,afftdn=nr=14:nf=-42:tn=1,agate=threshold=0.012:ratio=2.5:range=0.35:attack=8:release=160,deesser=i=0.3",
  "far": "highpass=f=95,lowpass=f=13000,afftdn=nr=20:nf=-40:tn=1,agate=threshold=0.02:ratio=4:range=0.18:attack=6:release=110,deesser=i=0.3",
}
DYN = "acompressor=threshold=-22dB:ratio=3.5:attack=6:release=90:makeup=4"
TMP = "/tmp/claude-0/s/457399976038/scratchpad/audio"; os.makedirs(TMP, exist_ok=True)
os.makedirs("assets/voice", exist_ok=True)

def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
def load(p):
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32)
BANDS = [100*2**(i/3) for i in range(0, 22)]  # 100 Hz .. ~12.7 kHz
def ltas(x):
    n = 4096; hop = 2048; win = np.hanning(n)
    frames = [x[i:i+n]*win for i in range(0, len(x)-n, hop)]
    rms = np.array([np.sqrt(np.mean(f**2)) for f in frames])
    voiced = rms > np.percentile(rms, 55)          # solo tramos con voz
    P = np.mean([np.abs(np.fft.rfft(f))**2 for f, v in zip(frames, voiced) if v], axis=0)
    fr = np.fft.rfftfreq(n, 1/SR)
    out = []
    for c in BANDS:
        lo, hi = c/2**(1/6), c*2**(1/6)
        out.append(10*np.log10(np.mean(P[(fr >= lo) & (fr < hi)]) + 1e-12))
    out = np.array(out); return out - np.mean(out)
def lufs(p):
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", p, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float([l for l in r.splitlines() if l.strip().startswith("I:")][-1].split()[1])

# 1) limpieza
clean = {}
for k, (src, a, b, s) in UNITS.items():
    out = f"{TMP}/{k}-clean.wav"
    ff("-ss", str(a), "-t", str(round(b-a, 3)), "-i", src, "-vn", "-ac", "1", "-ar", str(SR), "-af", CLEAN[s], out)
    clean[k] = out
# 2) EQ de igualación al timbre promedio + la presencia "de micrófono" común
spec = {k: ltas(load(p)) for k, p in clean.items()}
target = np.mean(list(spec.values()), axis=0)
mic = {140: 1.5, 320: -2.5, 3800: 2.5, 9000: 1.0}   # cuerpo, menos caja, presencia, aire
report = {}
for k, p in clean.items():
    g = np.clip(target - spec[k], -8, 8)
    g = np.convolve(np.pad(g, 1, mode="edge"), [0.25, 0.5, 0.25], "valid")  # suavizado
    entries = ";".join(f"entry({c:.0f},{gg:.2f})" for c, gg in zip(BANDS, g))
    peq = ",".join(f"equalizer=f={f}:t=q:w=1.1:g={v}" for f, v in mic.items())
    out = f"{TMP}/{k}-eq.wav"
    extra = ",highshelf=f=7000:g=-4" if k == "vo-full" else ""   # la locución venía más brillante en agudos
    ff("-i", p, "-af", f"firequalizer=gain_entry='{entries}',{peq}{extra},{DYN}", out)
    report[k] = [round(float(x), 1) for x in g]
    clean[k] = out
# 3) cortes de la locución + -16 LUFS por tramo
finals = {k: v for k, v in clean.items() if k != "vo-full"}
for k, (a, b) in VO_CUTS.items():
    out = f"{TMP}/{k}-eq.wav"
    ff("-ss", str(a), "-t", str(round(b-a, 3)), "-i", clean["vo-full"], "-af", "afade=t=in:d=0.03,areverse,afade=t=in:d=0.06,areverse", out)
    finals[k] = out
levels = {}
for k, p in finals.items():
    I = lufs(p); gain = round(-16 - I, 2)
    ff("-i", p, "-af", f"volume={gain}dB,alimiter=limit=0.84:attack=3:release=50:level=disabled", "-ar", str(SR), f"assets/voice/{k}.wav")
    levels[k] = (I, gain, round(lufs(f"assets/voice/{k}.wav"), 1))
json.dump({"eq_db_per_band": dict(zip(map(lambda c: f"{c:.0f}", BANDS), zip(*report.values()))), "levels": levels}, open(f"{TMP}/report.json", "w"), indent=1)
for k, v in levels.items(): print(f"{k:20s} {v[0]:6.1f} LUFS -> {v[2]} LUFS")
for k, g in report.items(): print(f"{k:20s} EQ max ±{max(abs(min(g)), abs(max(g))):.1f} dB")
