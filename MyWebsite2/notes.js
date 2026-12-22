'use strict';
const $ = id => document.getElementById(id);
function theme(value) {
  document.documentElement.dataset.theme = value;
}
let initial = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
try { initial = localStorage.getItem('nc-theme') || initial; } catch {}
theme(initial);
matchMedia('(prefers-color-scheme: light)').addEventListener('change', event => {
  try { if (!localStorage.getItem('nc-theme')) theme(event.matches?'light':'dark'); } catch {}
});
document.addEventListener('DOMContentLoaded', () => {
  $('theme').onclick = () => {
    const value = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    theme(value);
    try { localStorage.setItem('nc-theme',value); } catch {}
  };
});
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function safe(url) {
  return /^(?:https:\/\/|(?:\.\.?\/)*[\w-])/i.test(url) && !/[\s\\]/.test(url)
    && !/^[^/]*:/.test(url.replace(/^https:\/\//i,'')) ? esc(url) : '';
}
function inline(s) {
  return s.split(/(\*\*[^*\n]+\*\*|!?\[[^\]\n]*\]\([^\s)]+\))/g).map(token => {
    if (token.startsWith('**') && token.endsWith('**')) return '<strong>'+esc(token.slice(2,-2))+'</strong>';
    const m = token.match(/^(!?)\[([^\]]*)\]\(([^)]+)\)$/);
    if (!m || !safe(m[3])) return esc(token);
    return m[1] ? '<img loading="lazy" src="'+safe(m[3])+'" alt="'+esc(m[2])+'">'
      : '<a href="'+safe(m[3])+'">'+esc(m[2])+'</a>';
  }).join('');
}
function markdown(text) {
  return text.trim().split(/\n\s*\n/).map(block => {
    if (block.startsWith('## ')) return '<h2>'+inline(block.slice(3))+'</h2>';
    if (block.startsWith('- ')) return '<ul>'+block.split(/\n/).map(line =>
      '<li>'+inline(line.replace(/^- /,''))+'</li>').join('')+'</ul>';
    return '<p>'+inline(block).replaceAll('\n','<br>')+'</p>';
  }).join('');
}
function dateLabel(post) {
  return /^\d{4}-\d\d-\d\d$/.test(post.date) ?
    new Date(post.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}) : post.date;
}
function readTime(p) {
  const words = (p.body || p.html || '').replace(/<[^>]*>/g,' ').trim().split(/\s+/).length;
  return Math.max(1,Math.ceil(words/210))+' min read';
}
function cover(p) {
  return p.image && safe(p.image) ? '<img class="cover" src="'+safe(p.image)+'" alt="'+esc(p.alt || p.title)+'">' : '';
}
function renderPost(p) {
  return '<div class="tag">'+esc(p.category)+' &nbsp; / &nbsp; '+readTime(p)+'</div><h1>'+esc(p.title)+
    '</h1><div class="byline">Nitish Chennoju &nbsp; · &nbsp; '+esc(dateLabel(p))+'</div>'+
    (p.summary ? '<p class="lead">'+esc(p.summary)+'</p>' : '')+cover(p)+
    '<div class="prose">'+(p.html || markdown(p.body))+'</div>';
}
