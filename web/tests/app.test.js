import { describe, expect, it } from 'vitest';
import { calculateIntervalKwh } from '../src/utils/energyMath';

describe('BMS2 5-minute energy simulation formula', () => {
  it('computes 0.125 kWh for a 1500W AC running during weekday daytime (factor 1.0)', () => {
    expect(calculateIntervalKwh(1500, 'cool', 1.0)).toBe(0.125);
  });

  it('computes 0.0125 kWh at night when night factor is 0.1', () => {
    expect(calculateIntervalKwh(1500, 'on', 0.1)).toBe(0.0125);
  });

  it('returns 0 kWh when device state is off', () => {
    expect(calculateIntervalKwh(1500, 'off', 1.0)).toBe(0);
  });
});
