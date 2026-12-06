// Each task has its own animation queue. The artwork stays in its exportable layer.
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const svgNS = 'http://www.w3.org/2000/svg';

export class DrawingCursor {
  constructor(pointer, trails, color) {
    this.pointer = pointer;
    this.trails = trails;
    this.color = color;
    this.queue = [];
    this.frame = 0;
    this.active = null;
    this.done = false;
  }

  position(x, y) {
    const scale = Math.min(2.6, Math.max(1, .88 / (this.pointer.ownerSVGElement?.getScreenCTM()?.a || 1)));
    this.pointer.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
    const label = this.pointer.lastElementChild;
    const width = Number(label.firstElementChild.getAttribute('width'));
    label.setAttribute('transform', `translate(${x + (width + 18)*scale > 1200 ? -width - 30 : 0} ${y > 800 - 50*scale ? -52 : 0})`);
  }

  draw(mark) {
    if (reducedMotion() || document.hidden) {
      this.finish();
      this.done = false;
      this.pointer.classList.remove('idle');
      const end = mark.getPointAtLength?.(mark.getTotalLength());
      this.position(end?.x ?? Number(mark.getAttribute('x')), end?.y ?? Number(mark.getAttribute('y')));
      return;
    }
    mark.classList.add('pending-ink');
    this.queue.push(mark);
    if (!this.active) this.next();
  }

  next() {
    const mark = this.queue.shift();
    if (!mark) {
      if (this.done) this.pointer.classList.add('idle');
      return;
    }
    let path;
    if (mark.localName === 'text') {
      const {x, y, width, height} = mark.getBBox();
      path = document.createElementNS(svgNS, 'line');
      for (const [key, value] of Object.entries({x1:x, x2:x+width, y1:y+height, y2:y+height})) path.setAttribute(key, value);
    } else {
      path = mark.cloneNode(false);
    }
    path.removeAttribute('class');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', this.color);
    path.setAttribute('stroke-width', Math.max(3, Number(mark.getAttribute('stroke-width')) || 0));
    path.setAttribute('stroke-linecap', 'round');
    this.trails.append(path);
    const length = path.getTotalLength();
    path.setAttribute('stroke-dasharray', `${length} ${length + 1}`);
    this.active = {mark, path};
    const start = performance.now();
    const tick = now => {
      // Speed up buffered actions when a provider delivers many in one chunk.
      const duration = Math.max(32, Math.min(360, 100 + length * .4) / (1 + this.queue.length / 3));
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      const tip = path.getPointAtLength(length * progress);
      this.position(tip.x, tip.y);
      path.setAttribute('stroke-dashoffset', length * (1 - progress));
      if (progress < 1) {
        this.frame = requestAnimationFrame(tick);
        return;
      }
      mark.classList.remove('pending-ink');
      const fade = path.animate([{opacity:.9}, {opacity:0}], {duration:500, fill:'forwards'});
      fade.onfinish = () => path.remove();
      this.active = null;
      this.next();
    };
    tick(start);
  }

  complete() {
    this.done = true;
    if (!this.active) this.pointer.classList.add('idle');
  }

  finish() {
    cancelAnimationFrame(this.frame);
    this.active?.mark.classList.remove('pending-ink');
    this.queue.forEach(mark => mark.classList.remove('pending-ink'));
    this.queue.length = 0;
    this.active = null;
    this.trails.replaceChildren();
    this.pointer.classList.add('idle');
  }
}

export function moveHtmlCursor(cursor, left, top) {
  const x = cursor.offsetLeft, y = cursor.offsetTop;
  cursor.style.left = left + 'px';
  cursor.style.top = top + 'px';
  if (reducedMotion() || document.hidden) return;
  const distance = Math.hypot(left - x, top - y);
  if (distance < 2) return;
  const trail = document.createElement('i');
  trail.className = 'html-cursor-trail';
  Object.assign(trail.style, {
    left:x+'px', top:y+'px', width:distance+'px',
    background:cursor.style.getPropertyValue('--cursor-color'),
    transform:`rotate(${Math.atan2(top-y,left-x)}rad)`
  });
  cursor.before(trail);
  const animation = trail.animate([
    {clipPath:'inset(0 100% 0 0)', opacity:.95},
    {clipPath:'inset(0)', opacity:.95, offset:.32},
    {clipPath:'inset(0)', opacity:0}
  ], {duration:560,fill:'forwards'});
  animation.onfinish = () => trail.remove();
}
