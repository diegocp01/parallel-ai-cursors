// Explicit offline fixture. Never used as a fallback for a failed API request.
export const demoPlan = {
  title: 'The courtyard house',
  summary: 'Two wings frame an open garden. Structure and landscape begin independently; interiors follow their walls, then annotations tie the drawing together.',
  tasks: [
    { id: 'west', title: 'Living wing', instructions: 'Draw the west structural shell.', dependsOn: [], region: { x: 140, y: 170, width: 390, height: 440 } },
    { id: 'east', title: 'Private wing', instructions: 'Draw the east structural shell.', dependsOn: [], region: { x: 670, y: 170, width: 340, height: 440 } },
    { id: 'garden', title: 'Courtyard & landscape', instructions: 'Draw the central garden.', dependsOn: [], region: { x: 540, y: 170, width: 120, height: 440 } },
    { id: 'living', title: 'Living & kitchen details', instructions: 'Furnish the west wing.', dependsOn: ['west'], region: { x: 150, y: 180, width: 370, height: 420 } },
    { id: 'bedrooms', title: 'Private room details', instructions: 'Furnish the east wing.', dependsOn: ['east'], region: { x: 680, y: 180, width: 320, height: 420 } },
    { id: 'notes', title: 'Dimensions & annotations', instructions: 'Unify the completed drawing.', dependsOn: ['living', 'bedrooms', 'garden'], region: { x: 60, y: 60, width: 1080, height: 680 } },
  ],
};
const ink = '#4b5850', soft = '#a2aaa0', green = '#8f9d80';
const rect = (x,y,width,height,fill='none',stroke=ink,strokeWidth=1.5) => ({ type:'rect',x,y,width,height,fill,stroke,strokeWidth });
const line = (x,y,x2,y2,stroke=ink,strokeWidth=1.5,dash=false) => ({ type:'line',x,y,x2,y2,stroke,strokeWidth,dash });
const text = (x,y,text,size=12,fill=ink,anchor='middle') => ({ type:'text',x,y,text,size,fill,anchor });
const circle = (x,y,radius,fill='none',stroke=ink) => ({ type:'circle',x,y,radius,fill,stroke });
function tree(x,y,r) {
  return [circle(x,y,r,'#e7ebdf',green), circle(x-5,y-4,r*.64,'none','#bac4aa'), line(x-6,y+5,x+9,y-7,green,1),line(x,y,x-10,y-9,green,1)];
}
export function demoActions(id) {
  if (id === 'west') return [
    rect(140,170,390,440,'#f5f3eb',ink,4), rect(150,180,370,420,'none',soft,.8),
    line(140,385,390,385,ink,4), line(450,385,530,385,ink,4),
    line(385,170,385,300,ink,4), line(385,350,385,385,ink,4),
    rect(192,166,140,8,'#f7f6f0',soft,1), line(192,170,332,170,ink,1),
    rect(136,220,8,105,'#f7f6f0',soft,1), line(140,220,140,325,ink,1),
    rect(190,606,240,8,'#f7f6f0',soft,1),line(190,610,430,610,ink,1),
    rect(526,437,8,115,'#f7f6f0',soft,1),line(530,437,530,552,ink,1),
    line(390,385,390,336,soft,1),line(390,336,439,385,soft,1,true),
  ];
  if (id === 'east') return [
    rect(670,170,340,440,'#f5f3eb',ink,4),rect(680,180,320,420,'none',soft,.8),
    line(670,385,815,385,ink,4),line(865,385,1010,385,ink,4),
    line(890,170,890,270,ink,4),line(890,315,890,385,ink,4),
    rect(736,166,108,8,'#f7f6f0',soft,1),line(736,170,844,170,ink,1),
    rect(1006,220,8,104,'#f7f6f0',soft,1),line(1010,220,1010,324,ink,1),
    rect(745,606,160,8,'#f7f6f0',soft,1),line(745,610,905,610,ink,1),
    rect(666,443,8,108,'#f7f6f0',soft,1),line(670,443,670,551,ink,1),
    line(815,385,815,336,soft,1),line(815,336,864,385,soft,1,true),
  ];
  if (id === 'garden') return [
    rect(542,170,116,440,'#edf0e5','none'),
    ...Array.from({length:10},(_,i)=>line(546,180+i*44,654,180+i*44,'#d9dfcd',.7)),
    ...tree(600,245,36), ...tree(595,415,32), ...tree(603,557,31),
    ...Array.from({length:5},(_,i)=>rect(579,300+i*17,39,10,'#e1dfd2','#c4c6b8',.7)),
    ...tree(94,230,24),...tree(1066,530,28),...tree(1080,209,36),
    line(88,653,1085,653,'#bac3ae',1,true),
  ];
  if (id === 'living') return [
    rect(180,205,176,40,'#e9e6da'),rect(180,205,40,145,'#e9e6da'),
    ...[0,1,2,3].map(i=>line(224+i*41,205,224+i*41,245,soft,.8)),
    rect(248,214,53,22,'none',soft,1),circle(261,225,6),circle(285,225,6),
    rect(190,270,20,45,'none',soft,1),line(200,266,200,282,soft,1),
    rect(273,290,70,50,'#ece9de',soft,1),
    ...[280,313].flatMap(x=>[rect(x,278,22,9,'none',soft,1),rect(x,343,22,9,'none',soft,1)]),
    text(459,240,'UTILITY',10),rect(407,267,90,55,'#ebe9df',soft,1),circle(433,295,18,'none',soft),circle(474,295,18,'none',soft),
    rect(185,428,165,128,'#edeadf','#c3c6b8',1),
    rect(197,437,141,40,'#d5d9c9',ink,1),rect(197,437,12,40,'#e3e6d9'),rect(326,437,12,40,'#e3e6d9'),
    line(251,438,251,476,soft,1),line(292,438,292,476,soft,1),
    rect(229,501,75,34,'#e1d4bd',soft,1),circle(250,516,7,'#f7f6f0',soft),
    rect(381,432,90,139,'#e8e5db',soft,1),
    ...[449,489,529].flatMap(y=>[rect(365,y,12,25,'none',soft,1),rect(475,y,12,25,'none',soft,1)]),
    circle(424,485,13,'#d4ddc8',green),
  ];
  if (id === 'bedrooms') return [
    rect(719,215,120,125,'#e9e6db'),rect(724,220,110,25,'#f7f6f0',soft,1),
    rect(729,222,43,19,'#f7f6f0',soft,1),rect(786,222,43,19,'#f7f6f0',soft,1),
    rect(724,257,110,78,'#dbdece',soft,1),line(724,270,834,270,soft,1),
    rect(688,216,23,27,'#e7deca',soft,1),rect(847,216,23,27,'#e7deca',soft,1),
    circle(699,228,5),circle(858,228,5),
    rect(917,193,66,90,'#e4e8df',soft,1),rect(924,201,52,74,'none',soft,1),
    circle(948,337,16,'#f7f6f0',soft),rect(917,352,65,15,'#e8e3d7',soft,1),
    rect(708,422,108,24,'#e4d7c0',soft,1),rect(741,449,35,28,'#d7ddcd',soft,1),
    rect(853,437,117,125,'#ece9df'),rect(859,443,105,26,'#f7f6f0',soft,1),
    rect(865,447,41,18,'#f7f6f0',soft,1),rect(918,447,41,18,'#f7f6f0',soft,1),
    rect(859,484,105,72,'#d9dfd0',soft,1),line(859,494,964,494,soft,1),
    rect(707,538,90,43,'#e5dcc8',soft,1),line(737,538,737,581,soft,1),line(767,538,767,581,soft,1),
  ];
  return [
    text(140,104,'COURTYARD RESIDENCE',20,ink,'start'),text(140,125,'Single-level retreat  /  Concept 01',11,'#879080','start'),
    text(285,369,'KITCHEN',11),text(325,589,'LIVING & DINING',11),text(779,367,'PRIMARY SUITE',11),text(946,367,'BATH',9),text(839,589,'GUEST & STUDY',11),
    text(601,380,'OPEN',9,green),text(601,393,'COURT',9,green),
    line(140,143,1010,143,soft,.7),line(140,135,140,151,soft,.7),line(530,135,530,151,soft,.7),line(670,135,670,151,soft,.7),line(1010,135,1010,151,soft,.7),
    text(335,137,'7.8 m',10,soft),text(600,137,'2.8 m',10,soft),text(840,137,'6.8 m',10,soft),
    line(1042,170,1042,610,soft,.7),line(1034,170,1050,170,soft,.7),line(1034,610,1050,610,soft,.7),text(1063,395,'8.8 m',10,soft),
    line(1080,115,1080,75,ink,1.5),line(1080,75,1073,88,ink,1.5),line(1080,75,1087,88,ink,1.5),text(1080,64,'N',11),
    line(140,690,290,690,ink,2),...[140,190,240,290].map(x=>line(x,686,x,694,ink,1)),
    text(140,711,'0',9,soft),text(190,711,'1',9,soft),text(240,711,'2',9,soft),text(290,711,'3 m',9,soft),
    text(1010,690,'GROUND FLOOR  /  01',12,ink,'end'),text(1010,711,'Conceptual study · Not for construction',9,soft,'end'),
  ];
}
