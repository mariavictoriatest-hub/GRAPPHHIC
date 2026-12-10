import subprocess, json
S='/tmp/claude-0/s/008877656014/scratchpad/'; V=S+'v5/'; IN=S+'v4/in.mp4'; M,M1=S+'mov/',S+'mov1/'
segs=[(M+'5326.mov',0.3,3.0,1.0),(IN,15.2,0.8,0.8),(M+'5341.mov',1.0,1.5,1.0),(M+'5333.mov',0.8,1.6,1.0),
 (IN,12.3,1.4,1.0),(M1+'5304.mov',1.4,1.4,1.0),(M1+'5316.mov',3.4,1.4,1.0),(M+'5419.mov',4.0,1.6,1.0),
 (M+'5361.mov',0.8,1.6,1.0),(M+'5428.mov',2.0,1.4,1.0),(M+'5373.mov',2.0,1.4,1.0),'POSTRE',(IN,16.05,1.75,1.0)]
FPS=30
GRADE="eq=contrast=1.07:saturation=0.9:gamma=0.98,colorbalance=rs=0.03:bs=-0.03:rh=0.02:bh=-0.02,vignette=PI/5"
outs=[]
for i,s in enumerate(segs):
    o=f'{V}seg{i:02d}.mp4'
    if s=='POSTRE':
        subprocess.run(['ffmpeg','-v','error','-y','-framerate','30','-i',V+'pf/%03d.png','-vf',GRADE+',format=yuv420p','-c:v','libx264','-crf','14',o],check=True)
    else:
        src,ss,d,sp=s; n=int(round(d/sp*FPS))
        vf=(f"setpts=(PTS-STARTPTS)/{sp},fps={FPS},scale=1620:2880:force_original_aspect_ratio=increase,crop=1620:2880,"
            f"zoompan=z='1+0.05*on/{n}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps={FPS},{GRADE},format=yuv420p,trim=end_frame={n}")
        subprocess.run(['ffmpeg','-v','error','-y','-ss',str(ss),'-t',str(d+0.2),'-i',src,'-an','-vf',vf,'-c:v','libx264','-crf','14','-r','30',o],check=True)
    n=int(subprocess.check_output(['ffprobe','-v','error','-count_frames','-select_streams','v','-show_entries','stream=nb_read_frames','-of','csv=p=0',o]))
    outs.append((o,n))
starts=[];t=0
for o,n in outs: starts.append(t/30); t+=n
args=['ffmpeg','-v','error','-y']
for o,_ in outs: args+=['-i',o]
args+=['-filter_complex',''.join(f'[{i}:v]' for i in range(len(outs)))+f'concat=n={len(outs)}:v=1:a=0,tpad=stop_mode=clone:stop_duration=4[v]','-map','[v]','-c:v','libx264','-crf','14','-preset','fast',V+'body.mp4']
subprocess.run(args,check=True)
json.dump({'starts':starts,'total':t/30},open(V+'timeline.json','w'))
print([round(x,2) for x in starts], t/30)
