'use strict';
const fields = ['title','category','date','summary','image','alt','body'];
let current = '', file;
const draftKey = ()=>'nc-note-v1-'+current;
const statusText = text => $('status').textContent = text;
function refreshOptions() {
  $('choose').length = 1;
  for (const p of fieldPosts) $('choose').add(new Option(p.title,p.id));
}
function formPost() {
  return Object.fromEntries(fields.map(key=>[key,$(key).value.trim()]));
}
function preview() {
  const p = formPost();
  p.title ||= 'Your field note';
  $('preview').innerHTML = renderPost(p);
}
function selectPost(id) {
  current = id;
  $('choose').value = id;
  const now = new Date();
  let p = fieldPosts.find(x=>x.id===id) || {category:'Engineering',date:new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)};
  statusText('');
  try {
    const draft = localStorage.getItem(draftKey());
    if (draft) { p=JSON.parse(draft); statusText('Local draft restored.'); }
  } catch {}
  for (const key of fields) $(key).value = p[key] || '';
  preview();
}
function build() {
  const post = formPost();
  if (!post.body || !post.title || !post.summary || !post.category) throw Error('Fill in the title, topic, summary and story.');
  if (post.image && (!safe(post.image) || !post.alt)) throw Error('Check the cover path and include a description.');
  post.id = current || post.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  if (!post.id || /^(archive|p\d+|note-.*)$/.test(post.id)) post.id='entry-'+Date.now();
  if (!current && fieldPosts.some(p=>p.id===post.id)) throw Error('Title already exists. Select that post to edit it or use a different title.');
  const posts = [post,...fieldPosts.filter(p=>p.id!==current)].sort((a,b)=>b.date.localeCompare(a.date));
  return {post,posts,text:'window.fieldPosts = '+JSON.stringify(posts,null,2)+';\n'};
}
async function save(download) {
  if (!$('editor').reportValidity()) return;
  try {
    const {posts,post,text} = build();
    if (download || !window.showOpenFilePicker) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text],{type:'text/javascript'}));
      link.download = 'posts.js';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      statusText('Replace MyWebsite2/posts.js with the download, then reload this editor.');
      return;
    }
    if (!file) [file] = await showOpenFilePicker({multiple:false});
    const previous = (await (await file.getFile()).text()).trim();
    if (file.name!=='posts.js' || !previous.startsWith('window.fieldPosts = ') ||
        JSON.stringify(JSON.parse(previous.slice('window.fieldPosts = '.length).replace(/;$/,'')))!==JSON.stringify(fieldPosts)) {
      file=null;
      throw Error('Choose the matching posts.js file. If it has changed, reload before saving.');
    }
    if (JSON.stringify(formPost())!==JSON.stringify(Object.fromEntries(fields.map(key=>[key,post[key]]))) || current!==$('choose').value) {
      throw Error('Post changed while the file picker was open. Save again.');
    }
    const writer = await file.createWritable();
    await writer.write(text);
    await writer.close();
    try { localStorage.removeItem(draftKey()); } catch {}
    window.fieldPosts = posts;
    refreshOptions();
    selectPost(post.id);
    statusText('Saved locally. Refresh the blog to see the update.');
  } catch (e) {
    if (e.name!=='AbortError') statusText(e.message+' You can also use Download posts.js.');
  }
}
$('choose').onchange = e=>selectPost(e.target.value);
for (const key of fields) $(key).oninput = ()=>{
  preview();
  try { localStorage.setItem(draftKey(),JSON.stringify(formPost()));statusText('Draft saved in this browser.'); }
  catch { statusText('Browser draft storage is unavailable. Save before leaving.'); }
};
$('editor').onsubmit = e=>{e.preventDefault();save(false);};
$('download').onclick = ()=>save(true);
refreshOptions();
selectPost('');
