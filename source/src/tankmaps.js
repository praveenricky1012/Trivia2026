// Tank Fire arenas. Each arena is drawn as its top-left quarter (20 × 12 tiles) and mirrored into a 40 × 24 map,
// so every team starts from an identical corner: A top-left, C top-right, D bottom-left, B bottom-right.
// Legend:  #  wall (stops shells)        S  steel (shells ricochet off it)   c  crate (3 hits breaks it)
//          b  explosive barrel           m  mud (half speed)                 ~  water (tanks can't cross; shells fly over)
//          r  repair pad (heals)         p  power-up spawn                   A  team spawn (mirrored to B, C, D)   .  floor
export const TCOLS = 40, TROWS = 24, TILE = 24;
const Q = {
  outpost: [
    '####################',
    '#A.......c..........',
    '#A.......c.....p....',
    '#...###.............',
    '#...#......cc.......',
    '#........b....##....',
    '#..cc..........#....',
    '#..........r...#....',
    '#.c....S............',
    '#.c....S.....cc.....',
    '#...........b.....m.',
    '#.......m.........m.',
  ],
  factory: [
    '####################',
    '#A.....S.......S....',
    '#A.....S...p...S....',
    '#......S.......S....',
    '#..SSSSS...SS.......',
    '#..........SS....r..',
    '#....b..............',
    '#SSS......SSSS......',
    '#.........S.........',
    '#....S....S....SS...',
    '#....S.........SS...',
    '#....S..............',
  ],
  swamp: [
    '####################',
    '#A....mmm...........',
    '#A...mmmmm....p.....',
    '#.....mmm.....~~~...',
    '#.............~~~...',
    '#..~~~...#.....m....',
    '#..~~~...#....mmm...',
    '#........#.....m....',
    '#...mm.......r......',
    '#..mmmm...cc.....~~.',
    '#...mm...........~~.',
    '#.........mmm.......',
  ],
  crateyard: [
    '####################',
    '#A..c.c.c....c......',
    '#A..c...c....c..p...',
    '#...ccccc...........',
    '#..........cccc.....',
    '#.cc...........c....',
    '#.cc...b...c...c....',
    '#......r...c........',
    '#...cccc........cc..',
    '#..........b....cc..',
    '#..c...c............',
    '#..c...c.....cc.....',
  ],
  depot: [
    '####################',
    '#A.....b.b..........',
    '#A..........p.......',
    '#...##...bb.........',
    '#...##...bb....##...',
    '#.b.......c....##...',
    '#.b....r......b.....',
    '#.........###.......',
    '#..bb.......#....b..',
    '#..bb.......#....b..',
    '#.......c...........',
    '#....b...........bb.',
  ],
  fortress: [
    '####################',
    '#A....#.............',
    '#A..r.#......p......',
    '#.....#.............',
    '#.....S....c........',
    '###.SSS....c...##...',
    '#..............#....',
    '#........SS....#....',
    '#...c....SS.........',
    '#...c.........m.....',
    '#.......b.....m.....',
    '#...........###.....',
  ],
  island: [
    '####################',
    '#A..........~~~.....',
    '#A..........~~~..p..',
    '#..~~~..............',
    '#..~~~...c..........',
    '#.........c...r.....',
    '#.....S.............',
    '#.....S....~~.....b.',
    '#..b.......~~.......',
    '#....c..............',
    '#~~..c......S.......',
    '#~~.........S.......',
  ],
  maze: [
    '####################',
    '#A...#.....#........',
    '#A...#..p..#..S.....',
    '#....#.....#..S.....',
    '#..###..####..S..###',
    '#...................',
    '#####..S....S...r...',
    '#......S....S.......',
    '#..c...SSSS.....###.',
    '#..c................',
    '#.....###..b..#.....',
    '#.......#.....#.....',
  ],
};
export const ARENAS = [
  { id: 0, key: 'outpost', name: 'Desert Outpost', icon: '🏜️', blurb: 'Open sand, a few crates and barrels. A fair first fight.', pal: { floor: '#d8b878', floor2: '#cfae6c', wall: '#8a6a3a', edge: '#b8935a', mud: '#8a6436', accent: '#ffb020' } },
  { id: 1, key: 'factory', name: 'Steel Factory', icon: '🏭', blurb: 'Steel walls everywhere: bank your shots off them.', pal: { floor: '#59606e', floor2: '#525967', wall: '#2c313b', edge: '#454c59', mud: '#3c3a30', accent: '#3ad1ff' } },
  { id: 2, key: 'swamp', name: 'Mud Swamp', icon: '🐸', blurb: 'Sticky mud slows you down, ponds block the way.', pal: { floor: '#6f8f4e', floor2: '#688748', wall: '#3e5228', edge: '#56703a', mud: '#5b4426', accent: '#8ee05a' } },
  { id: 3, key: 'crateyard', name: 'Crate Yard', icon: '📦', blurb: 'Blast through crates to open new lanes.', pal: { floor: '#b08a62', floor2: '#a6815a', wall: '#5d4128', edge: '#7a5636', mud: '#6b4b2a', accent: '#ffd766' } },
  { id: 4, key: 'depot', name: 'Barrel Depot', icon: '🛢️', blurb: 'Explosive barrels in every corner. Chain them!', pal: { floor: '#7a7468', floor2: '#716b60', wall: '#3d3830', edge: '#57513f', mud: '#4e4530', accent: '#ff6b3d' } },
  { id: 5, key: 'fortress', name: 'Fortress', icon: '🏰', blurb: 'Walled bases with repair pads. Hold the gates.', pal: { floor: '#8b8f9e', floor2: '#838797', wall: '#4b4f5e', edge: '#666b7d', mud: '#57503f', accent: '#b69cff' } },
  { id: 6, key: 'island', name: 'Storm Island', icon: '🌀', blurb: 'Islands and lagoons. Stay ahead of the storm.', pal: { floor: '#e6d29a', floor2: '#dccb92', wall: '#7c6a3c', edge: '#a38c52', mud: '#8a7546', accent: '#3ad1ff' } },
  { id: 7, key: 'maze', name: 'Neon Maze', icon: '🌃', blurb: 'Tight corridors and steel corners at night.', pal: { floor: '#1d2140', floor2: '#1a1e3a', wall: '#0b0d1f', edge: '#ff6fa8', mud: '#2b2244', accent: '#ff6fa8' } },
];
// mirror a quarter into the full map; spawns become A (top-left), C (top-right), D (bottom-left), B (bottom-right)
export function buildArena(id) {
  const a = ARENAS[id] || ARENAS[0], q = Q[a.key];
  const top = q.map((row) => row + row.split('').reverse().join('').replace(/A/g, 'C'));
  const bottom = top.slice().reverse().map((row) => row.replace(/A/g, 'D').replace(/C/g, 'B'));
  const grid = [...top, ...bottom].map((r) => r.split(''));
  const spawns = { A: [], B: [], C: [], D: [] }, pads = [], picks = [], crates = [], barrels = [];
  grid.forEach((row, y) => row.forEach((ch, x) => {
    if (spawns[ch]) { spawns[ch].push({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 }); row[x] = '.'; }
    else if (ch === 'r') pads.push({ x, y });
    else if (ch === 'p') { picks.push({ k: picks.length, x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 }); row[x] = '.'; }
    else if (ch === 'c') crates.push(y * TCOLS + x);
    else if (ch === 'b') barrels.push(y * TCOLS + x);
  }));
  return { ...a, grid, spawns, pads, picks, crates, barrels, w: TCOLS * TILE, h: TROWS * TILE };
}
