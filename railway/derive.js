// Scenario S09 (Beehive Monitor): Stull wet-bulb temperature and status bands.

function computeWetBulb(T, RH) {
  const w =
    T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) +
    Math.atan(T + RH) -
    Math.atan(RH - 1.676331) +
    0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
    4.686035;
  return Math.round(w * 100) / 100; // 2 decimal places
}

// Uses the ROUNDED value, as the card requires.
function statusFor(wetBulb) {
  if (wetBulb < 20) return 'COOL';
  if (wetBulb < 28) return 'BROOD OK';
  return 'OVERHEAT';
}

module.exports = { computeWetBulb, statusFor };
