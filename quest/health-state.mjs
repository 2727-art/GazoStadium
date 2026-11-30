// The visual warning and both last-stand abilities begin on the same HP.
export function isHpInPeril(hp, maximum) {
  return hp > 0 && hp * 10 <= maximum * 3;
}
