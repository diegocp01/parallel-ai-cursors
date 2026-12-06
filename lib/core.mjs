export const COLORS = ['#d66a47', '#618b77', '#6486af', '#a37baf', '#c59a48', '#5b9fa6'];
export const BOARD = { width: 1200, height: 800 };
export const FABLE = 'claude-fable-5-2';
export const OPUS = 'claude-opus-5-5';

export const MODELS = { builder: 'gpt-6.2-sol', planner: 'gpt-6.2-astra', tier: 'ultrafast', effort: 'low' };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: 'string' };
const num = { type: 'number' };
export const PLAN_SCHEMA = object({
  title: str, summary: str,
  tasks: { type: 'array', items: object({
    id: str, title: str, instructions: str,
    dependsOn: { type: 'array', items: str },
    region: object({ x: num, y: num, width: num, height: num }),
  }) },
});

export function validatePlan(plan) {
  if (!plan || typeof plan.title !== 'string' || typeof plan.summary !== 'string' || !Array.isArray(plan.tasks) || plan.tasks.length < 2 || plan.tasks.length > 12) throw new Error('Planner must return 2–12 tasks.');
  const ids = new Set();
  for (const t of plan.tasks) {
    if (!t || !/^[a-z][a-z0-9_-]{0,35}$/.test(t.id) || ids.has(t.id)) throw new Error('Planner returned invalid or duplicate task IDs.');
    ids.add(t.id);
    if (typeof t.title !== 'string' || !t.title.trim() || typeof t.instructions !== 'string' || !t.instructions.trim() || !Array.isArray(t.dependsOn)) throw new Error('Planner returned an incomplete task.');
    const r = t.region;
    if (!r || !['x','y','width','height'].every(k => Number.isFinite(r[k])) || r.x < 0 || r.y < 0 || r.width <= 0 || r.height <= 0 || r.x + r.width > BOARD.width || r.y + r.height > BOARD.height) throw new Error('Task region is outside the canvas.');
  }
  for (const t of plan.tasks) if (t.dependsOn.some(id => !ids.has(id) || id === t.id) || new Set(t.dependsOn).size !== t.dependsOn.length) throw new Error('Planner returned invalid dependencies.');
  const resolved = new Set();
  while (resolved.size < ids.size) {
    const ready = plan.tasks.filter(t => !resolved.has(t.id) && t.dependsOn.every(id => resolved.has(id)));
    if (!ready.length) throw new Error('Planner returned a dependency cycle.');
    ready.forEach(t => resolved.add(t.id));
  }
  return plan;
}

const numeric = (v, min, max, name) => {
  if (!Number.isFinite(v) || v < min || v > max) throw new Error(`Invalid drawing ${name}.`);
  return v;
};
const color = (v, fallback) => {
  if (v == null) return fallback;
  if (typeof v !== 'string' || !/^(#[0-9a-f]{3,8}|none)$/i.test(v)) throw new Error('Invalid drawing color.');
  return v;
};
export function validateAction(raw) {
  if (!raw || !['rect','line','circle','polyline','text'].includes(raw.type)) throw new Error('Unsupported drawing action.');
  const a = { type: raw.type, stroke: color(raw.stroke, '#414c45'), fill: color(raw.fill, 'none'), strokeWidth: numeric(raw.strokeWidth ?? 1.5, 0, 12, 'stroke width') };
  if (raw.type === 'polyline') {
    if (!Array.isArray(raw.points) || raw.points.length < 2 || raw.points.length > 150) throw new Error('Invalid polyline.');
    a.points = raw.points.map(p => {
      if (!Array.isArray(p) || p.length !== 2) throw new Error('Invalid point.');
      return [numeric(p[0], 0, 1200, 'x'), numeric(p[1], 0, 800, 'y')];
    });
  } else {
    a.x = numeric(raw.x, 0, 1200, 'x'); a.y = numeric(raw.y, 0, 800, 'y');
  }
  if (raw.type === 'rect') {
    a.width = numeric(raw.width, 1, 1200 - a.x, 'width'); a.height = numeric(raw.height, 1, 800 - a.y, 'height');
    a.radius = numeric(raw.radius ?? 0, 0, 60, 'radius');
  }
  if (raw.type === 'line') { a.x2 = numeric(raw.x2, 0, 1200, 'x2'); a.y2 = numeric(raw.y2, 0, 800, 'y2'); }
  if (raw.type === 'circle') a.radius = numeric(raw.radius, 1, Math.min(a.x, 1200-a.x, a.y, 800-a.y), 'radius');
  if (raw.type === 'text') {
    if (typeof raw.text !== 'string' || raw.text.length > 200) throw new Error('Invalid drawing text.');
    a.text = raw.text; a.size = numeric(raw.size ?? 13, 7, 50, 'font size');
    a.fill = color(raw.fill, '#414c45'); a.anchor = ['start','middle','end'].includes(raw.anchor) ? raw.anchor : 'start';
  }
  if (raw.dash === true) a.dash = true;
  return a;
}

// Each task owns a separate immutable layer. Only successful dependencies are shared.
export async function schedule(plan, { concurrency, worker, emit, signal, validate = validateAction, verifyTask = () => {} }) {
  validatePlan(plan);
  if (!Number.isInteger(concurrency) || concurrency < 2 || concurrency > 6) throw new Error('Choose 2–6 builders.');
  const states = new Map(plan.tasks.map(t => [t.id, 'waiting']));
  const output = new Map(); const active = new Map();
  const state = (t, status, extra = {}) => { states.set(t.id, status); emit({ type: 'task', id: t.id, status, ...extra }); };
  while ([...states.values()].some(s => s === 'waiting' || s === 'running')) {
    signal.throwIfAborted();
    for (const t of plan.tasks) {
      if (states.get(t.id) === 'waiting' && t.dependsOn.some(id => ['failed','blocked'].includes(states.get(id)))) state(t, 'blocked', { message: 'A dependency failed.' });
    }
    for (const t of plan.tasks) {
      if (active.size >= concurrency) break;
      if (states.get(t.id) !== 'waiting' || !t.dependsOn.every(id => states.get(id) === 'done')) continue;
      state(t, 'running');
      const promise = (async () => {
        const shapes = [];
        try {
          await worker(t, t.dependsOn.map(id => ({ id, shapes: output.get(id) })), raw => {
            signal.throwIfAborted();
            if (shapes.length >= 180) throw new Error('Task exceeded its 180-shape limit.');
            const shape = validate(raw, t); shapes.push(shape);
            emit({ type: 'draw', taskId: t.id, shape, index: shapes.length - 1 });
          }, signal);
          signal.throwIfAborted();
          if (!shapes.length) throw new Error('Builder returned no drawing actions.');
          verifyTask(shapes, t);
          output.set(t.id, shapes); state(t, 'done', { count: shapes.length });
        } catch (error) {
          if (signal.aborted) throw error;
          emit({ type: 'rollback', taskId: t.id });
          state(t, 'failed', { message: error.message });
        }
      })();
      // Wrap completion so rejection is always observed, including during cancellation.
      active.set(t.id, promise.then(() => ({ id: t.id }), error => ({ id: t.id, error })));
    }
    if (!active.size) {
      if ([...states.values()].includes('waiting')) continue;
      break;
    }
    const result = await Promise.race(active.values()); active.delete(result.id);
    if (result.error) { await Promise.all(active.values()); throw result.error; }
  }
  return { status: [...states.values()].every(s => s === 'done') ? 'complete' : 'partial', shapes: [...output.values()].flat().length };
}

export async function* readSSE(body) {
  let buffer = ''; const decoder = new TextDecoder();
  const parse = block => block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    if (buffer.length > 2_000_000) throw new Error('Stream event exceeded its size limit.');
    buffer = buffer.replace(/\r\n/g, '\n');
    let end;
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const data = parse(buffer.slice(0, end)); buffer = buffer.slice(end + 2);
      if (data && data !== '[DONE]') yield JSON.parse(data);
    }
  }
  buffer += decoder.decode();
  const tail = parse(buffer);
  if (tail && tail !== '[DONE]') yield JSON.parse(tail);
}

export class ActionParser {
  constructor(onAction) { this.buffer = ''; this.onAction = onAction; }
  push(delta) {
    this.buffer += delta;
    if (this.buffer.length > 40000) throw new Error('Builder emitted an oversized action.');
    let end;
    while ((end = this.buffer.indexOf('\n')) !== -1) { this.line(this.buffer.slice(0, end)); this.buffer = this.buffer.slice(end + 1); }
  }
  line(line) { if (line.trim()) this.onAction(JSON.parse(line)); }
  finish() { this.line(this.buffer); this.buffer = ''; }
}
