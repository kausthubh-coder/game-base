// Each lesson supplies starting materials and a suggested first edit. Production never reads these hints.
export const LESSONS = {
  terrace: {
    name: 'Irrigated terrace',
    tool: 'dig',
    x: 2,
    z: 2,
    item: 'wheat',
    instruction: 'Join the two channels. Water will lift the ripe wheat and carry it to the chest.',
  },
  bait: {
    name: 'Burrower bait field',
    tool: 'carrot',
    x: 4,
    z: 2,
    item: 'copper',
    instruction: 'Plant a carrot in the dark soil. Watch where the Burrower surfaces.',
  },
  thistle: {
    name: 'Thistlehog run',
    tool: 'post',
    x: 4,
    z: 2,
    item: 'quill',
    instruction: 'Place a scratching post beside the path between the purple thistles.',
  },
  pit: {
    name: 'Gearling pit',
    tool: 'wheel',
    x: 1,
    z: 3,
    item: 'gear_spring',
    instruction: 'Set a wheel in the running ditch. Follow the Gearling past the sunken rock.',
  },
  hedge: {
    name: 'Fox hedge',
    tool: 'hedge',
    x: 1,
    z: 2,
    item: 'carrot_seeds',
    instruction: 'Plant berries on the wet bank. The fox brings seeds home after feeding.',
  },
  apiary: {
    name: 'Bee boxes',
    tool: 'hive',
    x: 3,
    z: 2,
    item: 'honey',
    instruction: 'Place a bee box near the flowers. Watch the bee carry pollen back.',
  },
  pond: {
    name: 'Lamp pond',
    tool: 'lamp',
    x: 2,
    z: 3,
    item: 'frog_slick',
    instruction: 'Light the pond bank to draw a lanternfly within reach of the frog.',
  },
  trap: {
    name: 'Lamp trap',
    tool: 'lamp',
    x: 4,
    z: 2,
    item: 'glow_dust',
    instruction: 'Place a lamp beside the empty collector. A lanternfly will come to the light.',
  },
  roots: {
    name: 'Rootsnare patch',
    tool: 'clear',
    x: 4,
    z: 2,
    item: 'vine_rope',
    instruction: 'Lift the roof over the Rootsnare. Its vine grows while it sleeps in sunlight.',
  },
  furrow: {
    name: 'Bramble’s furrow',
    tool: 'post',
    x: 5,
    z: 2,
    item: 'tusk_tip',
    instruction: 'Set a gatepost beside Wren’s path. Bramble follows her, turning the soil.',
  },
  kitchen: {
    name: 'Settlement kitchen',
    tool: 'stove',
    x: 5,
    z: 2,
    item: 'bread',
    instruction: 'Place a stove beside the field. Dax gathers wheat and Hobb bakes it into bread.',
  },
} as const;
export type Lesson = keyof typeof LESSONS;
export function isLesson(name: string): name is Lesson {
  return Object.hasOwn(LESSONS, name);
}

export const goodsNames = {
  moss_fiber: 'Moss fiber',
  wheat: 'Wheat',
  copper: 'Copper',
  quill: 'Quill',
  gear_spring: 'Gear spring',
  carrot_seeds: 'Carrot seeds',
  sunroot_seeds: 'Sunroot seeds',
  old_brass: 'Old brass',
  honey: 'Honey',
  wax: 'Wax',
  frog_slick: 'Frog slick',
  glow_dust: 'Glow dust',
  vine_rope: 'Vine rope',
  tusk_tip: 'Tusk tip',
  bread: 'Bread',
} as const;
export type FieldTool =
  | 'carrot'
  | 'post'
  | 'wheel'
  | 'pusher'
  | 'clapper'
  | 'hedge'
  | 'hive'
  | 'flower'
  | 'thistle'
  | 'lamp'
  | 'stove';
export const fieldLabels: Record<FieldTool, string> = {
  carrot: 'Plant carrot',
  post: 'Scratching post',
  wheel: 'Waterwheel',
  pusher: 'Spring pusher',
  clapper: 'Clapper',
  hedge: 'Berry hedge',
  hive: 'Bee box',
  flower: 'Plant flowers',
  thistle: 'Plant thistles',
  lamp: 'Lamp',
  stove: 'Kitchen stove',
};
