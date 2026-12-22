'use strict';
if (location.protocol==='file:') {
  const write = document.createElement('a');
  write.href = 'write.html';
  write.textContent = 'Write a post';
  document.querySelector('footer').prepend(write);
}
const entries = [...fieldPosts,...fieldArchive];
const latest = entries[0];
const items = entries.slice(1);
const url = p => '#'+encodeURIComponent(p.id);
const year = p => p.date.match(/\d{4}/)?.[0] || 'Field note';
for (const y of [...new Set(items.map(year))].filter(y=>y!=='Field note').sort().reverse()) {
  $('group').add(new Option(y,y));
}
$('feature').innerHTML = '<a class="feature" href="'+url(latest)+'">'+
  '<div><div class="tag">Latest &nbsp; / &nbsp; '+esc(latest.category)+'</div><h2>'+esc(latest.title)+'</h2>'+
  '<p>'+esc(latest.summary)+'</p><div class="meta">'+esc(dateLabel(latest))+' &nbsp; · &nbsp; '+readTime(latest)+'</div>'+
  '<strong>Read the story &nbsp; ↗</strong></div>'+cover(latest)+'</a>';
function filter() {
  const q = $('query').value.trim().toLowerCase();
  const list = (q || $('group').value ? entries : items).filter(p =>
    (!$('group').value || year(p)===$('group').value) &&
    [p.title,p.category,p.date,p.summary,p.body,(p.html||'').replace(/<[^>]*>/g,' ')].join(' ').toLowerCase().includes(q));
  $('count').textContent = list.length ? list.length+' '+(list.length===1?'entry':'entries') :
    'No matching notes. Try another keyword or clear the filter.';
  $('results').innerHTML = list.map(p=>'<a class="row" href="'+url(p)+'"><span class="meta">'+
    esc(year(p)==='Field note'?p.category:dateLabel(p).split(/, (?=[A-Za-z]+ \d+, )/).pop())+'</span><b>'+
    esc(p.title)+'</b><span class="meta">'+readTime(p)+'</span><span>↗</span></a>').join('');
}
$('query').oninput = $('group').onchange = filter;
filter();
function route() {
  const p = entries.find(item=>url(item)===location.hash);
  $('directory').hidden = !!p;
  $('reader').hidden = !p;
  document.title = (p?p.title+' — ':'')+'Field notes — Nitish Chennoju';
  if (!p) {
    $('reader').replaceChildren();
    if (location.hash==='#archive') $('archive').scrollIntoView();
    return;
  }
  const next = entries[entries.indexOf(p)+1];
  $('reader').innerHTML = '<a class="back" href="#archive">← All field notes</a>'+renderPost(p)+
    (next?'<a class="next" href="'+url(next)+'">Read next &nbsp; / &nbsp; '+esc(next.title)+' →</a>':'');
  scrollTo({top:0,behavior:'instant'});
  $('reader').querySelector('h1').tabIndex=-1;
  $('reader').querySelector('h1').focus({preventScroll:true});
}
window.addEventListener('hashchange',route);
route();
