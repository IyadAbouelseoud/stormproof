"""Cuts, grades and finishes the trailer on the graphics chip.
    uv run --no-project --python 3.12 --with moderngl --with numpy python trailer/edit.py rough          -> out/rough.mp4 (960x540, from out/draft)
    ... edit.py master [--from=0 --to=90 --part=a]                                                       -> out/master[-a].mov (3840x2160, ProRes 422 HQ 10 bit)
    ... edit.py stills 1.2,5.8,33                                                                        -> out/look/<t>.png
Everything between the pictures is a function of time below: the cut list, the hits, the wipes, the light."""
import os, json, math, subprocess, sys, threading, queue
from pathlib import Path
import numpy as np
import moderngl

HERE = Path(__file__).resolve().parent; OUT = HERE / "out"; FPS = 60; END = 90.0
PIECE = 1 << 20                                     # Windows refuses a whole 33 MB picture in one go when memory is short: it travels in pieces
mode = sys.argv[1]; flag = lambda n, d: next((a.split("=", 1)[1] for a in sys.argv if a.startswith(f"--{n}=")), d)
SRC = flag("src", "draft" if mode == "rough" else "final"); W, H = (960, 540) if mode == "rough" or flag("size", "") == "small" else (3840, 2160)

# ---- the cut: start, shot, seconds into the take, fade in ------------------------------------------
CUT = [(0, "h1"), (2, "h2"), (3.5, "h3"), (6, None), (8, "b0"), (9.5, "b1"), (12, "b5"), (13.5, "b2"), (14.25, "b3"), (15, "b4"), (16, "b6"), (19.5, "p1"), (20.75, "p3"), (22.75, "p2"),
       (24, "l1"), (25, "l2"), (26, "l3"), (27, "l4"), (28, "l0"), (29.5, "c2"), (30.5, "c1"), (32, "l5"), (34, "l6"), (36, "l7"), (37.5, "l8"), (39.5, "l9"), (41.5, "l10"), (43, "s1", .06), (46.5, "s2"), (48, "s3"),
       (50.5, "o1"), (52, "o2"), (54, "o3"), (55, "o4"), (57, "o5"), (58.5, "f1"), (60.5, None), (64, "w1", .9), (65.5, "p4")]
CUT += [(67.5 + i * .5, f"m{i + 1}") for i in range(10)] + [(72.5 + i * .25, f"m{i % 10 + 1}", .5 if i < 10 else .75) for i in range(14)]
CUT += [(76, "y1"), (80, "t1", 0, .35), (87, "e1", 0, .3)]
CUT = [(c + (0, 0))[:4] for c in CUT]
CARDS = [(6.0, "dead", 2), (50.5, "ghost", 1.5), (58.5, "day", 1.8), (60.5, "toll", 3.5), (65.5, "change", 2), (67.5, "loop", 12), (80.0, "name", 7), (80.0, "call", 7)]

# ---- what happens at a moment ------------------------------------------------------------------------
HITS = {0: .5, 2: .5, 3.5: .6, 13.8: .22, 14.55: .22, 15.34: .3, 32: 1, 34: .5, 44: .8, 52: .7, 57: .9, 58.5: .7, 64: .8, 67.5: .4, 72.5: .4, 80: .9}
# Light that spreads from a place: colour, strength, and where (from the bottom left).
FLASH = {32: (1, .60, .26, 1.5, .42, .30), 44: (1, .66, .34, 2.4, .636, .606), 80: (1, .66, .36, 1.8, .5, .30)}
WHIP = {9.5: (-1, .15), 16: (.7, -.4), 19.5: (1, 0), 20.75: (0, 1), 22.75: (-.8, 0), 34: (0, -1), 36: (0, 1), 37.5: (0, 1), 46.5: (.8, .2), 50.5: (-1, 0), 54: (1, .1), 65.5: (1, .3), 67.5: (1, 0)}
WHIP |= {67.5 + i * .5: (1, 0) for i in range(1, 10)}
GLITCH = [(5.42, 6.0, .25, 1), (53.72, 53.95, .5, .2), (57.5, 58.5, .1, .8), (60.32, 60.5, .6, 1)]
# Shots with the interface: pushed in on what must be read. Zoom from, to, and the point held (from the top left).
PUSH = {"b5": (1.0, 1.12, .7, .8), "p3": (1.06, 1.5, .99, .05), "o4": (1.0, 1.3, .99, .62), "w1": (1.25, 1.7, .86, .25)}
ease = lambda x: x * x * (3 - 2 * x)
clamp = lambda x, a=0.0, b=1.0: min(b, max(a, x))


def moment(t):
    """Zoom, shift, roll, blur, colour split, broken signal, flash and fade at t."""
    z, sx, sy, ro, bx, by, ca = 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, .0009
    for h, a in HITS.items():
        d = t - h
        if 0 <= d < 1:
            z += .05 * a * math.exp(-d / .11); e = (a * math.exp(-d / .2)) ** 2 * .011; ca += .0045 * a * math.exp(-d / .09)
            sx += e * (math.sin(t * 71) + .6 * math.sin(t * 113 + 1)); sy += e * (math.sin(t * 83 + 2) + .6 * math.sin(t * 127)); ro += e * .5 * math.sin(t * 61 + 4)
    for h, (x, y) in WHIP.items():
        n = .075 if 67.5 < h < 73 else .11; d = (t - h) / n
        if -1 < d < 1:
            k = (1 + d) ** 3 if d < 0 else -((1 - d) ** 3); v = (1 - abs(d)) ** 2
            sx += x * k * .34; sy += y * k * .34; bx += x * v * .3; by += y * v * .3
    g = 0.0
    for a, b, p, q in GLITCH:
        if a <= t < b: g = max(g, p + (q - p) * ((t - a) / (b - a)) ** 1.6)
    fl, at = np.zeros(3), (.5, .5)
    for h, (r, gg, b, a, x, y) in FLASH.items():
        d = t - h
        if 0 <= d < .9: fl = np.array([r, gg, b]) * a * math.exp(-d / .13); at = (x, y)
    fade = 1.0
    if t > 89.5: fade = 1 - ease(clamp((t - 89.5) / .4))
    return dict(zoom=z, shift=(sx, sy), roll=ro, blur=(bx, by), ca=ca, glitch=g, flash=tuple(fl), flashat=at, fade=fade)


# ---- subtitles: made by subs.mjs, one plate a line ------------------------------------------------------
SUBS = json.loads((HERE / "subs.json").read_text(encoding="utf-8"))

# ---- frames from files, read ahead --------------------------------------------------------------------
class Reader:
    def __init__(self, file, at, frames, fmt="x2bgr10le", hold=True):
        vf = f"scale={W}:{H}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt709" if fmt != "rgba" else f"scale={W}:{H}:flags=lanczos"
        self.file = file; self.p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{max(0, at):.5f}", "-i", str(file), "-frames:v", str(frames), "-vf", vf + f",format={fmt}", "-f", "rawvideo", "-blocksize", str(PIECE), "pipe:1"], stdout=subprocess.PIPE, bufsize=0)
        self.q = queue.Queue(3); self.last = None; self.stop = False; threading.Thread(target=self.run, daemon=True).start()
    def run(self):
        size = W * H * 4
        while not self.stop:
            b = bytearray(size); m = memoryview(b); n = 0
            while n < size:
                k = self.p.stdout.readinto(m[n:])
                if not k: break
                n += k
            if n < size:
                if self.p.wait() and not self.stop: print("a clip stopped early:", self.file, flush=True); os._exit(1)      # never hold its last picture and carry on
                self.put(None); return
            self.put(b)
    def put(self, b):
        while not self.stop:
            try: self.q.put(b, timeout=.5); return
            except queue.Full: pass
    def next(self):
        if self.last != "end":
            b = self.q.get()
            if b is None: self.last = "end"
            else: return b
        return None                                    # the take is over: its last picture is held
    def close(self): self.stop = True; self.p.kill()


# ---- the chip -------------------------------------------------------------------------------------------
gl = moderngl.create_standalone_context(require=430)
VS = "#version 430\nout vec2 v;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;v=p;gl_Position=vec4(p*2.-1.,0,1);}"
COMMON = """#version 430
in vec2 v;uniform vec2 res;uniform float t;
vec3 lin(vec3 c){return mix(c/12.92,pow((max(c,0.)+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(max(c,1e-7),vec3(1./2.4))-.055,step(.0031308,c));}
float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
"""
vao = {}
def prog(fs):
    p = gl.program(vertex_shader=VS, fragment_shader=COMMON + fs); vao[p.glo] = gl.vertex_array(p, []); return p
def draw(p, fbo, **u):
    fbo.use(); gl.viewport = (0, 0, *fbo.size)
    for k, x in u.items():
        if isinstance(x, moderngl.Texture) or isinstance(x, moderngl.Texture3D):
            if k in p: i = list(u).index(k); x.use(i); p[k].value = i
        elif k in p: p[k].value = x
    vao[p.glo].render(moderngl.TRIANGLES, 3)
def target(w, h, mip=False):
    x = gl.texture((max(1, w), max(1, h)), 4, dtype="f2"); x.filter = (moderngl.LINEAR, moderngl.LINEAR); x.repeat_x = x.repeat_y = False; return x, gl.framebuffer([x])
def packed(): x = gl.texture((W, H), 1, dtype="u4"); x.filter = (moderngl.NEAREST, moderngl.NEAREST); return x

UNPACK = prog("uniform usampler2D s;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);p.y=int(res.y)-1-p.y;uint c=texelFetch(s,p,0).r;o=vec4(lin(vec3(c&1023u,(c>>10)&1023u,(c>>20)&1023u)/1023.),1);}")
UNRGBA = prog("uniform usampler2D s;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);p.y=int(res.y)-1-p.y;uint c=texelFetch(s,p,0).r;o=vec4(lin(vec3(c&255u,(c>>8)&255u,(c>>16)&255u)/255.),float(c>>24)/255.);}")
SCENE = prog("""uniform sampler2D a,b;uniform float mixk,zoom,roll,ca,glitch,hasA,hasB;uniform vec2 shift,blur;out vec4 o;
vec2 mir(vec2 u){return 1.-abs(1.-mod(u,2.));}
vec3 at(vec2 u){vec3 c=vec3(0);if(mixk<1.&&hasB>.5)c+=texture(b,mir(u)).rgb*(1.-mixk);if(hasA>.5)c+=texture(a,mir(u)).rgb*mixk;return c;}
void main(){vec2 u=v-.5;float as=res.x/res.y;u.x*=as;float c=cos(roll),s=sin(roll);u=mat2(c,-s,s,c)*u;u.x/=as;u=u/zoom+.5-shift;
 float f=floor(t*30.);
 if(glitch>0.){float row=floor(v.y*mix(10.,46.,h(vec3(f,1,2))));float r=h(vec3(row,f,3));if(r<glitch*.75)u.x+=(h(vec3(row,f,7))-.5)*.55*glitch;u.y+=step(.93-glitch*.2,h(vec3(f,5,9)))*(h(vec3(f,2,2))-.5)*.3*glitch;}
 vec2 r=(v-.5);float k=ca*(1.+glitch*9.);
 vec3 col=vec3(0);int n=(abs(blur.x)+abs(blur.y))>.002?28:1;
 for(int i=0;i<n;i++){vec2 q=u;if(n>1)q+=blur*((float(i)+h(vec3(gl_FragCoord.xy,f)))/float(n)-.5);
  col+=vec3(at(q+r*k*2.+vec2(k*glitch*2.,0)).r,at(q).g,at(q-r*k*2.-vec2(k*glitch*2.,0)).b);}
 col/=float(n);
 if(glitch>0.){float g=h(vec3(floor(gl_FragCoord.xy/res*vec2(960,270)),floor(t*60.)));float band=smoothstep(.0,.06,abs(fract(v.y*1.3-t*2.1)-.5)-.42);col=mix(col,vec3(g*g)*vec3(.62,.66,.8)*.55,clamp(glitch*glitch*.8+band*glitch*.5,0.,1.));}
 o=vec4(col,1);}""")
OVER = prog("uniform sampler2D a,b;uniform float k;out vec4 o;void main(){vec4 c=texture(b,v);o=vec4(mix(texture(a,v).rgb,c.rgb,c.a*k),1);}")
# Beams from the Sun: they differ by angle, fade with distance, and the letters stand in their way.
RAYS = prog("""uniform sampler2D b;uniform float hasB;uniform vec2 sun;out vec4 o;void main(){vec2 as=vec2(res.x/res.y,1.),d=(v-sun)*as;float r=length(d),a=atan(d.x,d.y),occ=0.;
 if(hasB>.0)for(int i=0;i<56;i++){float k=(float(i)+h(vec3(gl_FragCoord.xy,floor(t*60.))))/56.;occ+=texture(b,mix(sun,v,k)).a;}
 float s=.5+.5*(sin(a*19.+t*.23)*.42+sin(a*43.-t*.17+1.3)*.33+sin(a*101.+t*.11+4.)*.25);s=pow(s,2.2);
 float V=exp(-occ/56.*r*22.*hasB);
 o=vec4(mix(vec3(1.,.42,.14),vec3(1.,.74,.44),exp(-r*2.4))*(s*.85+.10)*exp(-r*2.7)*V*smoothstep(0.,.05,r),1);}""")
DOWN = prog("uniform sampler2D a;uniform float knee;out vec4 o;void main(){vec2 p=.5/vec2(textureSize(a,0));vec3 c=(texture(a,v+p*vec2(1,1)).rgb+texture(a,v+p*vec2(-1,1)).rgb+texture(a,v+p*vec2(1,-1)).rgb+texture(a,v-p).rgb)*.25;if(knee>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(knee*.5,knee*2.,l);}o=vec4(c,1);}")
BLUR = prog("uniform sampler2D a;uniform vec2 d;out vec4 o;void main(){vec2 p=d/vec2(textureSize(a,0));vec3 c=texture(a,v).rgb*.1964;float w[4]=float[4](.2969,.0945,.0104,.0004);float x[4]=float[4](1.4118,3.2941,5.1765,7.0588);for(int i=0;i<4;i++)c+=(texture(a,v+p*x[i]).rgb+texture(a,v-p*x[i]).rgb)*w[i];o=vec4(c,1);}")
FIN = prog("""uniform sampler2D a,g1,g2,g3,rays;uniform sampler3D lut;uniform vec3 flash;uniform vec2 flashat;uniform float fade,raysk,grade,quiet;out vec4 o;
void main(){vec3 c=texture(a,v).rgb;
 // glow: a tight one, a wide one, and the red ring that film gets round a lamp
 c+=texture(g1,v).rgb*.055+texture(g2,v).rgb*.06+texture(g3,v).rgb*vec3(.085,.045,.022);
 c+=texture(rays,v).rgb*raysk;
 vec2 fd=(v-flashat)*vec2(res.x/res.y,1.);c+=flash*(exp(-dot(fd,fd)*7.)+.10*exp(-dot(fd,fd)*.8));vec2 d=(v-.5)*vec2(res.x/res.y,1.);c*=mix(1.,1.-.42*smoothstep(.45,1.12,length(d)),quiet);
 vec3 e=enc(c);e=e/(1.+max(e-.86,0.)*.55);e=clamp(e,0.,1.);
 vec3 l=texture(lut,e*(32./33.)+.5/33.).rgb;o=vec4(mix(e,l,grade)*fade,1);}""")
CARD = prog("uniform sampler2D a,b;uniform float k,glow;uniform sampler2D g;out vec4 o;void main(){vec4 c=texture(b,v);vec3 x=texture(a,v).rgb;x+=enc(texture(g,v).rgb)*glow*k;o=vec4(mix(x,enc(c.rgb),c.a*k),1);}")
PRE = prog("uniform sampler2D a;out vec4 o;void main(){vec4 c=texture(a,v);o=vec4(c.rgb*c.a,1);}")
PACK = prog("""uniform sampler2D a;uniform float grain;out uint o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);p.y=int(res.y)-1-p.y;vec3 c=texelFetch(a,p,0).rgb;
 vec2 q=vec2(p)*(2160./res.y)/1.7;float f=floor(t*60.+.5);vec2 i=floor(q),w=fract(q);w=w*w*(3.-2.*w);
 #define N(o_) (h(vec3(i+o_,f))+h(vec3(i+o_+57.,f+91.))-1.)
 float n=mix(mix(N(vec2(0)),N(vec2(1,0)),w.x),mix(N(vec2(0,1)),N(vec2(1)),w.x),w.y);
 float y=dot(c,vec3(.2126,.7152,.0722));c+=n*grain*(.25+1.5*sqrt(clamp(y,0.,1.))*(1.-.75*y))*step(.0005,y+.0004);
 c+=(h(vec3(vec2(p),f))+h(vec3(vec2(p)+13.,f+7.))-1.)/1023.;
 uvec3 u=uvec3(clamp(c,0.,1.)*1023.+.5);o=u.r|(u.g<<10)|(u.b<<20);}""")

def cube(f):
    if not f.exists(): x = np.stack(np.meshgrid(*[np.linspace(0, 1, 33)] * 3, indexing="ij"), -1)[..., ::-1]
    else: x = np.array([l.split() for l in f.read_text().splitlines() if l and (l[0].isdigit() or l[0] == "-")], "f4").reshape(33, 33, 33, 3)
    q = gl.texture3d((33, 33, 33), 3, x.astype("f4").copy(order="C").tobytes(), dtype="f4"); q.filter = (moderngl.LINEAR, moderngl.LINEAR); q.repeat_x = q.repeat_y = q.repeat_z = False; return q
LUT = cube(HERE / "grade.cube")

raw_t = [packed() for _ in range(2)]; src = [target(W, H) for _ in range(2)]; comp, comp2, look, look2 = (target(W, H) for _ in range(4))
sizes = [(W // 4, H // 4), (W // 16, H // 16), (W // 40, H // 40)]; halves = target(W // 2, H // 2); glow = [(target(*s), target(*s)) for s in sizes]; ray, ray2 = target(W // 2, H // 2), target(W // 2, H // 2)
rawcard = packed(); cards = {n: target(W, H) for _, n, _ in CARDS}; cgl = target(W // 8, H // 8), target(W // 8, H // 8); tiny = target(160, 90)
packt = gl.texture((W, H), 1, dtype="u4"); packf = gl.framebuffer([packt])
black = gl.texture((1, 1), 4, bytes(4)); gl.disable(moderngl.BLEND)
plates = {}
def plate(name):
    if name not in plates:
        b = subprocess.run(["ffmpeg", "-v", "error", "-i", str(OUT / "subs" / f"{name}.png"), "-vf", f"scale={W}:{H}:flags=lanczos,format=rgba", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
        rawcard.write(b); x = target(W, H); draw(UNRGBA, x[1], s=rawcard, res=(W, H)); plates.clear(); plates[name] = x
    return plates[name][0]
def glows(x):
    draw(DOWN, halves[1], a=x, knee=.55); prev = halves[0]
    for a, b in glow:
        draw(DOWN, a[1], a=prev, knee=0.0)
        for _ in range(2): draw(BLUR, b[1], a=a[0], d=(1.0, 0.0)); draw(BLUR, a[1], a=b[0], d=(0.0, 1.0))
        prev = a[0]


def render(ts, emit):
    open_, missing = {}, set(); held = {}
    folder = OUT / SRC; ext = "mp4" if SRC == "draft" else "mov"
    def pic(i, t, slot):
        s, name, off, _ = CUT[i]
        if not name: return False
        if i not in open_:
            for j in [j for j in open_ if j < i - 1]: open_.pop(j).close(); held.pop(j, None)
            f = folder / f"{name}.{ext}"
            if not f.exists():
                if name not in missing: missing.add(name); print("missing", name, flush=True)
                return False
            open_[i] = Reader(f, max(0, off + (t - s) - .004), 99999)
        b = open_[i].next()
        if b is not None: raw_t[slot].write(b); draw(UNPACK, src[slot][1], s=raw_t[slot], res=(W, H)); held[i] = slot
        return True
    cr = {}
    for t in ts:
        i = max(k for k in range(len(CUT)) if CUT[k][0] <= t + 1e-6); s, name, off, fin = CUT[i]
        mixk = clamp((t - s) / fin) if fin else 1.0; mixk = ease(mixk)
        A, B = i % 2, 1 - i % 2
        hasA = pic(i, t, A); hasB = pic(i - 1, t, B) if mixk < 1 else False
        m = moment(t)
        if name in PUSH:
            z0, z1, px, py = PUSH[name]; end = CUT[i + 1][0]; z = z0 + (z1 - z0) * ease(clamp((t - s) / (end - s) * 1.25)); m['zoom'] *= z; m['shift'] = (m['shift'][0] + (px - .5) * (1 / z - 1), m['shift'][1] - (py - .5) * (1 / z - 1))
        draw(SCENE, comp[1], a=src[A][0], b=src[B][0], hasA=float(hasA), hasB=float(hasB), mixk=mixk, res=(W, H), t=t, **{k: m[k] for k in ("zoom", "shift", "roll", "blur", "ca", "glitch")})
        # cards
        live = []
        for at, n, d in CARDS:
            if at - 1e-6 <= t < at + d - 1e-6:
                f = OUT / "titles" / f"{n}.mov"
                if n not in cr and f.exists(): cr[n] = Reader(f, max(0, t - at - .004), 99999, "rgba")
                if n in cr:
                    b = cr[n].next()
                    if b is not None: rawcard.write(b); draw(UNRGBA, cards[n][1], s=rawcard, res=(W, H))
                    live.append((n, clamp((at + d - t) / .35) if n in ("name", "call") else 1.0))
            elif n in cr: cr.pop(n).close()
        x = comp; raysk = 0.0; rays = black
        nm = next((k for n, k in live if n == "name"), None)
        if name == "t1":
            draw(DOWN, tiny[1], a=x[0], knee=0.0); q = np.frombuffer(tiny[1].read(components=3, dtype="f4"), "f4").reshape(90, 160, 3).sum(-1); q = np.where(q >= q.max() * .8, q, 0); yy, xx = np.mgrid[0:90, 0:160]
            sun = (float((q * xx).sum() / q.sum() + .5) / 160, float((q * yy).sum() / q.sum() + .5) / 90); r = (W // 2, H // 2)
            draw(RAYS, ray[1], b=cards["name"][0], hasB=float(nm or 0), res=r, t=t, sun=sun); draw(BLUR, ray2[1], a=ray[0], d=(.6, 0.0)); draw(BLUR, ray[1], a=ray2[0], d=(0.0, .6)); rays = ray[0]; raysk = .62  * clamp((t - 80) / 1.4) * (nm or 1)
        if nm: draw(OVER, comp2[1], a=x[0], b=cards["name"][0], k=nm * .94); x = comp2
        glows(x[0])
        draw(FIN, look[1], a=x[0], g1=glow[0][0][0], g2=glow[1][0][0], g3=glow[2][0][0], rays=rays, lut=LUT, flash=m["flash"], flashat=m["flashat"], fade=m["fade"], raysk=raysk, grade=1.0, quiet=1.0, res=(W, H)); y, z = look, look2
        for n, k in live:
            if n == "name": continue
            draw(PRE, cgl[0][1], a=cards[n][0])
            for _ in range(2): draw(BLUR, cgl[1][1], a=cgl[0][0], d=(1.6, 0.0)); draw(BLUR, cgl[0][1], a=cgl[1][0], d=(0.0, 1.6))
            draw(CARD, z[1], a=y[0], b=cards[n][0], g=cgl[0][0], k=k, glow=.16 if n in ("dead", "toll") else .0); y, z = z, y
        for q in SUBS:
            if q["from"] <= t < q["to"]: draw(CARD, z[1], a=y[0], b=plate(q["id"]), g=black, k=min(clamp((t - q["from"]) / .08), clamp((q["to"] - t) / .1)), glow=0.0); y, z = z, y
        draw(PACK, packf, a=y[0], grain=.034, res=(W, H), t=t)
        emit(t, packf.read(components=1, dtype="u4"))
    for x in [*open_.values(), *cr.values()]: x.close()


def main():
    if mode == "stills":
        d = OUT / "look"; d.mkdir(exist_ok=True)
        for t in [float(x) for x in sys.argv[2].split(",")]:
            render([t], lambda _, b: subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "x2bgr10le", "-s", f"{W}x{H}", "-i", "-", "-frames:v", "1", str(d / f"{t:.2f}.png")], input=b, check=True))
        return
    a, b, part = float(flag("from", 0)), float(flag("to", END)), flag("part", ""); n0, n1 = round(a * FPS), round(b * FPS)
    head = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "x2bgr10le", "-s", f"{W}x{H}", "-framerate", "60", "-i", "-"]; mix = OUT / "mix.wav"
    tags = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]; conv = "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+lanczos"
    if mode == "rough": file = OUT / f"rough{part}.mp4"; cmd = head + ["-ss", str(a), "-i", str(mix), "-t", str(b - a), "-vf", conv + ",format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-c:a", "aac", "-b:a", "192k", *tags, str(file)]
    else: file = OUT / f"master{part and '-' + part}.mov"; cmd = head + ["-vf", conv + ",format=yuv422p10le", "-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", "-qscale:v", "5", *tags, str(file)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE); import time; s = time.time()
    render([n / FPS for n in range(n0, n1)], lambda _, x: [p.stdin.write(x[k:k + PIECE]) for k in range(0, len(x), PIECE)]); p.stdin.close(); p.wait(); e = time.time() - s
    print(f"{file.name}: {n1 - n0} frames in {e:.0f} s, {(n1 - n0) / e:.1f} a second, {file.stat().st_size / 1e6:.0f} MB")
main()
