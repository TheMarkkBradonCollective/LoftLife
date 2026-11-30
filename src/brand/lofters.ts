/** Illustrated Lofters cut from Markk's lineup art. Files live in /brand/lofters/{id}.webp. */

export type Lofter = {
  id: string;
  name: string;
  row: 1 | 2 | 3;
};

export const LOFTER_ROWS: Lofter[][] = [
  [
    { id: 'dre', name: 'Dre', row: 1 },
    { id: 'nia', name: 'Nia', row: 1 },
    { id: 'kenji', name: 'Kenji', row: 1 },
    { id: 'sofia', name: 'Sofia', row: 1 },
    { id: 'rafael', name: 'Rafael', row: 1 },
    { id: 'myah', name: 'Myah', row: 1 },
    { id: 'priya', name: 'Priya', row: 1 },
    { id: 'amir', name: 'Amir', row: 1 },
    { id: 'mei', name: 'Mei', row: 1 },
    { id: 'kai', name: 'Kai', row: 1 },
  ],
  [
    { id: 'aisha', name: 'Aisha', row: 2 },
    { id: 'luca', name: 'Luca', row: 2 },
    { id: 'jasmine', name: 'Jasmine', row: 2 },
    { id: 'vikram', name: 'Vikram', row: 2 },
    { id: 'leilani', name: 'Leilani', row: 2 },
    { id: 'deshawn', name: 'DeShawn', row: 2 },
    { id: 'elena', name: 'Elena', row: 2 },
    { id: 'elias', name: 'Elias', row: 2 },
    { id: 'yuki', name: 'Yuki', row: 2 },
    { id: 'mateo', name: 'Mateo', row: 2 },
  ],
  [
    { id: 'fatima', name: 'Fatima', row: 3 },
    { id: 'arun', name: 'Arun', row: 3 },
    { id: 'camila', name: 'Camila', row: 3 },
    { id: 'jonah', name: 'Jonah', row: 3 },
    { id: 'sana', name: 'Sana', row: 3 },
    { id: 'malik', name: 'Malik', row: 3 },
    { id: 'tara', name: 'Tara', row: 3 },
    { id: 'omar', name: 'Omar', row: 3 },
    { id: 'quinn', name: 'Quinn', row: 3 },
    { id: 'dante', name: 'Dante', row: 3 },
  ],
];

export const LOFTERS: Lofter[] = LOFTER_ROWS.flat();

/** Hero crew, left-to-right. Odds slide in from the left, evens from the right. */
export const HERO_LOFTERS: Lofter[] = [
  LOFTERS[0], // Dre
  LOFTERS[1], // Nia
  LOFTERS[2], // Kenji
  LOFTERS[4], // Rafael
  LOFTERS[5], // Myah
  LOFTERS[9], // Kai
];

export const FEATURE_LOFTERS: Lofter[] = [
  LOFTERS[14], // Leilani
  LOFTERS[11], // Luca
  LOFTERS[10], // Aisha
];

export const CTA_LOFTERS: [Lofter, Lofter] = [LOFTERS[29], LOFTERS[22]]; // Dante, Camila

export function lofterSrc(id: string) {
  return `/brand/lofters/${id}.webp`;
}
