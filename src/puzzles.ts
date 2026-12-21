// Kid-friendly puzzle banks for the puzzle totems.

export interface ChoicePuzzle {
  kind: 'riddle' | 'teaser';
  question: string;
  options: string[];
  answer: number; // index into options
}

export const RIDDLES: ChoicePuzzle[] = [
  {
    kind: 'riddle',
    question: 'What has keys but cannot open locks?',
    options: ['A piano', 'A door', 'A map', 'A tree'],
    answer: 0,
  },
  {
    kind: 'riddle',
    question: 'What gets wetter the more it dries?',
    options: ['A sponge', 'A towel', 'The rain', 'A fish'],
    answer: 1,
  },
  {
    kind: 'riddle',
    question: 'What has hands but cannot clap?',
    options: ['A robot', 'A glove', 'A clock', 'A crab'],
    answer: 2,
  },
  {
    kind: 'riddle',
    question: 'What goes up but never comes down?',
    options: ['A balloon', 'Your age', 'A rocket', 'A kite'],
    answer: 1,
  },
  {
    kind: 'riddle',
    question: 'What has a neck but no head?',
    options: ['A bottle', 'A snake', 'A giraffe', 'A sock'],
    answer: 0,
  },
  {
    kind: 'riddle',
    question: 'What can you catch but not throw?',
    options: ['A ball', 'A fish', 'A cold', 'A bus'],
    answer: 2,
  },
  {
    kind: 'riddle',
    question: 'What is full of holes but still holds water?',
    options: ['A bucket', 'A sponge', 'A cup', 'A cloud'],
    answer: 1,
  },
  {
    kind: 'riddle',
    question: 'What has one eye but cannot see?',
    options: ['A needle', 'A pirate', 'A potato', 'A storm'],
    answer: 0,
  },
  {
    kind: 'riddle',
    question: 'What has legs but cannot walk?',
    options: ['A spider', 'A table', 'A frog', 'A chicken'],
    answer: 1,
  },
  {
    kind: 'riddle',
    question: 'What runs but never walks?',
    options: ['A cheetah', 'A river', 'A shoe', 'A rabbit'],
    answer: 1,
  },
];

export const TEASERS: ChoicePuzzle[] = [
  {
    kind: 'teaser',
    question: 'What comes next? 2, 4, 6, 8, ...',
    options: ['9', '10', '12', '16'],
    answer: 1,
  },
  {
    kind: 'teaser',
    question: 'An ant has 6 legs. How many legs do 3 ants have?',
    options: ['9', '12', '18', '24'],
    answer: 2,
  },
  {
    kind: 'teaser',
    question: 'Which one does NOT belong? Cat, Dog, Car, Cow',
    options: ['Cat', 'Dog', 'Car', 'Cow'],
    answer: 2,
  },
  {
    kind: 'teaser',
    question: 'What comes next? 1, 3, 5, 7, ...',
    options: ['8', '9', '10', '11'],
    answer: 1,
  },
  {
    kind: 'teaser',
    question: 'If you have 3 apples and take away 2, how many do YOU have?',
    options: ['1', '2', '3', '5'],
    answer: 1,
  },
  {
    kind: 'teaser',
    question: 'Which is heavier: a kilo of feathers or a kilo of rocks?',
    options: ['Feathers', 'Rocks', 'They weigh the same', 'Neither'],
    answer: 2,
  },
  {
    kind: 'teaser',
    question: 'What comes next? 5, 10, 15, 20, ...',
    options: ['21', '25', '30', '40'],
    answer: 1,
  },
  {
    kind: 'teaser',
    question: 'A penguin swims 4 laps each day. How many laps in 5 days?',
    options: ['9', '15', '20', '25'],
    answer: 2,
  },
  {
    kind: 'teaser',
    question: 'Which shape has 3 sides?',
    options: ['Square', 'Circle', 'Triangle', 'Hexagon'],
    answer: 2,
  },
  {
    kind: 'teaser',
    question: 'How many months have 28 days?',
    options: ['1', '2', '6', 'All 12'],
    answer: 3,
  },
];

export const HANGMAN_WORDS: { word: string; hint: string }[] = [
  { word: 'CACTUS', hint: 'A spiky desert plant' },
  { word: 'CAMEL', hint: 'A desert animal with humps' },
  { word: 'OASIS', hint: 'Water in the desert' },
  { word: 'SCORPION', hint: 'It has a stinger on its tail' },
  { word: 'PYRAMID', hint: 'A big pointy stone building' },
  { word: 'IGLOO', hint: 'A house made of snow' },
  { word: 'PENGUIN', hint: 'A bird that cannot fly but swims' },
  { word: 'ICICLE', hint: 'Frozen drip hanging down' },
  { word: 'SNOWMAN', hint: 'Built in winter with a carrot nose' },
  { word: 'WALRUS', hint: 'A sea animal with long tusks' },
  { word: 'TREASURE', hint: 'Pirates look for it' },
  { word: 'VOLCANO', hint: 'A mountain with lava inside' },
  { word: 'RAINBOW', hint: 'Seven colours across the sky' },
  { word: 'THUNDER', hint: 'The boom after lightning' },
  { word: 'FEATHER', hint: 'Birds are covered in them' },
  { word: 'PALACE', hint: 'Where a king or queen lives' },
  { word: 'CLOUD', hint: 'Fluffy and white, floats in the sky' },
  { word: 'CORAL', hint: 'Tiny sea animals build it into colourful reefs' },
  { word: 'SHELL', hint: 'A hard home that a snail or a clam carries' },
  { word: 'CRAB', hint: 'A sea animal that walks sideways and has claws' },
  { word: 'SHARK', hint: 'A big fish with a fin on its back and sharp teeth' },
  { word: 'TURTLE', hint: 'A slow swimmer that carries its home on its back' },
  { word: 'STARFISH', hint: 'A sea animal shaped like a star with five arms' },
  { word: 'SEAHORSE', hint: 'A tiny fish with a head like a horse' },
  { word: 'OCTOPUS', hint: 'A sea animal with eight arms' },
  { word: 'BUBBLE', hint: 'A round ball of air that floats up in water' },
  { word: 'ACORN', hint: "An oak tree's seed" },
  { word: 'BRANCH', hint: 'The arm of a tree' },
  { word: 'MUSHROOM', hint: 'It grows on the forest floor and has a cap' },
  { word: 'SQUIRREL', hint: 'A tree climber with a fluffy tail' },
  { word: 'MONKEY', hint: 'It swings through the trees' },
  { word: 'BANANA', hint: 'A long yellow fruit' },
  { word: 'BEETLE', hint: 'A bug with a hard shiny shell' },
  { word: 'PINECONE', hint: 'A woody cone from a pine tree' },
  { word: 'FERN', hint: 'A green plant with feathery leaves' },
  { word: 'COOKIE', hint: 'A sweet biscuit to dunk in milk' },
  { word: 'CUPCAKE', hint: 'A small cake in a paper cup' },
  { word: 'TOFFEE', hint: 'A chewy golden sweet' },
  { word: 'CARAMEL', hint: 'Sticky golden sauce made from sugar' },
  { word: 'SPRINKLE', hint: 'One tiny coloured bit on top of a cake' },
  { word: 'LOLLIPOP', hint: 'A sweet on a stick' },
  { word: 'PUDDING', hint: 'A soft dessert you eat with a spoon' },
  { word: 'PRETZEL', hint: 'A twisty snack with salt on it' },
  { word: 'REINDEER', hint: 'It pulls a sleigh' },
];
