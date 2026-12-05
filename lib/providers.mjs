import { MODELS, PLAN_SCHEMA, validatePlan, readSSE, ActionParser } from './core.mjs';

export const plannerSystem = `You are the lead visual planner for a shared 1200×800 vector canvas. Plan a beautiful, cohesive architectural drawing, map, or system diagram matching the user's request. You do NOT draw. Decompose the work into 4–8 bounded tasks with explicit dependencies. At least two tasks should be independent and able to begin together. Use lowercase slug IDs. All regions must fit the canvas. Reserve whitespace and a clear visual hierarchy. Each task owns an append-only layer; do not duplicate geometry across tasks. Earlier tasks are lower layers. Specify exact coordinates, typography sizes, a shared restrained palette, dimensions and connection anchors in instructions. Independent builders cannot see each other's output; give them sufficient shared geometry and alignment contracts upfront. Dependent tasks receive their predecessors' actual geometry. Use dependency edges only when actual output is required. Assign final annotations/connectors to a dependent task. Avoid overlapping labels. Keep each task under 80 drawing primitives. Available primitives: rect, line, circle, polyline, text. No images, code, SVG markup or arbitrary paths. This is a conceptual drawing, not construction documentation.`;

export const builderSystem = `You are a precise vector artist working alongside other artists on a 1200×800 shared canvas. Draw only your assigned task, respecting the planner's exact geometry and style contracts. Output ONLY newline-delimited JSON: one complete drawing action per line, no markdown, commentary, arrays, or code fences. Draw progressively in a useful sequence, structural shapes before details and labels. Use 15–65 actions where appropriate, maximum 180. Keep labels readable and separated. Each action has type and optional stroke (hex or none), fill (hex or none), strokeWidth (0–12), dash (boolean). Allowed forms:
{"type":"rect","x":100,"y":100,"width":200,"height":120,"radius":0,"stroke":"#414c45","fill":"none","strokeWidth":2}
{"type":"line","x":100,"y":100,"x2":200,"y2":200}
{"type":"circle","x":200,"y":200,"radius":30}
{"type":"polyline","points":[[100,100],[150,100],[150,200]]}
{"type":"text","x":150,"y":130,"text":"Living room","size":14,"fill":"#414c45","anchor":"middle"}
All geometry must fit the canvas (x 0–1200, y 0–800); circles must fully fit. Text size 7–50. Polygon-like shapes use polyline with repeated first point. Do not redraw dependency shapes. Do not add task-name headings unless requested. Nothing executes: these objects only describe vector shapes.`;

async function request(key, body, { signal, fetchImpl = fetch }) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
  const response = await fetchImpl('https://api.openai.com/v1/responses', { method: 'POST', headers, body: JSON.stringify(body), signal });
  if (!response.ok) {
    // Never forward provider bodies: they may echo sensitive request details.
    const tips = { 400: 'The provider rejected the model or request settings.', 401: 'Check the API key.', 403: 'Check model access and key permissions.', 404: 'The requested model is unavailable.', 429: 'Check account credits or rate limits.' };
    throw new Error(`OpenAI HTTP ${response.status}. ${tips[response.status] || 'Provider request failed.'}`);
  }
  return response;
}

export async function planLive(prompt, concurrency, { key, signal, emit, fetchImpl, system = plannerSystem, schema = PLAN_SCHEMA, validate = validatePlan }) {
  const response = await request(key, {
    model: MODELS.planner,
    reasoning: { effort: MODELS.effort },
    instructions: system,
    input: `Available concurrent builders: ${concurrency}. Brief: ${prompt}`,
    text: { format: { type: 'json_schema', name: 'work_plan', strict: true, schema } },
    stream: true, store: false, max_output_tokens: 6500,
  }, { signal, fetchImpl });
  let text = '';
  let completed = false;
  for await (const event of readSSE(response.body)) {
    if (event.type === 'response.output_text.delta') text += event.delta;
    if (event.type === 'response.refusal.done') throw new Error('The planner declined this brief.');
    if (['response.failed', 'response.incomplete', 'error'].includes(event.type)) {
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
