import { FABLE, OPUS, MODELS, PLAN_SCHEMA, validatePlan, readSSE, ActionParser } from './core.mjs';

export const PLANNER_EFFORT = 'medium';
const PLAN_LIMIT = 48000;
const compactPlan = ' Choose one workable layout. Keep the summary to two sentences and each task under 160 words. Specify shared anchors and repeat spacing once. Leave individual drawing actions to the builders.';

export const plannerSystem = `You are the lead visual planner for a shared 1200×800 vector canvas. Plan a beautiful, cohesive architectural drawing, map, or system diagram matching the user's request. You do NOT draw. Decompose the work into 4–8 bounded tasks with explicit dependencies. At least two tasks should be independent and able to begin together. Use lowercase slug IDs. All regions must fit the canvas. Reserve whitespace and a clear visual hierarchy. Each task owns an append-only layer; do not duplicate geometry across tasks. Earlier tasks are lower layers. Specify exact coordinates, typography sizes, a shared restrained palette, dimensions and connection anchors in instructions. Independent builders cannot see each other's output; give them sufficient shared geometry and alignment contracts upfront. Dependent tasks receive their predecessors' actual geometry. Use dependency edges only when actual output is required. Assign final annotations/connectors to a dependent task. Avoid overlapping labels. Keep each task under 80 drawing primitives. Available primitives: rect, line, circle, polyline, text. No images, code, SVG markup or arbitrary paths. This is a conceptual drawing, not construction documentation.`;

export const builderSystem = `You are a precise vector artist working alongside other artists on a 1200×800 shared canvas. Draw only your assigned task, respecting the planner's exact geometry and style contracts. Output ONLY newline-delimited JSON: one complete drawing action per line, no markdown, commentary, arrays, or code fences. Draw progressively in a useful sequence, structural shapes before details and labels. Use 15–65 actions where appropriate, maximum 180. Keep labels readable and separated. Each action has type and optional stroke (hex or none), fill (hex or none), strokeWidth (0–12), dash (boolean). Allowed forms:
{"type":"rect","x":100,"y":100,"width":200,"height":120,"radius":0,"stroke":"#414c45","fill":"none","strokeWidth":2}
{"type":"line","x":100,"y":100,"x2":200,"y2":200}
{"type":"circle","x":200,"y":200,"radius":30}
{"type":"polyline","points":[[100,100],[150,100],[150,200]]}
{"type":"text","x":150,"y":130,"text":"Living room","size":14,"fill":"#414c45","anchor":"middle"}
All geometry must fit the canvas (x 0–1200, y 0–800); circles must fully fit. Text size 7–50. Polygon-like shapes use polyline with repeated first point. Do not redraw dependency shapes. Do not add task-name headings unless requested. Nothing executes: these objects only describe vector shapes.`;

async function request(key, body, { signal, fetchImpl = fetch, anthropic = false }) {
  const endpoint = anthropic ? 'https://api.anthropic.com/v1/messages' : 'https://api.openai.com/v1/responses';
  const auth = anthropic ? { 'x-api-key': key, 'anthropic-version': '2023-06-01' } : { Authorization: `Bearer ${key}` };
  const response = await fetchImpl(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...auth },
    body: JSON.stringify(body), signal,
  });
  if (!response.ok) {
    // Never forward provider bodies: they may echo sensitive request details.
    const tips = { 400: 'The provider rejected the model or request settings.', 401: 'Check the API key.', 403: 'Check model access and key permissions.', 404: 'The requested model is unavailable.', 429: 'Check account credits or rate limits.' };
    throw new Error(`${anthropic ? 'Anthropic' : 'OpenAI'} HTTP ${response.status}. ${tips[response.status] || 'Provider request failed.'}`);
  }
  return response;
}

export async function planLive(prompt, concurrency, { key, signal, emit, fetchImpl, system = plannerSystem, schema = PLAN_SCHEMA, validate = validatePlan, effort }) {
  const comparison = effort !== undefined;
  const response = await request(key, {
    model: MODELS.planner,
    reasoning: { effort: effort ?? MODELS.effort },
    instructions: comparison ? system + compactPlan : system,
    input: `Available concurrent builders: ${concurrency}. Brief: ${prompt}`,
    text: { format: { type: 'json_schema', name: 'work_plan', strict: true, schema } },
    stream: true, store: false, max_output_tokens: comparison ? PLAN_LIMIT : 6500,
  }, { signal, fetchImpl });
  let text = '';
  let completed = false;
  for await (const event of readSSE(response.body)) {
    if (event.type === 'response.output_text.delta') text += event.delta;
    if (event.type === 'response.refusal.done') throw new Error('The planner declined this brief.');
    if (['response.failed', 'response.incomplete', 'error'].includes(event.type)) {
      if (event.response?.usage) emit({type:'usage', provider:'openai', ...event.response.usage});
      if (event.response?.incomplete_details?.reason === 'max_output_tokens') {
        throw new Error('Astra reached its output limit (max_output_tokens). Try fewer details.');
      }
      throw new Error('Planner response failed or was truncated.');
    }
    if (event.type === 'response.completed') {
      completed = event.response?.status === 'completed';
      if (event.response?.usage) emit({ type: 'usage', provider: 'openai', ...event.response.usage });
    }
  }
  if (!completed) throw new Error('Planner response was interrupted or truncated.');
  return validate(JSON.parse(text));
}

export async function planFable(prompt, concurrency, { key, signal, emit, fetchImpl, system = plannerSystem, effort = PLANNER_EFFORT }) {
  const response = await request(key, {
    model: FABLE,
    system: system + compactPlan,
    messages: [{ role: 'user', content: `Available concurrent builders: ${concurrency}. Brief: ${prompt}` }],
    output_config: { effort, format: { type: 'json_schema', schema: PLAN_SCHEMA } },
    stream: true, max_tokens: PLAN_LIMIT,
  }, { signal, fetchImpl, anthropic: true });
  let text = '';
  await consumeClaude(response, delta => { text += delta; }, emit);
  let plan;
  try { plan = JSON.parse(text); }
  catch { throw new Error('Fable returned an empty or malformed plan.'); }
  return validatePlan(plan);
}

export async function drawLive(task, dependencies, draw, { key, signal, emit, plan, prompt, fetchImpl, system = builderSystem }) {
  const response = await request(key, {
    model: MODELS.builder, service_tier: MODELS.tier, reasoning: { effort: MODELS.effort },
    stream: true, store: false, max_output_tokens: 10000,
    instructions: system,
    input: JSON.stringify({ brief: prompt, plan, assignedTask: task, completedDependencies: dependencies }),
  }, { signal, fetchImpl });
  const parser = new ActionParser(draw); let completed = false;
  for await (const event of readSSE(response.body)) {
    if (event.type === 'response.output_text.delta') parser.push(event.delta);
    if (event.type === 'response.completed') {
      if (event.response?.status && event.response.status !== 'completed') throw new Error('Builder did not complete.');
      completed = true;
      emit({ type: 'usage', taskId: task.id, provider: 'openai', serviceTier: event.response?.service_tier, ...event.response?.usage });
    }
    if (['response.failed','response.incomplete','error'].includes(event.type)) throw new Error('Builder response failed or exceeded its output limit.');
  }
  if (!completed) throw new Error('Builder stream disconnected before completion.');
  parser.finish();
}

export async function drawOpus(task, dependencies, draw, { key, signal, emit, plan, prompt, fetchImpl, system = builderSystem }) {
  const response = await request(key, {
    model: OPUS, speed: 'fast', output_config: { effort: MODELS.effort },
    stream: true, max_tokens: 10000, system,
    messages: [{ role: 'user', content: JSON.stringify({ brief: prompt, plan, assignedTask: task, completedDependencies: dependencies }) }],
  }, { signal, fetchImpl, anthropic: true });
  const parser = new ActionParser(draw);
  await consumeClaude(response, delta => parser.push(delta), emit, task.id);
  parser.finish();
}

async function consumeClaude(response, onText, emit, taskId) {
  const role = taskId ? 'Opus' : 'Fable';
  const usage = {};
  let stopReason, completed = false;
  for await (const event of readSSE(response.body)) {
    if (event.type === 'message_start') Object.assign(usage, event.message?.usage);
    if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') onText(event.delta.text);
    if (event.type === 'message_delta') {
      stopReason = event.delta?.stop_reason ?? stopReason;
      Object.assign(usage, event.usage);
    }
    if (event.type === 'message_stop') completed = true;
    if (event.type === 'error') throw new Error(role + ' reported a streaming error.');
  }
  emit({ type: 'usage', provider: 'anthropic', taskId, serviceTier: taskId ? usage.speed : undefined,
    input_tokens: (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0),
    output_tokens: usage.output_tokens });
  if (!completed || !stopReason) throw new Error(role + ' did not complete the response. The stream ended early.');
  if (stopReason === 'end_turn') return;
  // Only expose known stop codes, never raw provider text or thinking blocks.
  if (stopReason === 'max_tokens') {
    const limit = (taskId ? 10000 : PLAN_LIMIT).toLocaleString('en-US');
    throw new Error(`${role} reached the ${limit}-token output limit (max_tokens). Try fewer details.`);
  }
  if (stopReason === 'refusal') throw new Error(role + ' declined the request (refusal).');
  if (stopReason === 'model_context_window_exceeded') throw new Error(role + ' ran out of context. Try a shorter brief.');
  if (['pause_turn', 'stop_sequence', 'tool_use'].includes(stopReason)) throw new Error(`${role} stopped early (${stopReason}).`);
  throw new Error(role + ' returned an unrecognized stop reason.');
}
