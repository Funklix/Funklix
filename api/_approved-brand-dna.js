'use strict';

const { createHash } = require('node:crypto');
const { publicCore } = require('../brand-enrichment-contract');

const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const signalKeys = ['toneSignals', 'missionSignals', 'audienceSignals', 'messagingSignals', 'visualSignals'];
const dnaKeys = {
  primaryArchetype: 80, secondaryArchetype: 80, reasoning: 1200,
  recommendedVoice: 700, recommendedVisualDirection: 700
};

function approvedDna(core) {
  const dna = core?.brandDNA;
  if (dna?.userApproved !== true) return null;
  const projection = Object.fromEntries(Object.entries(dnaKeys).flatMap(([key, bound]) => {
    const value = text(dna[key], bound);
    return value ? [[key, value]] : [];
  }));
  for (const key of ['primaryConfidence', 'secondaryConfidence']) {
    if (Number.isFinite(dna[key]) && dna[key] >= 0 && dna[key] <= 100) projection[key] = dna[key];
  }
  const signals = Object.fromEntries(signalKeys.flatMap(key => {
    const entries = Array.isArray(dna.signals?.[key]) ? dna.signals[key].map(value => text(value, 220)).filter(Boolean).slice(0, 5) : [];
    return entries.length ? [[key, entries]] : [];
  }));
  if (Object.keys(signals).length) projection.signals = signals;
  return projection;
}

function dnaFingerprint(core) {
  const value = approvedDna(core);
  return value && createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function adviceCore(core) {
  const safe = publicCore(core);
  const dna = approvedDna(core);
  if (dna) safe.brandDNA = { ...dna, userApproved: true };
  else delete safe.brandDNA;
  return safe;
}

module.exports = { approvedDna, dnaFingerprint, adviceCore };
