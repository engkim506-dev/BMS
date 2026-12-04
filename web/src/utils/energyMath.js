/**
 * Pure helper mirroring the BMS2 5-minute energy simulation formula:
 *   kWh = (wattage / 1000) * (5 / 60) * onFactor * timeFactor
 */
export function calculateIntervalKwh(wattage, state, timeFactor = 1.0) {
  const w = Number(wattage);
  const tf = Number(timeFactor);
  if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(tf) || tf <= 0) {
    return 0;
  }
  const isOn = state === 'on' || state === 'cool';
  if (!isOn) {
    return 0;
  }
  return Number(((w / 1000) * (5 / 60) * tf).toFixed(4));
}
