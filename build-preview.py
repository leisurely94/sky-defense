"""Build the GitHub Pages night preview in a separate checkout."""
import base64
import re
import sys
from pathlib import Path

source = Path(__file__).resolve().parent
out = Path(sys.argv[1]).resolve()
assert out != source and (out / 'assets-export').is_dir()
assets = source / 'assets-export'
html = (source / 'index.html').read_text()
key = 'const LS = window.__SKYDEFENSE_STORE__ || window.localStorage;'
assert html.count(key) == 1
html = html.replace(key, """// The public preview shares an origin with the original game. Keep saves separate.
const LS = window.__SKYDEFENSE_STORE__ || {
  getItem(key) { return localStorage.getItem("skyline-preview:" + key); },
  setItem(key,value) { localStorage.setItem("skyline-preview:" + key,value); },
  removeItem(key) { localStorage.removeItem("skyline-preview:" + key); }
};""")

# Extract the exact original PNG. Avoid a blocking multi-megabyte script.
plate = (assets / 'skyline-plate.js').read_text().split('base64,')[1].split("'")[0]
(out / 'assets-export/skyline-plate.png').write_bytes(base64.b64decode(plate, validate=True))
def inline(match):
    name = match[1]
    code = (assets / name).read_text()
    if name == 'skyline-plate.js':
        code = """window.skylinePlate = new Image();
skylinePlate.fetchPriority='high';
skylinePlate.addEventListener('error',event=>{
  event.stopImmediatePropagation();
  skylinePlate.src='assets-export/skyline-plate.png?retry=1';
},{once:true});
skylinePlate.src='assets-export/skyline-plate.png';"""
    assert '</script' not in code.lower()
    return '<script>\n' + code + '\n</script>'
html = re.sub(r'<script src="assets-export/([\w.-]+\.js)(?:\?[^"]*)?"></script>', inline, html)
html = re.sub(r'<link rel="stylesheet" href="assets-export/skyline.css[^"]*">', lambda _: '<style>\n'+(assets/'skyline.css').read_text()+'\n</style>', html)
# Keep the hero and primary aircraft available to synchronous menu lookups.
def defer(match):
    tag = match[0]
    if any(x in tag for x in ('imgMenuHero','imgMenuMap','imgMecha_player','imgPlayer','imgBoss"')):
        return tag
    return tag.replace(' src=', ' data-queued-src=')
html = re.sub(r'<img [^>]* src="assets-export/[^"]+"[^>]*>', defer, html)
queue = """<script>
(()=>{
  const queue=[...document.querySelectorAll('img[data-queued-src]')];
  const priority=img=>/bossLand|fighter|scout|gunship|interceptor|raider/i.test(img.id)?0:1;
  queue.sort((a,b)=>priority(a)-priority(b));
  function next(){
    const img=queue.shift();
    if(!img)return;
    const src=img.dataset.queuedSrc;
    const done=()=>{
      img.removeEventListener('load',done);
      img.removeEventListener('error',done);
      if(!img.naturalWidth&&!img.dataset.retried){
        img.dataset.retried='1';
        queue.push(img);
      }
      next();
    };
    img.addEventListener('load',done);
    img.addEventListener('error',done);
    img.src=src+(img.dataset.retried?'?retry=1':'');
  }
  for(let i=0;i<6;i++)next();
})();
</script>"""
assert html.count('</body>') == 1
(out/'skyline-night.html').write_text(html.replace('</body>',queue+'\n</body>'))
