"""Writes the trailer's motion graphics as HyperFrames compositions (transparent, 1920x1080, rendered at 4K60)."""
import shutil
from pathlib import Path
T = Path(__file__).resolve().parent / "titles"
HEAD = """<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1920, height=1080"><title>{id}</title>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script><style>
@font-face{{font-family:Shoulders;src:url(fonts/big-shoulders-display-latin-800.woff2);font-weight:800}}
@font-face{{font-family:PlexMono;src:url(fonts/IBMPlexMono-Medium.woff2);font-weight:500}}
@font-face{{font-family:PlexSans;src:url(fonts/IBMPlexSans-SemiBold.woff2);font-weight:600}}
body{{margin:0;background:transparent;color:#ECE5D8;font-family:Shoulders;font-weight:800}}
#root{{position:relative;width:100%;height:100%;overflow:hidden}}
.clip{{position:absolute;inset:0}} .mono{{font-family:PlexMono;font-weight:500;letter-spacing:.22em;text-transform:uppercase}} .c{{position:absolute;left:0;right:0;text-align:center}} .b{{display:inline-block}}
{css}</style></head><body><div id="root" data-composition-id="{id}" data-start="0" data-width="1920" data-height="1080" data-duration="{dur}" data-fps="60"><section class="clip" id="all" data-start="0" data-duration="{dur}">
{body}
</section></div><script>const tl=gsap.timeline({{paused:true}});
{js}
window.__timelines["{id}"]=tl;</script></body></html>"""
def comp(id, dur, css, body, js): (shutil.copytree(T / "fonts", T / id / "fonts", dirs_exist_ok=True), (T / id / "hyperframes.json").write_text('{"name":"%s"}' % id), (T / id / "index.html").write_text(HEAD.format(id=id, dur=dur, css=css, body=body, js=js), encoding="utf-8"))
num = "const o={v:%s};tl.to(o,{v:%s,duration:%s,ease:'%s',onUpdate(){document.querySelector('%s').textContent=Math.round(o.v).toLocaleString('en-US')}},%s);"

# 6.00 s: the link is gone, and when we are
comp("dead", 2, "#sig{top:512px;font-size:30px;color:#93A6FF} #ago{top:428px;font-size:190px;line-height:1;letter-spacing:.015em} path{fill:none;stroke:#93A6FF;stroke-width:2.5}",
"""<svg id="wv" class="c" width="1920" height="1080" viewBox="0 0 1920 1080"><path id="w" d=""/></svg><div class="c mono" id="sig"><span class="b" id="sg">No signal</span></div><div class="c" id="ago"><span class="b" id="ag"><span>833</span> DAYS EARLIER</span></div>""",
"""const w=document.getElementById('w'),s={a:1};const draw=()=>{let d='M560 620';for(let i=1;i<=160;i++){const x=560+i*5,k=Math.sin(i/160*Math.PI);d+=`L${x} ${(620+s.a*k*52*Math.sin(i*.9+s.a*9)*Math.sin(i*.23+2)).toFixed(2)}`}w.setAttribute('d',d)};draw();
tl.to(s,{a:0,duration:.36,ease:'power3.out',onUpdate:draw},.02).fromTo('#sg',{opacity:0},{opacity:1,duration:.03},.3).to('#sg',{opacity:.25,duration:.03},.38).to('#sg',{opacity:1,duration:.03},.44).to(['#sg','#wv'],{opacity:0,duration:.05},.95)
.fromTo('#ag',{opacity:0,scale:1.09},{opacity:1,scale:1,duration:.16,ease:'power4.out'},1.0).to('#ag',{scale:.975,duration:.84,ease:'none'},1.16);""")

# 60.50 s: what was promised, what the Sun gave
comp("toll", 3.5, """.l{font-size:27px;color:#ECE5D8b0} .n{font-size:228px;line-height:.92} #p{position:absolute;left:300px;top:250px} #g{position:absolute;left:300px;top:560px} #gn{color:#FF5A1F} .bar{position:absolute;left:300px;height:7px;transform-origin:0 50%} #b1{top:512px;width:1320px;background:#ECE5D8} #b2{top:822px;width:902px;background:#FF5A1F} #b3{top:822px;left:1202px;width:418px;background:repeating-linear-gradient(90deg,#ECE5D855 0 5px,transparent 5px 15px)}""",
"""<div id="p"><div class="mono l">The forecast promised</div><div class="n" id="pn"><span id="a">0</span> DAYS</div></div><div class="bar" id="b1"></div><div id="g"><div class="mono l">The Sun gave</div><div class="n" id="gn"><span id="b">0</span></div></div><div class="bar" id="b2"></div><div class="bar" id="b3"></div>""",
"tl.fromTo('#p',{opacity:0},{opacity:1,duration:.08},.32).fromTo('#b1',{scaleX:0},{scaleX:1,duration:.62,ease:'power3.out'},.32);" + num % (0, 1219, .6, "power3.out", "#a", .32) +
"tl.fromTo('#g',{opacity:0},{opacity:1,duration:.08},1.42).fromTo('#b2',{scaleX:0},{scaleX:1,duration:.4,ease:'power2.in'},1.1+.32).fromTo('#b3',{opacity:0},{opacity:1,duration:.2},1.95);const q={v:0};tl.to(q,{v:833,duration:.4,ease:'power2.in',onUpdate(){document.querySelector('#b').textContent=Math.round(q.v)}},1.42).fromTo('#gn',{scale:1.07,transformOrigin:'0 60%'},{scale:1,duration:.35,ease:'power4.out'},1.82).to(['#p','#g','#b1','#b2','#b3'],{opacity:0,duration:.25},3.2);")

# 67.50 s: the loop in words, the days running underneath, and one day more than last time
words = [("BUILD", 0, .5), ("PLAN", .5, .5), ("LAUNCH", 1, 1.5), ("FLY", 2.5, 1.5), ("LOSE IT", 4, .5), ("AGAIN", 4.5, .5), ("BUILD", 5, .25), ("PLAN", 5.25, .25), ("LAUNCH", 5.5, .75), ("FLY", 6.25, .75), ("LOSE IT", 7, .25), ("AGAIN", 7.25, 1.25)]
js = "".join(f"tl.fromTo('#w{i}',{{opacity:0,scale:1.14}},{{opacity:1,scale:1,duration:{min(.1, d * .4)},ease:'power4.out'}},{t}).to('#w{i}',{{scale:.97,duration:{d - .12:.3f},ease:'none'}},{t + .1:.3f}).set('#w{i}',{{opacity:0}},{t + d - .005:.3f});" for i, (_, t, d) in enumerate(words))
comp("loop", 12, ".w{top:390px;font-size:300px;line-height:1;text-shadow:0 0 60px #000a,0 4px 24px #0008} #d{top:905px;font-size:54px;letter-spacing:.24em;text-shadow:0 0 14px #000c} #far{top:982px;font-size:28px;color:#C9A15A;text-shadow:0 0 14px #000c}",
"".join(f'<div class="c w"><span class="b" id="w{i}">{w}</span></div>' for i, (w, _, _) in enumerate(words)) + '<div class="c mono" id="d"><span class="b" id="dd">Day <span id="n">0</span></span></div><div class="c mono" id="far"><span class="b" id="ff">Further than last time</span></div>',
js + "const o={v:0};tl.to(o,{v:834,duration:8.5,ease:'power1.in',onUpdate(){document.querySelector('#n').textContent=Math.round(o.v)}},0).to('#dd',{color:'#C9A15A',scale:1.25,duration:.5,ease:'power2.out'},8.5).fromTo('#ff',{opacity:0},{opacity:1,duration:.5},9.0).to(['#dd','#ff'],{opacity:0,duration:.5},11.3);")

# 80.00 s: the name. The letters come alone, so that the light can pass between them; the rest is a second layer.
comp("name", 7, "#n{top:142px;font-size:352px;line-height:1;white-space:nowrap} #n span{display:inline-block}",
'<div class="c" id="n">' + "".join(f"<span>{c}</span>" for c in "STORMPROOF") + "</div>",
"tl.fromTo('#n span',{x:i=>(i-4.5)*-9,opacity:0},{x:0,opacity:1,duration:1.5,ease:'power3.out',stagger:{each:.035,from:'center'}},0).to('#n span',{x:i=>(i-4.5)*5,duration:5.4,ease:'none'},1.6);")
comp("call", 7, "#t{top:536px;font-family:PlexSans;font-weight:600;font-size:40px;letter-spacing:.01em} #k{top:632px} #btn{display:inline-block;background:#C9A15A;color:#0D1016;font-size:62px;line-height:1;padding:19px 46px 21px;letter-spacing:.03em} #a{top:772px;font-size:29px;letter-spacing:.08em;text-transform:none} #c{top:1016px;font-family:PlexSans;font-weight:600;font-size:17px;color:#ECE5D88c}",
"""<div class="c" id="t"><span class="b" id="t1">Build it on the forecast.</span> <span class="b" id="t2">Fly it under the real Sun.</span></div><div class="c" id="k"><span id="btn">PLAY FREE NOW, IN YOUR BROWSER</span></div><div class="c mono" id="a"><span class="b" id="aa">iyadabouelseoud.github.io/stormproof</span></div><div class="c" id="c"><span class="b" id="cc">Captured in the game. Space weather data: NASA OMNIWeb. Not endorsed by NASA.</span></div>""",
"tl.fromTo('#t1',{opacity:0,y:14},{opacity:1,y:0,duration:.45,ease:'power3.out'},1.0).fromTo('#t2',{opacity:0,y:14},{opacity:1,y:0,duration:.45,ease:'power3.out'},1.6).fromTo('#btn',{opacity:0,scale:.92},{opacity:1,scale:1,duration:.35,ease:'back.out(1.6)'},2.5).fromTo('#aa',{opacity:0},{opacity:1,duration:.35},2.9).fromTo('#cc',{opacity:0},{opacity:1,duration:.5},3.3).to('#btn',{scale:1.035,duration:.5,ease:'sine.inOut',yoyo:true,repeat:3},4.0);")
