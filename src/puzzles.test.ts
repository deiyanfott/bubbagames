import { describe, expect, it } from 'vitest';
import { HANGMAN_WORDS, RIDDLES, TEASERS } from './puzzles';

describe.each([
  ['riddles', RIDDLES, 'riddle'],
  ['brain teasers', TEASERS, 'teaser'],
] as const)('%s', (_name, bank, kind) => {
  it('has enough puzzles that a replay usually gets a different one', () => {
    expect(bank.length).toBeGreaterThanOrEqual(10);
  });

  it.each(bank.map((p) => [p.question, p] as const))('"%s" is well formed', (_q, p) => {
    expect(p.kind).toBe(kind);
    expect(p.options).toHaveLength(4);
    expect(new Set(p.options).size).toBe(4);
    expect(Number.isInteger(p.answer)).toBe(true);
    expect(p.answer).toBeGreaterThanOrEqual(0);
    expect(p.answer).toBeLessThan(p.options.length);
  });

  it('has no duplicate questions', () => {
    const questions = bank.map((p) => p.question);
    expect(new Set(questions).size).toBe(questions.length);
  });
});

describe('hangman words', () => {
  it('has enough words', () => {
    expect(HANGMAN_WORDS.length).toBeGreaterThanOrEqual(10);
  });

  it.each(HANGMAN_WORDS.map((w) => [w.word, w] as const))(
    '%s uses only A to Z and has a hint',
    (_w, w) => {
      expect(w.word).toMatch(/^[A-Z]+$/);
      expect(w.hint.length).toBeGreaterThan(0);
      expect(w.hint.toUpperCase()).not.toContain(w.word);
    },
  );

  it('has no duplicate words', () => {
    const words = HANGMAN_WORDS.map((w) => w.word);
    expect(new Set(words).size).toBe(words.length);
  });

  it('includes the nine Mossvine Wilds words', () => {
    const words = HANGMAN_WORDS.map((w) => w.word);
    for (const w of [
      'ACORN',
      'BRANCH',
      'MUSHROOM',
      'SQUIRREL',
      'MONKEY',
      'BANANA',
      'BEETLE',
      'PINECONE',
      'FERN',
    ])
      expect(words).toContain(w);
  });

  it('includes the nine Sugarplum Peaks words', () => {
    const words = HANGMAN_WORDS.map((w) => w.word);
    for (const w of [
      'COOKIE',
      'CUPCAKE',
      'TOFFEE',
      'CARAMEL',
      'SPRINKLE',
      'LOLLIPOP',
      'PUDDING',
      'PRETZEL',
      'REINDEER',
    ])
      expect(words).toContain(w);
  });
});
