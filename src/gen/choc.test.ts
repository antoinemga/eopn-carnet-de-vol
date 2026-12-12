import { describe, expect, it } from 'vitest';
import { angleChoc, angleMach } from './choc';

describe('onde de choc oblique', () => {
  it('valeurs de référence (tables NACA 1135, γ = 1,4)', () => {
    expect(angleChoc(2, 10)!).toBeCloseTo(39.31, 1);
    expect(angleChoc(3, 20)!).toBeCloseTo(37.76, 1);
    expect(angleMach(2)).toBeCloseTo(30, 5);
  });
  it('détachement et subsonique', () => {
    expect(angleChoc(1.2, 10)).toBeNull();
    expect(angleChoc(0.9, 10)).toBeNull();
  });
});
