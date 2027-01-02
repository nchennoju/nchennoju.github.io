'use strict'
openComparison('review',({markup,views,rows,images})=>{
 const $=id=>document.getElementById(id)
 document.querySelector('main').innerHTML=markup
 $('return').href='./'+location.hash
 $('walkLink').href='fusion.html?walk'+location.hash
 $('orbitLink').href='fusion.html'+location.hash
 for(const v of views)$('frame').add(new Option('Pose '+v.frame+' · '+(v.frame===1118?'2:31 doorway':v.frame===1342?'Desk':'Walkthrough'),v.frame))
$('frame').value=1118
$('frame').onchange=()=>{const r=views[$('frame').selectedIndex];for(const id of ['gopro','phone','gaps'])$(id).src=images[r.frame+'-'+id+(id==='gaps'?'.png':'.jpg')]
$('stats').textContent=r.missing+' tour gaps · '+r.phone+' phone intersections · '+r.selective+' selective intersections · '+r.agree+' within tolerance from '+r.verify+' testable phone intersections'}
$('frame').onchange()
for(const r of rows)$('which').add(new Option(r.time+' s · '+r.status+' · '+r.stem))
$('which').onchange=()=>{const r=rows[$('which').selectedIndex],err=v=>v===null?'no surface':v+'%'
$('original').src=images[r.stem+'.png'];$('overlay').src=images[r.stem+'-overlay.png'];$('target').src=images[r.stem+'-model.jpg']
$('detail').textContent='Depth error before fit '+err(r.raw)+' · After fit '+err(r.fit)+' · Additional GoPro views with agreement '+r.repeat}
$('which').onchange()
})
