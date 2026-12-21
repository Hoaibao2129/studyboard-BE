import { escapeRegex } from './escape-regex.js';

describe('escapeRegex', () => {
  it('[AC-BRD-07] makes regex metacharacters match literally', () => {
    const pattern = new RegExp(escapeRegex('a.*(b)?'), 'i');
    expect(pattern.test('A.*(B)?')).toBe(true);
    expect(pattern.test('axxxb')).toBe(false);
  });
});
