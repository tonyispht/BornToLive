g.evaluate("__btl.trail={S:()=>__game.S,save(){},toast(a,b){},temp:()=>60}")
run="async n=>{for(let i=0;i<n;i++){__game.frame1(.06);await new Promise(r=>setTimeout(r,15))}}"
print(g.evaluate("JSON.stringify(__app.UI.store().map(c=>[c.n,JSON.parse(c.s).shoes]))"))
sh=g.evaluate("(()=>{const L=__game.D.META.shelters;return L?L.map(s=>s.m??s[0]).find(m=>m>30):0})()"); print('shelter',sh); print(g.evaluate("JSON.stringify(__btl.pals.on().map(c=>{const l=__btl.palSpec('pal:'+c.id).look;return [c.n,l.shoes,l.top?.kind,l.bottom?.kind]}))"))
at(sh-.004,18.7,0,.1); g.evaluate(run,8)
g.evaluate("()=>{const G=__game;G.walk(true)}")
for i in range(12):
    g.evaluate(run,10); m=g.evaluate("__game.mode()")
    if m!='hike': break
print('mode',m); g.evaluate(run,50); snap()
g.evaluate("()=>[...document.querySelectorAll('#arrive button')].find(b=>b.dataset.act==='fire')?.click()"); g.evaluate(run,45); snap()
print(g.evaluate("JSON.stringify([__game.mode(),document.querySelector('#camp').textContent.slice(0,120)])"))
g.evaluate("()=>{__game.camera; }")
