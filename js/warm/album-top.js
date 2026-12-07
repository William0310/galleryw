// Draft: the home page's top bar on album pages (same wordmark, links and type),
// in place of the dark site's header. The original album.html is untouched.
import { albums } from '../data/albums.js';

const slug = new URLSearchParams(location.search).get('a');
const a = albums.find((x) => x.slug === slug) || albums[0];
const i = albums.indexOf(a);
const top = document.createElement('header');
top.className = 'top top--album';
top.innerHTML = `
  <a class="top__mark" href="warm.html">Wphotographs</a>
  <p class="top__crumb"><span>${String(i + 1).padStart(2, '0')}</span>${a.name}<i>${a.zh}</i></p>
  <nav class="top__nav" aria-label="Pages">
    <a href="warm.html#ch-qinghai">Places</a>
    <a href="warm.html#margins">Margins</a>
    <a href="about.html">About</a>
    <a href="news.html">Newsroom</a>
  </nav>`;
document.body.prepend(top);
const onScroll = () => top.classList.toggle('is-scrolled', scrollY > 20);
addEventListener('scroll', onScroll, { passive: true });
onScroll();
