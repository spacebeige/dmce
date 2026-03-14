import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import process from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getActiveSubscription,
  getLatestRisk,
  getLatestSignals,
  getRecentSignalsHistory,
  getRecentInterventions,
  getSchemaOverview,
  getUser,
  getVoiceConversationStats,
  initDb,
  insertEnvironmentalSignal,
  insertIntervention,
  insertRiskScore,
  insertSmartphoneSignal,
  insertVoiceConversation,
  insertWearableSignal,
  setDeviceIntegration,
  getDeviceIntegrations,
  getDeviceIntegration,
  insertBehaviorLog,
  getBehaviorLogs,
  getBehaviorInsights,
  insertCalendarEvent,
  getCalendarEvents,
  getCalendarStressAnalysis,
  getBehaviorAggregations,
  updateBehaviorAggregation
} from "./db.js";
import { computeRiskFromSignals, recommendInterventions } from "./services/riskEngine.js";
import { generateWellnessReply } from "./services/llmService.js";
import { synthesizeGoogleTTS } from "./services/ttsService.js";
import {
  syncAllDevices,
  generateSyntheticPhoneData,
  generateSyntheticWearableData,
  generateSyntheticBehaviorData,
  generateSyntheticCalendarData,
  generateGoogleOAuthUrl,
  generateFitbitOAuthUrl
} from "./services/deviceIntegrationService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "..", "..", ".env") });

const app = express();
const port = Number(process.env.PORT || 8787);

app.use(cors());
app.use(express.json({ limit: "1mb" }));

initDb();
// Serve mindbridge_platform.html at root
app.get("/", (_req, res) => {
  res.sendFile(path.resolve(__dirname, "..", "..", "mindbridge_platform.html"));
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "mindbridge-backend",
    timestamp: new Date().toISOString()
  });
});

app.get("/api/architecture", (_req, res) => {
  res.json({
    ingestion: {
      smartphone: "SDK + consented app usage sync",
      wearable: "Fitbit webhook/API sync",
      environment: "sensor fusion sampling",
      voice: "transcript + stress markers"
    },
    pipeline: [
      "Ingestion API",
      "Event stream (Kafka-compatible)",
      "Behavioral intelligence",
      "Risk scoring",
      "Intervention delivery"
    ],
    privacy: {
      consent: "granular opt-in",
      encryption: "TLS in transit, AES-256 at rest",
      retention: "minimum needed",
      ethics: "human escalation for crisis events"
    },
    scaleTarget: "50k to 5m users"
  });
});

app.get("/api/schema", (_req, res) => {
  res.json({ tables: getSchemaOverview() });
});

app.get("/api/profile/:userId", (req, res) => {
  const { userId } = req.params;
  const user = getUser(userId);

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  return res.json({
    user,
    subscription: getActiveSubscription(userId)
  });
});

app.post("/api/ingest/smartphone", (req, res) => {
  const { userId, screenTimeMin, appUsage, unlockCount, nighttimeUsageMin, socialMediaMin, activityPatternScore } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  insertSmartphoneSignal(userId, {
    screenTimeMin,
    appUsageJson: JSON.stringify(appUsage || {}),
    unlockCount,
    nighttimeUsageMin,
    socialMediaMin,
    activityPatternScore
  });

  return res.json({ ok: true, source: "smartphone" });
});

app.post("/api/ingest/wearable", (req, res) => {
  const {
    userId,
    heartRate,
    hrv,
    sleepDurationHours,
    sleepQualityScore,
    stepCount,
    activityIntensity,
    stressIndicator
  } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  insertWearableSignal(userId, {
    heartRate,
    hrv,
    sleepDurationHours,
    sleepQualityScore,
    stepCount,
    activityIntensity,
    stressIndicator
  });

  return res.json({ ok: true, source: "wearable" });
});

app.post("/api/ingest/environment", (req, res) => {
  const { userId, noiseLevelDb, outdoorMinutes, locationChanges, movementPatternScore } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  insertEnvironmentalSignal(userId, {
    noiseLevelDb,
    outdoorMinutes,
    locationChanges,
    movementPatternScore
  });

  return res.json({ ok: true, source: "environment" });
});

app.post("/api/voice/checkin", async (req, res) => {
  const { userId, transcript, emotionalToneScore, stressMarkerScore, conversationFrequency } = req.body;

  if (!userId || !transcript) {
    return res.status(400).json({ error: "userId and transcript are required" });
  }

  insertVoiceConversation(userId, {
    transcript,
    emotionalToneScore,
    stressMarkerScore,
    conversationFrequency,
    source: "voice"
  });

  const signals = getLatestSignals(userId);
  const risk = computeRiskFromSignals(signals);
  insertRiskScore(userId, risk);

  const llm = await generateWellnessReply({
    message: transcript,
    userContext: {
      ...signals,
      ...risk
    }
  });

  const interventions = recommendInterventions(risk);
  interventions.forEach((intv) => insertIntervention(userId, intv));
  const voiceStats = getVoiceConversationStats(userId);

  const tts = await synthesizeGoogleTTS({
    text: llm.reply
  });

  return res.json({
    ok: true,
    risk,
    llm,
    tts,
    interventions,
    voiceStats
  });
});

app.get("/api/risk/:userId", (req, res) => {
  const { userId } = req.params;
  const latestRisk = getLatestRisk(userId);

  if (!latestRisk) {
    const signals = getLatestSignals(userId);
    const risk = computeRiskFromSignals(signals);
    insertRiskScore(userId, risk);
    return res.json({ risk, generated: true });
  }

  return res.json({
    risk: {
      burnoutRisk: latestRisk.burnout_risk,
      academicStressRisk: latestRisk.academic_stress_risk,
      digitalAddictionRisk: latestRisk.digital_addiction_risk,
      sleepDisruptionRisk: latestRisk.sleep_disruption_risk,
      socialIsolationRisk: latestRisk.social_isolation_risk,
      overallRisk: latestRisk.overall_risk,
      explanation: latestRisk.explanation,
      createdAt: latestRisk.created_at
    },
    generated: false
  });
});

app.get("/api/interventions/:userId", (req, res) => {
  const { userId } = req.params;
  const interventions = getRecentInterventions(userId, 10);
  res.json({ interventions });
});

app.get("/api/dashboard/:userId", (req, res) => {
  const { userId } = req.params;
  const user = getUser(userId);

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  const signals = getLatestSignals(userId);
  const risk = getLatestRisk(userId) || computeRiskFromSignals(signals);
  const interventions = getRecentInterventions(userId, 5);
  const history = getRecentSignalsHistory(userId, 7);
  const voiceStats = getVoiceConversationStats(userId);

  const latestSmartphone = history.smartphone.at(-1);
  const baselineSmartphone = history.smartphone[0];
  const latestWearable = history.wearable.at(-1);
  const baselineWearable = history.wearable[0];

  const screenTimeDelta = latestSmartphone && baselineSmartphone
    ? latestSmartphone.screen_time_min - baselineSmartphone.screen_time_min
    : 0;

  const sleepDelta = latestWearable && baselineWearable
    ? latestWearable.sleep_duration_hours - baselineWearable.sleep_duration_hours
    : 0;

  const stepsDelta = latestWearable && baselineWearable
    ? latestWearable.step_count - baselineWearable.step_count
    : 0;

  const trendOverview = {
    screenTimeDelta,
    sleepDelta,
    stepsDelta,
    latestOverallRisk: risk.overall_risk ?? risk.overallRisk ?? 0,
    riskTrend: history.risk.map((item) => ({
      at: item.created_at,
      overallRisk: item.overall_risk,
      burnoutRisk: item.burnout_risk,
      academicStressRisk: item.academic_stress_risk
    }))
  };

  return res.json({
    user,
    signals,
    risk,
    interventions,
    history,
    trendOverview,
    voiceStats,
    architectureSummary: {
      ingestionChannels: 4,
      aiModels: ["burnout", "stress", "digital_addiction", "sleep", "isolation"],
      interventionLatencyMsTarget: 200,
      privacyMode: "consent-first"
    }
  });
});

app.get("/api/dashboard/:userId/insights", (req, res) => {
  const { userId } = req.params;
  const user = getUser(userId);

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  const signals = getLatestSignals(userId);
  const risk = getLatestRisk(userId) || computeRiskFromSignals(signals);
  const history = getRecentSignalsHistory(userId, 14);
  const voiceStats = getVoiceConversationStats(userId, 30);

  const summary = {
    strongestRisk:
      [
        { key: "burnout", value: risk.burnout_risk ?? risk.burnoutRisk ?? 0 },
        { key: "academic_stress", value: risk.academic_stress_risk ?? risk.academicStressRisk ?? 0 },
        {
          key: "digital_addiction",
          value: risk.digital_addiction_risk ?? risk.digitalAddictionRisk ?? 0
        },
        {
          key: "sleep_disruption",
          value: risk.sleep_disruption_risk ?? risk.sleepDisruptionRisk ?? 0
        },
        {
          key: "social_isolation",
          value: risk.social_isolation_risk ?? risk.socialIsolationRisk ?? 0
        }
      ].sort((a, b) => b.value - a.value)[0] || { key: "none", value: 0 },
    voiceStats,
    historicalPoints: {
      risk: history.risk.length,
      smartphone: history.smartphone.length,
      wearable: history.wearable.length
    }
  };

  return res.json({
    user,
    summary,
    history,
    current: {
      signals,
      risk
    }
  });
});

app.post("/api/tts", async (req, res) => {
  const { text, voiceName } = req.body;
  if (!text) {
    return res.status(400).json({ error: "text is required" });
  }

  const result = await synthesizeGoogleTTS({ text, voiceName });
  return res.json(result);
});

// ============================================================================
// Device Integration & Sync Endpoints
// ============================================================================

app.post("/api/devices/sync/:userId", async (req, res) => {
  const { userId } = req.params;

  try {
    // Generate synthetic data by default (works without external APIs)
    const syncResults = await syncAllDevices(userId);
    return res.json({
      ok: true,
      message: "Device sync completed",
      results: syncResults,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message,
      fallback: "synthetic_data_generated"
    });
  }
});

app.get("/api/devices/integrations/:userId", (req, res) => {
  const { userId } = req.params;
  const integrations = getDeviceIntegrations(userId);
  return res.json({
    userId,
    integrations,
    availableProviders: ["google_fit", "fitbit", "google_calendar"]
  });
});

app.post("/api/devices/link/:provider", (req, res) => {
  const { provider } = req.params;
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  const clientId = process.env[`${provider.toUpperCase()}_CLIENT_ID`] || "demo_client_id";
  const redirectUri = process.env.OAUTH_REDIRECT_URI || "http://localhost:3000/oauth/callback";

  let oauthUrl = "";
  if (provider === "google_fit" || provider === "google_calendar") {
    const scopes =
      provider === "google_fit"
        ? ["https://www.googleapis.com/auth/fitness.body.read", "https://www.googleapis.com/auth/fitness.heart_rate.read"]
        : ["https://www.googleapis.com/auth/calendar.readonly"];
    oauthUrl = generateGoogleOAuthUrl(clientId, redirectUri, scopes);
  } else if (provider === "fitbit") {
    oauthUrl = generateFitbitOAuthUrl(clientId, redirectUri, ["activity", "heartrate", "sleep"]);
  }

  return res.json({
    provider,
    oauthUrl,
    redirectUri,
    message: "Open this URL in browser to authorize"
  });
});

app.post("/api/devices/oauth-callback", (req, res) => {
  const { code, provider, userId } = req.body;

  if (!code || !provider || !userId) {
    return res.status(400).json({ error: "code, provider, and userId are required" });
  }

  // Simulate OAuth token storage (in production, exchange code for token)
  setDeviceIntegration(userId, provider, `token_${Date.now()}`, `refresh_${Date.now()}`);

  return res.json({
    ok: true,
    message: `${provider} linked successfully`,
    provider,
    status: "authorized"
  });
});

// ============================================================================
// Behavior Tracking & Addiction Pipeline Endpoints
// ============================================================================

app.post("/api/behavior/log", (req, res) => {
  const { userId, behaviorType, category, value, context, severity } = req.body;

  if (!userId || !behaviorType || !category) {
    return res.status(400).json({ error: "userId, behaviorType, and category are required" });
  }

  insertBehaviorLog(userId, behaviorType, category, value || 0, context ? JSON.stringify(context) : null, severity || 0);

  return res.json({
    ok: true,
    message: "Behavior logged",
    behaviorType,
    category
  });
});

app.get("/api/behavior/logs/:userId", (req, res) => {
  const { userId } = req.params;
  const { behaviorType, hoursBack } = req.query;

  const logs = getBehaviorLogs(userId, behaviorType, parseInt(hoursBack) || 24);

  return res.json({
    userId,
    logs,
    period: `${hoursBack || 24} hours`,
    count: logs.length
  });
});

app.get("/api/behavior/insights/:userId", (req, res) => {
  const { userId } = req.params;
  const { days } = req.query;

  try {
    const insights = getBehaviorInsights(userId, parseInt(days) || 7);
    return res.json({
      userId,
      insights,
      analysis: {
        addictionLevel: insights.addictionScore > 0.7 ? "high" : insights.addictionScore > 0.4 ? "moderate" : "low",
        topAddiction:
          insights.socialMediaMinutes > 120
            ? "social_media"
            : insights.gamingMinutes > 120
              ? "gaming"
              : insights.caffeineServings > 7
                ? "caffeine"
                : "none",
        recommendations:
          insights.addictionScore > 0.7
            ? ["Set screen time limits", "Take regular breaks", "Consider a digital detox"]
            : insights.addictionScore > 0.4
              ? ["Monitor usage patterns", "Try time-tracking apps"]
              : ["Keep up good habits"]
      }
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/behavior/synthetic-capture", (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  const phone = generateSyntheticPhoneData(userId);
  const wearable = generateSyntheticWearableData(userId);
  const behavior = generateSyntheticBehaviorData(userId);
  const calendar = generateSyntheticCalendarData(userId);

  return res.json({
    ok: true,
    message: "Synthetic data captured for the day",
    data: {
      phone,
      wearable,
      behavior,
      calendar
    },
    timestamp: new Date().toISOString()
  });
});

// ============================================================================
// Calendar Integration & Stress Correlation Endpoints
// ============================================================================

app.post("/api/calendar/event", (req, res) => {
  const { userId, title, description, eventType, startTime, endTime } = req.body;

  if (!userId || !title || !startTime || !endTime) {
    return res.status(400).json({ error: "userId, title, startTime, and endTime are required" });
  }

  insertCalendarEvent(userId, title, description, eventType, startTime, endTime);

  return res.json({
    ok: true,
    message: "Calendar event recorded",
    title,
    eventType
  });
});

app.get("/api/calendar/events/:userId", (req, res) => {
  const { userId } = req.params;
  const { startTime, endTime, limit } = req.query;

  const events = getCalendarEvents(userId, startTime, endTime, parseInt(limit) || 30);

  return res.json({
    userId,
    events,
    count: events.length
  });
});

app.get("/api/calendar/stress-analysis/:userId", (req, res) => {
  const { userId } = req.params;
  const { days } = req.query;

  try {
    const analysis = getCalendarStressAnalysis(userId, parseInt(days) || 7);

    return res.json({
      userId,
      analysis,
      insights: {
        highStressEvents:
          analysis.highStressEventTypes.length > 0
            ? analysis.highStressEventTypes.map((e) => `${e.event_type} (avg stress: ${(e.avg_stress * 100).toFixed(0)}%)`)
            : ["No high-stress events detected"],
        recommendations:
          analysis.highStressEventTypes.length > 0
            ? [
                `Schedule breaks before ${analysis.highStressEventTypes[0].event_type} events`,
                "Consider stress-reduction techniques during these periods",
                "Plan recovery time after high-stress events"
              ]
            : ["Current calendar looks manageable"]
      }
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

// ============================================================================
// Comprehensive Dashboard with All Integrations
// ============================================================================

app.get("/api/dashboard/comprehensive/:userId", (req, res) => {
  const { userId } = req.params;
  const user = getUser(userId);

  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }

  const signals = getLatestSignals(userId);
  const risk = getLatestRisk(userId) || computeRiskFromSignals(signals);
  const interventions = getRecentInterventions(userId, 5);
  const history = getRecentSignalsHistory(userId, 7);
  const voiceStats = getVoiceConversationStats(userId);
  const behaviorInsights = getBehaviorInsights(userId, 7);
  const calendarEvents = getCalendarEvents(userId, null, null, 10);
  const calendarAnalysis = getCalendarStressAnalysis(userId, 7);
  const deviceIntegrations = getDeviceIntegrations(userId);
  const behaviorAggregations = getBehaviorAggregations(userId, 30);

  const latestSmartphone = history.smartphone.at(-1);
  const baselineSmartphone = history.smartphone[0];
  const latestWearable = history.wearable.at(-1);
  const baselineWearable = history.wearable[0];

  const screenTimeDelta = latestSmartphone && baselineSmartphone ? latestSmartphone.screen_time_min - baselineSmartphone.screen_time_min : 0;
  const sleepDelta = latestWearable && baselineWearable ? latestWearable.sleep_duration_hours - baselineWearable.sleep_duration_hours : 0;
  const stepsDelta = latestWearable && baselineWearable ? latestWearable.step_count - baselineWearable.step_count : 0;

  const trendOverview = {
    screenTimeDelta,
    sleepDelta,
    stepsDelta,
    latestOverallRisk: risk.overall_risk ?? risk.overallRisk ?? 0,
    riskTrend: history.risk.map((item) => ({
      at: item.created_at,
      overallRisk: item.overall_risk,
      burnoutRisk: item.burnout_risk,
      academicStressRisk: item.academic_stress_risk
    }))
  };

  return res.json({
    user,
    signals,
    risk,
    interventions,
    history,
    trendOverview,
    voiceStats,
    behavior: {
      insights: behaviorInsights,
      aggregations: behaviorAggregations,
      addictionLevel: behaviorInsights.addictionScore > 0.7 ? "high" : behaviorInsights.addictionScore > 0.4 ? "moderate" : "low"
    },
    calendar: {
      events: calendarEvents,
      analysis: calendarAnalysis
    },
    integrations: {
      devices: deviceIntegrations,
      stats: {
        connectedProviders: deviceIntegrations.filter((i) => i.sync_status === "success").length,
        lastSyncAt: Math.max(...deviceIntegrations.map((i) => new Date(i.last_synced_at).getTime() || 0))
      }
    },
    systemStatus: {
      dataChannelsActive: 4,
      behaviorPipelineStatus: "operational",
      calendarCorrelationEnabled: true,
      syntheticDataEnabled: true,
      nextSyncIn: "15 minutes"
    }
  });
});

// ============================================================================
// Automated Synthetic Data Generation (runs on startup)
// ============================================================================

app.post("/api/demo/generate-all", (req, res) => {
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  try {
    generateSyntheticPhoneData(userId);
    generateSyntheticWearableData(userId);
    generateSyntheticBehaviorData(userId);
    generateSyntheticCalendarData(userId);

    // Update aggregations
    const today = new Date().toISOString().split("T")[0];
    updateBehaviorAggregation(userId, today);

    return res.json({
      ok: true,
      message: "Demo data generated successfully",
      userId,
      dataTypes: ["phone", "wearable", "behavior", "calendar"]
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});


app.use((error, _req, res, _next) => {
  res.status(500).json({ error: "internal_error", detail: error.message });
});

app.listen(port, () => {
  console.log(`MindBridge backend listening on http://localhost:${port}`);
});
