import subprocess, json, os
S='/tmp/claude-0/s/008877656014/scratchpad/'; V=S+'v7/'; IN=S+'v4/in.mp4'; M,M1=S+'mov/',S+'mov1/'
# (src, start, dur, speed, lo, hi)  lo/hi = limites del plano para el margen de estabilizacion
segs=[(M+'5326.mov',0.3,3.0,1.0,0,99),(IN,15.2,0.8,0.8,15.19,16.02),(M+'5341.mov',1.0,1.5,1.0,0,99),(M+'5333.mov',0.8,1.6,1.0,0,99),
 (IN,12.3,1.4,1.0,12.25,14.05),(M1+'5304.mov',1.4,1.4,1.0,0,99),(M1+'5316.mov',3.4,1.4,1.0,0,99),(M+'5419.mov',4.0,1.6,1.0,0,99),
 (M+'5361.mov',0.8,1.6,1.0,0,99),(M+'5428.mov',2.0,1.4,1.0,0,99),(M+'5373.mov',2.0,1.4,1.0,0,99),'POSTRE',(IN,16.05,1.75,1.0,16.04,17.82)]
FPS=30
GRADE="eq=contrast=1.07:saturation=0.9:gamma=0.98,colorbalance=rs=0.03:bs=-0.03:rh=0.02:bh=-0.02,vignette=PI/5"
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
outs=[]
for i,s in enumerate(segs):
    o=f'{V}seg{i:02d}.mp4'
    if s=='POSTRE':
        subprocess.run(['ffmpeg','-v','error','-y','-framerate','30','-i',S+'v5/pf/%03d.png','-vf',GRADE+',format=yuv420p','-c:v','libx264','-crf','14',o],check=True)
    else:
        src,ss,d,sp,lo,hi=s
        hi=min(hi,dur(src)-0.05)
        a=max(lo,ss-0.8); b=min(hi,ss+d+0.8); pre=ss-a
        raw=f'{V}raw{i:02d}.mp4'; trf=f'{V}t{i:02d}.trf'
        if not os.path.exists(raw):
            subprocess.run(['ffmpeg','-v','error','-y','-ss',str(a),'-t',str(b-a),'-i',src,'-an','-vf',
              f'fps={FPS},scale=1620:2880:force_original_aspect_ratio=increase,crop=1620:2880','-c:v','libx264','-crf','10','-preset','fast',raw],check=True)
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-vf',f'vidstabdetect=shakiness=10:accuracy=15:stepsize=4:result={trf}','-f','null','-'],check=True)
        n=int(round(d/sp*FPS))
        A=f"(0.024*in/{n})"
        vf=(f"vidstabtransform=input={trf}:smoothing=60:optzoom=1:interpol=bicubic,unsharp=5:5:0.35,"
            f"trim=start={pre:.3f},setpts=(PTS-STARTPTS)/{sp},fps={FPS},scale=1080:1920:flags=bicubic,"
            f"perspective=x0='{A}*W':y0='{A}*H':x1='W-{A}*W':y1='{A}*H':x2='{A}*W':y2='H-{A}*H':x3='W-{A}*W':y3='H-{A}*H':eval=frame:interpolation=cubic,"
            f"{GRADE},format=yuv420p,trim=end_frame={n}")
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-an','-vf',vf,'-c:v','libx264','-crf','14','-r','30',o],check=True)
    n=int(subprocess.check_output(['ffprobe','-v','error','-count_frames','-select_streams','v','-show_entries','stream=nb_read_frames','-of','csv=p=0',o]))
    print(i,n,flush=True); outs.append((o,n))
starts=[];t=0
for o,n in outs: starts.append(t/30); t+=n
args=['ffmpeg','-v','error','-y']
for o,_ in outs: args+=['-i',o]
args+=['-filter_complex',''.join(f'[{i}:v]' for i in range(len(outs)))+f'concat=n={len(outs)}:v=1:a=0,tpad=stop_mode=clone:stop_duration=4[v]','-map','[v]','-c:v','libx264','-crf','14','-preset','fast',V+'body.mp4']
subprocess.run(args,check=True)
print([round(x,2) for x in starts], t/30)
