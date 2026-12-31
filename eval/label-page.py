"""Makes one labelling page per person:  python eval/label-page.py <folder with requests-PRIVATE.json>

Each page is a single file that works offline, on a computer or a phone. It holds other people's posts, so it stays
in that folder and never goes online. It shows no AI answers, because these labels are what the AI is tested against.
"""
import json
import pathlib
import sys

folder = pathlib.Path(sys.argv[1])
requests = json.loads((folder / "requests-PRIVATE.json").read_text("utf8"))
QUESTIONS = [
    ("Deadline", "When must it be finished?", "“by Friday”, “within a month”", "“ASAP”, “quickly”"),
    ("Pages", "Which pages, or how many?", "“Home, About, Contact”, “one page”", "“5-10 pages”, “a few pages”"),
    ("Payments", "Must the site take payments?", "“checkout”, “online payment”", "only “online store”"),
    ("Text", "Who writes the words?", "“I will provide the content”", "“content will be discussed”"),
    ("Photos", "Who supplies photos and logo?", "“I have the photos”", "“use good images”"),
    ("Changes", "How many rounds of changes?", "“two revisions”", "“a few changes”, “unlimited”"),
    ("Finished", "What counts as finished?", "“live on my domain”, “hand over the source code”", "“when I am happy”"),
    ("Contact form", "Do they want one?", "“contact form”, “quote form”", "“customers can get in touch”"),
    ("Self-editing", "Will they edit the site?", "“admin panel”, “I can update it myself”", "“easy to manage”"),
]
PAGE = r"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Labels: @NAME@</title><style>
*{box-sizing:border-box;margin:0}body{font:17px/1.5 system-ui,"Segoe UI",sans-serif;background:#f3f0e6;color:#0e0f11}button{font:inherit;cursor:pointer}
header{position:sticky;top:0;z-index:2;background:#0e0f11;color:#fff;padding:10px 18px;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center}header b{color:#ffc400}header .bar{flex:1;min-width:120px;height:8px;background:#ffffff30}header .bar i{display:block;height:100%;background:#ffc400;transition:width .2s}
header button{background:none;border:2px solid #fff;color:#fff;padding:6px 14px}header .go{background:#ffc400;border-color:#ffc400;color:#0e0f11;font-weight:700}
main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,33rem);gap:28px;padding:20px;max-width:90rem;margin:0 auto}
#msg{white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;padding:22px 26px;max-height:calc(100vh - 100px);overflow:auto;font-size:18px}#msg:focus{outline:none}
.q{padding:9px 12px;border-left:6px solid #0000;border-bottom:1px solid #0002}.q.on{background:#fff;border-color:#ffc400}.q p{display:flex;justify-content:space-between;gap:12px;align-items:center}.q small{display:none;color:#55565d;margin-top:5px;line-height:1.4}.q.on small{display:block}
.a{display:flex;flex:none}.a button{border:2px solid #0e0f11;background:#fff;padding:5px 11px;margin-left:-2px}.a [aria-pressed=true]{background:#0e0f11;color:#fff}
.help{padding:12px;color:#55565d;font-size:15px}.rest{margin:12px;background:#0e0f11;color:#fff;border:0;padding:12px 18px;font-weight:700}
dialog{border:0;padding:26px;max-width:36rem;margin:auto}dialog textarea{width:100%;height:9rem;margin:12px 0;font:14px monospace}
@media(max-width:800px){main{grid-template-columns:1fr;padding:12px;gap:12px}#msg{max-height:42vh;padding:14px 16px;font-size:16px}.a button{padding:8px 11px}}
</style>
<header><b>@NAME@</b><span id="at"></span><div class="bar"><i id="bar"></i></div><button id="back">Back</button><button id="next">Next</button><button id="send" class="go">Copy my answers</button></header>
<main><div id="msg" tabindex="-1"></div><div><div id="qs"></div><button class="rest" id="rest">Everything else: not said (Enter)</button>
<p class="help">Judge the words, not what is likely. If you are guessing, it isn’t “Said”. Don’t compare with the others yet, and don’t use any AI. Keys: S, U, N, arrows up and down, Enter for the rest, arrow right for the next message. It saves by itself.</p></div></main>
<dialog id="box"><p id="left"></p><textarea id="code" readonly></textarea><p>Send this text to Saud on WhatsApp. It holds only your letters, no messages.</p><p style="margin-top:14px"><button onclick="box.close()">Close</button></p></dialog>
<script>
const NAME='@NAME@',R=@REQUESTS@,Q=@QUESTIONS@,KEY='readback-labels-'+NAME,$=i=>document.getElementById(i)
let L={};try{L=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
let r=Math.max(0,R.findIndex(x=>(L[x.no]||'').replace(/\./g,'').length<9)),q=0
const row=()=>(L[R[r].no]||'.........').split(''),done=()=>R.filter(x=>/^[SUN]{9}$/.test(L[x.no]||'')).length
const save=a=>{L[R[r].no]=a.join('');try{localStorage.setItem(KEY,JSON.stringify(L))}catch{}}
function draw(){const a=row();$('at').textContent=`Message ${r+1} of ${R.length}, ${done()} finished`;$('bar').style.width=done()/R.length*100+'%'
$('qs').replaceChildren(...Q.map(([t,ask,s,u],i)=>{const d=document.createElement('div');d.className='q'+(i===q?' on':'');d.onclick=()=>{q=i;draw()}
const p=document.createElement('p'),n=document.createElement('span'),b=document.createElement('b'),k=document.createElement('span');b.textContent=t+'. ';n.append(b,ask);k.className='a'
for(const [c,w] of [['S','Said'],['U','Unclear'],['N','Not said']]){const e=document.createElement('button');e.textContent=w;e.setAttribute('aria-pressed',a[i]===c);e.onclick=v=>{v.stopPropagation();set(i,c)};k.append(e)}
p.append(n,k);const h=document.createElement('small');h.textContent=`Said: ${s}. Unclear: ${u}.`;d.append(p,h);return d}))}
function show(){$('msg').textContent=R[r].text;$('msg').scrollTop=0;q=Math.max(0,row().indexOf('.'));draw()}
function set(i,c){const a=row();a[i]=c;save(a);const n=a.indexOf('.');q=n<0?i:a.indexOf('.',i)<0?n:a.indexOf('.',i);draw()}
function go(d){r=Math.min(R.length-1,Math.max(0,r+d));show()}
function rest(){const a=row();if(a.includes('.')){save(a.map(x=>x==='.'?'N':x));draw()}else go(1)}
$('back').onclick=()=>go(-1);$('next').onclick=()=>go(1);$('rest').onclick=rest
$('send').onclick=async()=>{const t=`READBACK ${NAME} `+R.map(x=>x.no+':'+(L[x.no]||'.........')).join(' ');$('code').value=t;const n=R.length-done();$('left').textContent=n?`${n} messages are not finished yet. You can still send what you have.`:'All finished. Thank you!';box.showModal();$('code').select();try{await navigator.clipboard.writeText(t)}catch{}}
addEventListener('keydown',e=>{if(box.open||e.ctrlKey||e.metaKey)return;const k=e.key.toUpperCase();if('SUN'.includes(k)&&k.length===1)set(q,k);else if(k==='ENTER')rest();else if(k==='ARROWDOWN')q=Math.min(8,q+1),draw();else if(k==='ARROWUP')q=Math.max(0,q-1),draw();else if(k==='ARROWRIGHT')go(1);else if(k==='ARROWLEFT')go(-1);else return;e.preventDefault()})
show()
</script></html>"""
for name in ("Saud", "Harsh", "Parva"):
    mine = [{"no": r["no"], "text": f"{r['title']}\n\n{r['text']}"} for r in requests if name in (r["a"], r["b"])]
    safe = lambda x: json.dumps(x, ensure_ascii=False).replace("</", "<\\/")
    (folder / f"label-{name.lower()}.html").write_text(PAGE.replace("@REQUESTS@", safe(mine)).replace("@QUESTIONS@", safe(QUESTIONS)).replace("@NAME@", name), "utf8")
    print(name, len(mine), "messages")
