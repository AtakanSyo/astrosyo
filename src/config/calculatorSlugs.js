// Tools retained from the current site when restoring the April design.
export const calculatorSlugs = [
  "angular-size-calculator",
  "angular-velocity-calculator",
  "astronomical-distance-converter",
  "astrophotography-pixel-scale-calculator",
  "binary-mass-function-calculator",
  "black-hole-calculator",
  "black-hole-evaporation-time-calculator",
  "black-hole-isco-calculator",
  "blackbody-spectrum-generator",
  "cosmological-lookback-time-calculator",
  "distance-modulus-calculator",
  "doppler-radial-velocity-calculator",
  "drake-equation-calculator",
  "eddington-luminosity-calculator",
  "escape-velocity-calculator",
  "exit-pupil-calculator",
  "exoplanet-equilibrium-temperature-calculator",
  "exoplanet-transit-depth-calculator",
  "exoplanet-transit-probability-calculator",
  "flux-luminosity-distance-calculator",
  "free-fall-time-calculator",
  "gravitational-redshift-calculator",
  "gravitational-wave-chirp-mass-calculator",
  "habitable-zone-boundary-calculator",
  "hawking-temperature-calculator",
  "hill-sphere-calculator",
  "hubble-law-calculator",
  "kepler-third-law-calculator",
  "magnitude-brightness-calculator",
  "main-sequence-lifetime-calculator",
  "parallax-distance-calculator",
  "planck-relation-calculator",
  "planet-size-comparison-calculator",
  "photon-energy-wavelength-frequency-converter",
  "proper-motion-velocity-calculator",
  "quantum-particle-simulator",
  "redshift-wavelength-calculator",
  "roche-limit-calculator",
  "schwarzschild-radius-calculator",
  "spectral-index-calculator",
  "stellar-mass-luminosity-calculator",
  "stellar-surface-gravity-calculator",
  "telescope-angular-resolution-calculator",
  "telescope-focal-length-calculator",
  "telescope-limiting-magnitude-calculator",
  "telescope-magnification-calculator",
  "tidal-disruption-radius-calculator",
  "true-field-of-view-calculator",
  "xray-hardness-ratio-calculator"
];

// Whether a page URL is a calculator. Compares slugs, so it works with or
// without the trailing slash (the site uses trailingSlash: 'always', so page
// URLs look like /posts/hubble-law-calculator/).
const calculatorSet = new Set(calculatorSlugs);
export const isCalculatorUrl = (url) =>
  calculatorSet.has(String(url ?? '').split('/').filter(Boolean).pop());
