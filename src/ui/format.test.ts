import { expect, it } from 'vitest';
import { figures, period, years } from './format';

it('drops only the zeros that come after the point', () => {
  expect(figures(0.5, 8)).toBe('0.5');
  expect(figures(1959829.93, 7)).toBe('1959830');
  expect(figures(123456789, 7)).toBe('123456800');
  expect(period(1959829.93 * 365.25)).toBe('1959830 years');
  expect(period(20)).toBe('20 days');
  expect(period(27.3)).toBe('27.3 days');
});

it('says how long something lasts', () => {
  expect([years(-1), years(Infinity), years(25772.9), years(0.5)]).toEqual([
    'for ever',
    'for ever',
    '25,772 years',
    '182 days',
  ]);
});
