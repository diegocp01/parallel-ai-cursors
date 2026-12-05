const central = [600, 400];
const routes = [
  { id: 'coast', name: 'Coast line', color: '#377a8d', stops: [
    [112, 205, 'Harbor'], [260, 205, 'Pier'], [375, 320, 'Market'], [520, 320, 'Canal'], central,
  ] },
  { id: 'garden', name: 'Garden line', color: '#698a52', stops: [
    [1070, 165, 'Orchard'], [910, 165, 'Gardens'], [780, 295, 'Conservatory'], [705, 295, 'Park'], central,
  ] },
  { id: 'hill', name: 'Hill line', color: '#c37b4d', stops: [
    [930, 590, 'Hilltop'], [815, 590, 'Lookout'], [720, 495, 'Terrace'], [695, 495, 'Steps'], central,
  ] },
];
const board = { x: 60, y: 80, width: 1080, height: 640 };
export const canvasPlan = {
  title: 'Three lines to Central', summary: 'Build three routes in parallel, then mark the shared interchange and add a key.',
  tasks: [
    ...routes.map(r => ({ id: r.id, title: r.name, instructions: 'Lay track to Central and label local stops.', region: board, dependsOn: [] })),
    { id: 'interchange', title: 'Transfer & key', instructions: 'Mark Central and identify the finished lines.', region: board, dependsOn: routes.map(r => r.id) },
  ],
};
const label = (x, y, text, size, anchor = 'start') => ({ type: 'text', x, y, text, size, anchor, fill: '#293d31' });
const station = (x, y, radius, stroke) => ({ type: 'circle', x, y, radius, stroke, fill: '#faf8ec', strokeWidth: 3 });
export function canvasActions(id) {
  const route = routes.find(r => r.id === id);
  if (!route) return [
    station(...central, 16, '#283d34'), station(...central, 8, '#283d34'),
    label(570, 449, 'Central', 24, 'end'), label(80, 92, 'FIELD TRANSIT', 36),
    ...routes.flatMap((r, i) => {
      const x = 100 + i * 335;
      return [{ type: 'line', x, y: 704, x2: x + 46, y2: 704, stroke: r.color, strokeWidth: 7 }, label(x + 62, 711, r.name, 18)];
    }),
  ];
  const actions = [];
  route.stops.forEach(([x, y, name], index) => {
    if (index) {
      const [previousX, previousY] = route.stops[index - 1];
      actions.push({ type: 'line', x: previousX, y: previousY, x2: x, y2: y, stroke: route.color, strokeWidth: 7 });
    }
    if (name) actions.push(station(x, y, 7, route.color), label(x, y + (name === 'Steps' || name === 'Park' ? 30 : -19), name, 16, 'middle'));
  });
  return actions;
}
