"""Speaks, shouts and packs the street's Bengali voices into one file.
  python3 scripts/audio/voices.py <folder of vits-mimic3-bn-multi_low> <output folder>
Voice: Mimic 3 Bengali, trained on Google's Bengali speech (CC BY-SA 4.0) and CMU Indic.
"""
import json, subprocess, sys, tempfile, os
import numpy as np, sherpa_onnx as so, soundfile as sf
d, out = sys.argv[1], sys.argv[2]
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(vits=so.OfflineTtsVitsModelConfig(model=d+'/bn-multi_low.onnx', tokens=d+'/tokens.txt', data_dir=d+'/espeak-ng-data', noise_scale=.75), num_threads=2)))
MEN, WOMEN = [2, 6, 8, 14, 12], [13, 0]
LINES = {  # who, lines
  'curse': ('mf', ['কুত্তার বাচ্চা', 'শুয়োরের বাচ্চা', 'গাধা কোথাকার', 'হতচ্ছাড়া']),
  'angry': ('mf', ['অন্ধ নাকি রে', 'দেখে চালাতে পারিস না', 'রাস্তাটা কি তোর বাবার', 'চোখের মাথা খেয়েছিস']),
  'hurt':  ('mf', ['বাবা গো, মরে গেলাম', 'ও মা গো']),
  'warn':  ('mf', ['আরে আরে, সাবধানে', 'আস্তে চালান দাদা']),
}
TALK = {  # said, not shouted
  'pump':   ('m', ['জিরো দেখে নিন দাদা', 'কত টাকার তেল দেব দাদা']),
  'filled': ('m', ['হয়ে গেছে দাদা, আসুন']),
  'credit': ('m', ['ঠিক আছে, পরে দেবেন']),
  'take':   ('mf', ['তাড়াতাড়ি যাবেন দাদা', 'সাবধানে নিয়ে যাবেন']),
  'happy':  ('mf', ['বাহ, একদম গরম আছে', 'অনেক ধন্যবাদ দাদা']),
  'late':   ('mf', ['এত দেরি হলো কেন', 'ঠান্ডা হয়ে গেছে তো']),
  'spilt':  ('mf', ['এ কী অবস্থা করেছেন']),
  'empty':  ('m', ['যাহ, তেল শেষ']),
  'papers': ('m', ['লাইসেন্স দেখি']), 'plead': ('m', ['আর হবে না স্যার']), 'mercy': ('m', ['ঠিক আছে, এবারের মতো ছাড়লাম']), 'nomercy': ('m', ['কোনো কথা শুনব না']),
  'left':   ('mf', ['বাঁ দিকে নিন']), 'right': ('mf', ['ডান দিকে নিন']), 'straight': ('mf', ['সোজা চলুন']), 'back': ('mf', ['গাড়ি ঘুরিয়ে নিন']), 'here': ('mf', ['ব্যাস, এখানেই রাখুন']),
  'hail':   ('mf', ['দাদা, যাবেন নাকি']), 'eat': ('m', ['আহ, দারুণ']),
}
CRY = {  # called out to the whole street
  'halt':   ('m', ['এই দাঁড়া', 'গাড়ি সাইডে লাগা']), 'scared': ('mf', ['ও বাবা, আস্তে চালান', 'মেরে ফেলবেন নাকি']),
  'puja':   ('mf', ['বলো দুর্গা মাই কি, জয়']), 'match': ('m', ['ছক্কা, ছক্কা', 'আউট, আউট']),
  'tea':    ('m', ['চা গরম, গরম চা']),
  'snack':  ('m', ['ঝালমুড়ি, ঝালমুড়ি', 'এই ফুচকা, ফুচকা']),
  'bus':    ('m', ['আস্তে লেডিস, কোলে বাচ্চা', 'বাঁয়ে চেপে, বাঁয়ে']),
}
SR = tts.sample_rate
def trim(x):
    k = np.where(np.abs(x) > .03 * np.abs(x).max())[0]; return x[max(0, k[0]-1500):k[-1]+900]
def say(text, sid, speed=1.0):
    return trim(np.array(tts.generate(text, sid=sid, speed=speed).samples, dtype=np.float64))
def shout(x, pitch):
    """Raise the voice, squash it and push the band where shouting lives."""
    with tempfile.TemporaryDirectory() as t:
        sf.write(t+'/a.wav', x/np.abs(x).max()*.7, SR)
        subprocess.run(['ffmpeg','-loglevel','error','-y','-i',t+'/a.wav','-af',f'rubberband=pitch={pitch}:formant=preserved,highpass=f=170,equalizer=f=2400:t=q:w=0.9:g=8,equalizer=f=1100:t=q:w=1:g=4,acompressor=threshold=0.06:ratio=9:attack=2:release=60:makeup=6,asoftclip=type=tanh,alimiter=limit=0.9','-ar',str(SR),t+'/b.wav'],check=True)
        return trim(sf.read(t+'/b.wav')[0])
def bend(x, curve):
    """Play faster and slower along the clip, which slides the pitch."""
    r = np.interp(np.linspace(0,1,len(x)), np.linspace(0,1,len(curve)), curve); at = np.cumsum(r); at = at[at < len(x)-1]; return np.interp(at, np.arange(len(x)), x)
def scream(sid, k):
    v = say('আ', sid, .5); n = len(v); core = v[int(n*.3):int(n*.62)]; fade = int(len(core)*.25)
    y = core.copy()
    while len(y) < SR*1.9:  # loop the vowel with cross-fades
        r = np.linspace(0,1,fade); y = np.concatenate([y[:-fade], y[-fade:]*(1-r)+core[:fade]*r, core[fade:]])
    t = np.arange(len(y))/SR; y = bend(y*(1+.18*np.sin(2*np.pi*27*t)), np.array([1.25,1.75,1.8,1.7,1.6,1.35,1.05])*k)
    e = np.minimum(1, np.arange(len(y))/(SR*.03))*np.minimum(1, (len(y)-np.arange(len(y)))/(SR*.3)); return shout(y*e, 1.0)
clips = []
for i, s in enumerate([2, 8, 14]): clips.append(('scream','m','আআআ!', scream(s, 1.0+.12*i)))
for i, s in enumerate([13, 0]): clips.append(('scream','f','আআআ!', scream(s, 1.0+.08*i)))
for kind, (_, ls) in LINES.items():
    for text in ls:
        for g, who, p in (('m', MEN[:3] if kind == 'curse' and 'বাচ্চা' in text else MEN[3:] if kind != 'warn' else MEN[:1], 1.22), ('f', WOMEN if kind == 'curse' and 'বাচ্চা' in text else WOMEN[:1], 1.1)):
            for s in who: clips.append((kind, g, text+'!', shout(say(text, s, .92), p)))
for table, mark, pitch, pace in ((TALK, '', 1.06, .9), (CRY, '!', 1.14, .8)):
    for kind, (sexes, ls) in table.items():
        for i, text in enumerate(ls):
            for g in sexes: clips.append((kind, g, text+mark, shout(say(text, (MEN[(i+len(kind))%5] if g == 'm' else WOMEN[i%2]), pace), pitch)))
os.makedirs(out, exist_ok=True); gap = np.zeros(int(SR*.25)); buf, at, meta = [gap], len(gap), []
for kind, g, text, x in clips:
    x = x/np.sqrt(np.mean(x**2))*.2; x = np.clip(x,-.97,.97); meta.append([kind, g, text, round(at/SR,3), round(len(x)/SR,3)]); buf += [x, gap]; at += len(x)+len(gap)
sf.write('/tmp/voices.wav', np.concatenate(buf), SR); subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/voices.wav','-c:a','libmp3lame','-b:a','56k',out+'/voices.mp3'],check=True)
json.dump(meta, open(out+'/voices.json','w'), ensure_ascii=False, separators=(',',':')); print(len(meta),'clips',round(at/SR,1),'s',os.path.getsize(out+'/voices.mp3')//1024,'KB')
