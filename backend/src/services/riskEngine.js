const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function normalizedOver(value, target) {
  if (target <= 0) return 0;
  return clamp((value - target) / target);
}

function normalizedUnder(value, target) {
  if (target <= 0) return 0;
  return clamp((target - value) / target);
}

export function computeRiskFromSignals(signals) {
  const screenOveruse = normalizedOver(signals.screenTimeMin, 240);
  const unlockPressure = normalizedOver(signals.unlockCount, 60);
  const nighttimeUsage = normalizedOver(signals.nighttimeUsageMin, 30);
  const socialSpike = normalizedOver(signals.socialMediaMin, 90);

  const sleepDebt = normalizedUnder(signals.sleepHours, 7.5);
  const hrvDip = normalizedUnder(signals.hrv, 55);
  const highHeartRate = normalizedOver(signals.restingHeartRate, 78);
  const lowActivity = normalizedUnder(signals.steps, 7000);

  const isolationSignal =
    0.45 * normalizedUnder(signals.outdoorMinutes, 45) +
    0.3 * normalizedUnder(signals.locationChanges, 4) +
    0.25 * normalizedUnder(signals.conversationFrequency, 3);

  const voiceStress = clamp((signals.voiceStressMarker || 0) / 100);

  const burnoutRisk = clamp(
    0.3 * sleepDebt +
      0.22 * hrvDip +
      0.18 * highHeartRate +
      0.18 * screenOveruse +
      0.12 * voiceStress
  );

  const academicStressRisk = clamp(
    0.26 * voiceStress +
      0.24 * nighttimeUsage +
      0.2 * sleepDebt +
      0.18 * screenOveruse +
      0.12 * unlockPressure
  );

  const digitalAddictionRisk = clamp(
    0.34 * nighttimeUsage +
      0.28 * unlockPressure +
      0.22 * socialSpike +
      0.16 * screenOveruse
  );

  const sleepDisruptionRisk = clamp(
    0.42 * sleepDebt + 0.27 * nighttimeUsage + 0.2 * socialSpike + 0.11 * highHeartRate
  );

  const socialIsolationRisk = clamp(isolationSignal);

  const overallRisk = clamp(
    0.24 * burnoutRisk +
      0.2 * academicStressRisk +
      0.2 * digitalAddictionRisk +
      0.18 * sleepDisruptionRisk +
      0.18 * socialIsolationRisk
  );

  const sortedFactors = [
    { label: "Sleep disruption", value: sleepDisruptionRisk },
    { label: "Digital overload", value: digitalAddictionRisk },
    { label: "Burnout strain", value: burnoutRisk },
    { label: "Academic stress", value: academicStressRisk },
    { label: "Social isolation", value: socialIsolationRisk }
  ].sort((a, b) => b.value - a.value);

  return {
    burnoutRisk,
    academicStressRisk,
    digitalAddictionRisk,
    sleepDisruptionRisk,
    socialIsolationRisk,
    overallRisk,
    explanation: `Primary drivers: ${sortedFactors
      .slice(0, 2)
      .map((f) => `${f.label} (${Math.round(f.value * 100)}%)`)
      .join(", ")}`
  };
}

export function recommendInterventions(risk) {
  const recommendations = [];

  if (risk.sleepDisruptionRisk >= 0.5) {
    recommendations.push({
      kind: "sleep_hygiene",
      title: "Screen-off wind-down",
      description: "Start a 20-minute screen-off routine before sleep with low-light breathing.",
      severity: "medium"
    });
  }

  if (risk.digitalAddictionRisk >= 0.55) {
    recommendations.push({
      kind: "digital_detox",
      title: "Digital reset block",
      description: "Schedule a 45-minute app-free focus block and mute social notifications.",
      severity: "medium"
    });
  }

  if (risk.burnoutRisk >= 0.6 || risk.academicStressRisk >= 0.65) {
    recommendations.push({
      kind: "breathing",
      title: "4-7-8 guided breathing",
      description: "A short parasympathetic reset to reduce immediate stress load.",
      severity: "high"
    });
  }

  if (risk.socialIsolationRisk >= 0.5) {
    recommendations.push({
      kind: "outdoor_activity",
      title: "10-minute outdoor walk",
      description: "Movement + daylight to support mood regulation and circadian rhythm.",
      severity: "medium"
    });
  }

  if (risk.overallRisk >= 0.72) {
    recommendations.push({
      kind: "therapist_referral",
      title: "Counselor support recommended",
      description: "Book a counselor check-in within 24 hours for deeper support.",
      severity: "critical"
    });
  }

  return recommendations;
}
