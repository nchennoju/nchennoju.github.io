(() => {
  const post = window.fieldPosts?.[0];
  const slot = document.getElementById('latest-note');
  if (!post || !slot) return;
  const entry = document.createElement('details');
  entry.id = 'note-' + post.id;
  entry.innerHTML = '<summary><span></span></summary><article><p></p><a>Read the full story ↗</a></article>';
  entry.querySelector('span').textContent = post.category;
  entry.querySelector('summary').append(post.title);
  entry.querySelector('p').textContent = post.summary;
  entry.querySelector('a').href = 'MyWebsite2/blog.html#' + encodeURIComponent(post.id);
  slot.replaceWith(entry);
})();
