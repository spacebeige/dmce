import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, "..", "data", "mindbridge.db");

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      housing_type TEXT,
      prior_counseling INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS profile_assessments (
      assessment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      adhd_screen_score INTEGER,
      autism_screen_score INTEGER,
      stress_questionnaire_score INTEGER,
      diet_pattern TEXT,
      daily_pattern TEXT,
      college_timetable TEXT,
      relationship_context TEXT,
      mental_health_history TEXT,
      counselor_recommendations TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS smartphone_signals (
      signal_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      screen_time_min REAL DEFAULT 0,
      app_usage_json TEXT,
      unlock_count INTEGER DEFAULT 0,
      nighttime_usage_min REAL DEFAULT 0,
      social_media_min REAL DEFAULT 0,
      activity_pattern_score REAL DEFAULT 0,
      captured_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS wearable_signals (
      signal_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      heart_rate REAL DEFAULT 0,
      hrv REAL DEFAULT 0,
      sleep_duration_hours REAL DEFAULT 0,
      sleep_quality_score REAL DEFAULT 0,
      step_count REAL DEFAULT 0,
      activity_intensity REAL DEFAULT 0,
      stress_indicator REAL DEFAULT 0,
      captured_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS environmental_signals (
      signal_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      noise_level_db REAL DEFAULT 0,
      outdoor_minutes REAL DEFAULT 0,
      location_changes INTEGER DEFAULT 0,
      movement_pattern_score REAL DEFAULT 0,
      captured_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS voice_conversations (
      conversation_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      transcript TEXT,
      emotional_tone_score REAL DEFAULT 0,
      stress_marker_score REAL DEFAULT 0,
      conversation_frequency INTEGER DEFAULT 1,
      source TEXT DEFAULT 'chat',
      captured_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS risk_scores (
      risk_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      burnout_risk REAL DEFAULT 0,
      academic_stress_risk REAL DEFAULT 0,
      digital_addiction_risk REAL DEFAULT 0,
      sleep_disruption_risk REAL DEFAULT 0,
      social_isolation_risk REAL DEFAULT 0,
      overall_risk REAL DEFAULT 0,
      explanation TEXT,
      model_version TEXT DEFAULT 'v1.0.0',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS interventions (
      intervention_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'suggested',
      action_url TEXT,
      delivered_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      subscription_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      tier TEXT NOT NULL,
      source TEXT NOT NULL,
      counseling_sessions_limit INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS device_integrations (
      integration_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      token_expires_at TEXT,
      scope TEXT,
      last_synced_at TEXT,
      sync_status TEXT DEFAULT 'pending',
      error_message TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id),
      UNIQUE(user_id, provider)
    );

    CREATE TABLE IF NOT EXISTS behavior_logs (
      behavior_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      behavior_type TEXT NOT NULL,
      category TEXT NOT NULL,
      value REAL DEFAULT 0,
      context_json TEXT,
      detected_addiction_markers TEXT,
      severity_score REAL DEFAULT 0,
      source TEXT DEFAULT 'manual',
      captured_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      external_event_id TEXT,
      title TEXT NOT NULL,
      description TEXT,
      event_type TEXT,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      stress_correlation REAL DEFAULT 0,
      mood_before INTEGER,
      mood_after INTEGER,
      productivity_impact REAL DEFAULT 0,
      source TEXT DEFAULT 'google_calendar',
      synced_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE TABLE IF NOT EXISTS behavior_aggregations (
      aggregation_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      aggregation_date TEXT NOT NULL,
      social_media_minutes REAL DEFAULT 0,
      social_media_count INTEGER DEFAULT 0,
      gaming_minutes REAL DEFAULT 0,
      gaming_count INTEGER DEFAULT 0,
      caffeine_servings REAL DEFAULT 0,
      procrastination_events INTEGER DEFAULT 0,
      procrastination_minutes REAL DEFAULT 0,
      relationship_interactions INTEGER DEFAULT 0,
      addiction_score REAL DEFAULT 0,
      behavior_score REAL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id),
      UNIQUE(user_id, aggregation_date)
    );

    CREATE INDEX IF NOT EXISTS idx_smartphone_user_time ON smartphone_signals (user_id, captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_wearable_user_time ON wearable_signals (user_id, captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_environment_user_time ON environmental_signals (user_id, captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_voice_user_time ON voice_conversations (user_id, captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_risk_user_time ON risk_scores (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_interventions_user_time ON interventions (user_id, delivered_at DESC);
    CREATE INDEX IF NOT EXISTS idx_device_integration ON device_integrations (user_id, provider);
    CREATE INDEX IF NOT EXISTS idx_behavior_user_time ON behavior_logs (user_id, captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_calendar_user_time ON calendar_events (user_id, start_time DESC);
    CREATE INDEX IF NOT EXISTS idx_behavior_agg_user_date ON behavior_aggregations (user_id, aggregation_date DESC);
  `);

  seedDemoData();
}

function seedDemoData() {
  const userId = "student-demo-001";
  const existingUser = db.prepare("SELECT user_id FROM users WHERE user_id = ?").get(userId);

  if (existingUser) {
    return;
  }

  db.prepare(
    `INSERT INTO users (user_id, full_name, email, housing_type, prior_counseling)
     VALUES (@user_id, @full_name, @email, @housing_type, @prior_counseling)`
  ).run({
    user_id: userId,
    full_name: "Aarav Kulkarni",
    email: "aarav.kulkarni@example.edu",
    housing_type: "hostel",
    prior_counseling: 1
  });

  db.prepare(
    `INSERT INTO profile_assessments (
      user_id, adhd_screen_score, autism_screen_score, stress_questionnaire_score,
      diet_pattern, daily_pattern, college_timetable, relationship_context,
      mental_health_history, counselor_recommendations
    ) VALUES (
      @user_id, @adhd_screen_score, @autism_screen_score, @stress_questionnaire_score,
      @diet_pattern, @daily_pattern, @college_timetable, @relationship_context,
      @mental_health_history, @counselor_recommendations
    )`
  ).run({
    user_id: userId,
    adhd_screen_score: 9,
    autism_screen_score: 4,
    stress_questionnaire_score: 18,
    diet_pattern: "Mixed, irregular breakfast",
    daily_pattern: "Morning classes, evening lab",
    college_timetable: JSON.stringify({ weekdays: "08:00-16:00" }),
    relationship_context: "Long-distance relationship",
    mental_health_history: "Mild anxiety episodes during exam periods",
    counselor_recommendations: "Maintain sleep hygiene and weekly check-ins"
  });

  insertSmartphoneSignal(userId, {
    screenTimeMin: 286,
    appUsageJson: JSON.stringify({ social: 112, learning: 68, productivity: 74, other: 32 }),
    unlockCount: 77,
    nighttimeUsageMin: 61,
    socialMediaMin: 112,
    activityPatternScore: 0.44
  });

  insertWearableSignal(userId, {
    heartRate: 78,
    hrv: 44,
    sleepDurationHours: 6.1,
    sleepQualityScore: 58,
    stepCount: 5210,
    activityIntensity: 0.38,
    stressIndicator: 66
  });

  insertEnvironmentalSignal(userId, {
    noiseLevelDb: 49,
    outdoorMinutes: 16,
    locationChanges: 2,
    movementPatternScore: 0.33
  });

  insertVoiceConversation(userId, {
    transcript: "Feeling overwhelmed with deadlines and not sleeping well.",
    emotionalToneScore: 42,
    stressMarkerScore: 69,
    conversationFrequency: 2,
    source: "voice"
  });

  db.prepare(
    `INSERT INTO subscriptions (user_id, tier, source, counseling_sessions_limit)
     VALUES (?, ?, ?, ?)`
  ).run(userId, "free_college", "college_partnership", 4);
}

export function insertSmartphoneSignal(userId, payload) {
  db.prepare(
    `INSERT INTO smartphone_signals (
      user_id, screen_time_min, app_usage_json, unlock_count, nighttime_usage_min,
      social_media_min, activity_pattern_score
    ) VALUES (
      @user_id, @screen_time_min, @app_usage_json, @unlock_count, @nighttime_usage_min,
      @social_media_min, @activity_pattern_score
    )`
  ).run({
    user_id: userId,
    screen_time_min: payload.screenTimeMin ?? 0,
    app_usage_json: payload.appUsageJson || "{}",
    unlock_count: payload.unlockCount ?? 0,
    nighttime_usage_min: payload.nighttimeUsageMin ?? 0,
    social_media_min: payload.socialMediaMin ?? 0,
    activity_pattern_score: payload.activityPatternScore ?? 0
  });
}

export function insertWearableSignal(userId, payload) {
  db.prepare(
    `INSERT INTO wearable_signals (
      user_id, heart_rate, hrv, sleep_duration_hours, sleep_quality_score,
      step_count, activity_intensity, stress_indicator
    ) VALUES (
      @user_id, @heart_rate, @hrv, @sleep_duration_hours, @sleep_quality_score,
      @step_count, @activity_intensity, @stress_indicator
    )`
  ).run({
    user_id: userId,
    heart_rate: payload.heartRate ?? 0,
    hrv: payload.hrv ?? 0,
    sleep_duration_hours: payload.sleepDurationHours ?? 0,
    sleep_quality_score: payload.sleepQualityScore ?? 0,
    step_count: payload.stepCount ?? 0,
    activity_intensity: payload.activityIntensity ?? 0,
    stress_indicator: payload.stressIndicator ?? 0
  });
}

export function insertEnvironmentalSignal(userId, payload) {
  db.prepare(
    `INSERT INTO environmental_signals (
      user_id, noise_level_db, outdoor_minutes, location_changes, movement_pattern_score
    ) VALUES (
      @user_id, @noise_level_db, @outdoor_minutes, @location_changes, @movement_pattern_score
    )`
  ).run({
    user_id: userId,
    noise_level_db: payload.noiseLevelDb ?? 0,
    outdoor_minutes: payload.outdoorMinutes ?? 0,
    location_changes: payload.locationChanges ?? 0,
    movement_pattern_score: payload.movementPatternScore ?? 0
  });
}

export function insertVoiceConversation(userId, payload) {
  db.prepare(
    `INSERT INTO voice_conversations (
      user_id, transcript, emotional_tone_score, stress_marker_score,
      conversation_frequency, source
    ) VALUES (
      @user_id, @transcript, @emotional_tone_score, @stress_marker_score,
      @conversation_frequency, @source
    )`
  ).run({
    user_id: userId,
    transcript: payload.transcript || "",
    emotional_tone_score: payload.emotionalToneScore ?? 0,
    stress_marker_score: payload.stressMarkerScore ?? 0,
    conversation_frequency: payload.conversationFrequency ?? 1,
    source: payload.source || "chat"
  });
}

export function insertRiskScore(userId, risk) {
  db.prepare(
    `INSERT INTO risk_scores (
      user_id, burnout_risk, academic_stress_risk, digital_addiction_risk,
      sleep_disruption_risk, social_isolation_risk, overall_risk, explanation, model_version
    ) VALUES (
      @user_id, @burnout_risk, @academic_stress_risk, @digital_addiction_risk,
      @sleep_disruption_risk, @social_isolation_risk, @overall_risk, @explanation, @model_version
    )`
  ).run({
    user_id: userId,
    burnout_risk: risk.burnoutRisk,
    academic_stress_risk: risk.academicStressRisk,
    digital_addiction_risk: risk.digitalAddictionRisk,
    sleep_disruption_risk: risk.sleepDisruptionRisk,
    social_isolation_risk: risk.socialIsolationRisk,
    overall_risk: risk.overallRisk,
    explanation: risk.explanation,
    model_version: "v1.0.0"
  });
}

export function insertIntervention(userId, intervention) {
  db.prepare(
    `INSERT INTO interventions (user_id, kind, title, description, severity, status, action_url)
     VALUES (@user_id, @kind, @title, @description, @severity, @status, @action_url)`
  ).run({
    user_id: userId,
    kind: intervention.kind,
    title: intervention.title,
    description: intervention.description,
    severity: intervention.severity || "medium",
    status: intervention.status || "suggested",
    action_url: intervention.actionUrl || null
  });
}

export function getLatestSignals(userId) {
  const smartphone = db
    .prepare(
      `SELECT screen_time_min, unlock_count, nighttime_usage_min, social_media_min
       FROM smartphone_signals WHERE user_id = ? ORDER BY captured_at DESC LIMIT 1`
    )
    .get(userId);

  const wearable = db
    .prepare(
      `SELECT heart_rate, hrv, sleep_duration_hours, step_count, stress_indicator
       FROM wearable_signals WHERE user_id = ? ORDER BY captured_at DESC LIMIT 1`
    )
    .get(userId);

  const environment = db
    .prepare(
      `SELECT outdoor_minutes, location_changes
       FROM environmental_signals WHERE user_id = ? ORDER BY captured_at DESC LIMIT 1`
    )
    .get(userId);

  const voice = db
    .prepare(
      `SELECT stress_marker_score, conversation_frequency
       FROM voice_conversations WHERE user_id = ? ORDER BY captured_at DESC LIMIT 1`
    )
    .get(userId);

  return {
    screenTimeMin: smartphone?.screen_time_min ?? 0,
    unlockCount: smartphone?.unlock_count ?? 0,
    nighttimeUsageMin: smartphone?.nighttime_usage_min ?? 0,
    socialMediaMin: smartphone?.social_media_min ?? 0,
    restingHeartRate: wearable?.heart_rate ?? 70,
    hrv: wearable?.hrv ?? 50,
    sleepHours: wearable?.sleep_duration_hours ?? 7,
    steps: wearable?.step_count ?? 7000,
    outdoorMinutes: environment?.outdoor_minutes ?? 30,
    locationChanges: environment?.location_changes ?? 4,
    voiceStressMarker: voice?.stress_marker_score ?? 35,
    conversationFrequency: voice?.conversation_frequency ?? 2
  };
}

export function getLatestRisk(userId) {
  return db
    .prepare(
      `SELECT burnout_risk, academic_stress_risk, digital_addiction_risk,
              sleep_disruption_risk, social_isolation_risk, overall_risk,
              explanation, created_at
       FROM risk_scores WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(userId);
}

export function getUser(userId) {
  return db
    .prepare(
      `SELECT user_id, full_name, email, housing_type, prior_counseling
       FROM users WHERE user_id = ?`
    )
    .get(userId);
}

export function getRecentInterventions(userId, limit = 6) {
  return db
    .prepare(
      `SELECT kind, title, description, severity, status, delivered_at
       FROM interventions
       WHERE user_id = ?
       ORDER BY delivered_at DESC
       LIMIT ?`
    )
    .all(userId, limit);
}

export function getSchemaOverview() {
  const tables = db
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type='table' AND name NOT LIKE 'sqlite_%'
       ORDER BY name`
    )
    .all();

  return tables.map((table) => {
    const columns = db.prepare(`PRAGMA table_info(${table.name})`).all();
    return {
      table: table.name,
      columns: columns.map((col) => ({
        name: col.name,
        type: col.type,
        notNull: Boolean(col.notnull),
        isPrimaryKey: Boolean(col.pk)
      }))
    };
  });
}

export function getActiveSubscription(userId) {
  return db
    .prepare(
      `SELECT tier, source, counseling_sessions_limit, active, created_at
       FROM subscriptions
       WHERE user_id = ? AND active = 1
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(userId);
}

export function getRecentSignalsHistory(userId, limit = 7) {
  const smartphone = db
    .prepare(
      `SELECT screen_time_min, nighttime_usage_min, social_media_min, unlock_count, captured_at
       FROM smartphone_signals
       WHERE user_id = ?
       ORDER BY captured_at DESC
       LIMIT ?`
    )
    .all(userId, limit)
    .reverse();

  const wearable = db
    .prepare(
      `SELECT sleep_duration_hours, hrv, heart_rate, step_count, captured_at
       FROM wearable_signals
       WHERE user_id = ?
       ORDER BY captured_at DESC
       LIMIT ?`
    )
    .all(userId, limit)
    .reverse();

  const risk = db
    .prepare(
      `SELECT overall_risk, burnout_risk, academic_stress_risk, created_at
       FROM risk_scores
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, limit)
    .reverse();

  return {
    smartphone,
    wearable,
    risk
  };
}

export function getVoiceConversationStats(userId, lookbackCount = 20) {
  const rows = db
    .prepare(
      `SELECT stress_marker_score, emotional_tone_score, conversation_frequency, captured_at
       FROM voice_conversations
       WHERE user_id = ?
       ORDER BY captured_at DESC
       LIMIT ?`
    )
    .all(userId, lookbackCount);

  if (!rows.length) {
    return {
      count: 0,
      avgStressMarker: 0,
      avgEmotionalTone: 0,
      avgConversationFrequency: 0,
      latestCapturedAt: null
    };
  }

  const totals = rows.reduce(
    (acc, row) => {
      acc.stress += row.stress_marker_score ?? 0;
      acc.tone += row.emotional_tone_score ?? 0;
      acc.frequency += row.conversation_frequency ?? 0;
      return acc;
    },
    { stress: 0, tone: 0, frequency: 0 }
  );

  return {
    count: rows.length,
    avgStressMarker: totals.stress / rows.length,
    avgEmotionalTone: totals.tone / rows.length,
    avgConversationFrequency: totals.frequency / rows.length,
    latestCapturedAt: rows[0].captured_at
  };
}

// ============================================================================
// Device Integration Functions
// ============================================================================

export function setDeviceIntegration(userId, provider, accessToken, refreshToken = null, expiresAt = null, scope = null) {
  db.prepare(
    `INSERT INTO device_integrations (user_id, provider, access_token, refresh_token, token_expires_at, scope, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')
     ON CONFLICT(user_id, provider) DO UPDATE SET
       access_token = excluded.access_token,
       refresh_token = excluded.refresh_token,
       token_expires_at = excluded.token_expires_at,
       scope = excluded.scope,
       sync_status = 'pending',
       updated_at = CURRENT_TIMESTAMP`
  ).run(userId, provider, accessToken, refreshToken, expiresAt, scope);
}

export function getDeviceIntegrations(userId) {
  return db
    .prepare(
      `SELECT integration_id, provider, access_token, refresh_token, token_expires_at, scope, last_synced_at, sync_status, error_message
       FROM device_integrations
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId);
}

export function getDeviceIntegration(userId, provider) {
  return db
    .prepare(
      `SELECT integration_id, provider, access_token, refresh_token, token_expires_at, scope, last_synced_at, sync_status, error_message
       FROM device_integrations
       WHERE user_id = ? AND provider = ?`
    )
    .get(userId, provider);
}

export function updateDeviceSyncStatus(integrationId, syncStatus, errorMessage = null, lastSyncedAt = null) {
  db.prepare(
    `UPDATE device_integrations
     SET sync_status = ?, error_message = ?, last_synced_at = COALESCE(?, last_synced_at), updated_at = CURRENT_TIMESTAMP
     WHERE integration_id = ?`
  ).run(syncStatus, errorMessage, lastSyncedAt || null, integrationId);
}

// ============================================================================
// Behavior Log Functions
// ============================================================================

export function insertBehaviorLog(userId, behaviorType, category, value = 0, contextJson = null, severityScore = 0, detectedAddictions = null, source = 'manual') {
  db.prepare(
    `INSERT INTO behavior_logs (user_id, behavior_type, category, value, context_json, severity_score, detected_addiction_markers, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, behaviorType, category, value, contextJson, severityScore, detectedAddictions, source);
}

export function getBehaviorLogs(userId, behaviorType = null, hoursBack = 24) {
  const query = `SELECT behavior_id, behavior_type, category, value, context_json, detected_addiction_markers, severity_score, source, captured_at
                 FROM behavior_logs
                 WHERE user_id = ? AND captured_at > datetime('now', '-' || ? || ' hours')
                 ${behaviorType ? 'AND behavior_type = ?' : ''}
                 ORDER BY captured_at DESC`;

  const params = [userId, hoursBack];
  if (behaviorType) params.push(behaviorType);

  return db.prepare(query).all(...params);
}

export function getBehaviorInsights(userId, days = 7) {
  const endDate = new Date().toISOString().split('T')[0];
  const startDate = new Date(Date.now() - days * 24 * 3600 * 1000).toISOString().split('T')[0];

  const sociaMediaLogs = db
    .prepare(
      `SELECT SUM(value) as total_minutes, COUNT(*) as count
       FROM behavior_logs
       WHERE user_id = ? AND behavior_type = 'social_media' AND captured_at BETWEEN ? AND ?`
    )
    .get(userId, startDate, endDate);

  const gamingLogs = db
    .prepare(
      `SELECT SUM(value) as total_minutes, COUNT(*) as count
       FROM behavior_logs
       WHERE user_id = ? AND behavior_type = 'gaming' AND captured_at BETWEEN ? AND ?`
    )
    .get(userId, startDate, endDate);

  const caffeineLogs = db
    .prepare(
      `SELECT SUM(value) as total_servings, COUNT(*) as count
       FROM behavior_logs
       WHERE user_id = ? AND behavior_type = 'caffeine' AND captured_at BETWEEN ? AND ?`
    )
    .get(userId, startDate, endDate);

  const procrastinationLogs = db
    .prepare(
      `SELECT COUNT(*) as events, SUM(value) as total_minutes
       FROM behavior_logs
       WHERE user_id = ? AND behavior_type = 'procrastination' AND captured_at BETWEEN ? AND ?`
    )
    .get(userId, startDate, endDate);

  const relationshipLogs = db
    .prepare(
      `SELECT COUNT(*) as interactions
       FROM behavior_logs
       WHERE user_id = ? AND behavior_type = 'relationship' AND captured_at BETWEEN ? AND ?`
    )
    .get(userId, startDate, endDate);

  // Calculate addiction score (0-1)
  const socialScore = Math.min(1, ((sociaMediaLogs?.total_minutes ?? 0) / 840) * 0.3);
  const gamingScore = Math.min(1, ((gamingLogs?.total_minutes ?? 0) / 420) * 0.3);
  const caffeineScore = Math.min(1, ((caffeineLogs?.total_servings ?? 0) / 14) * 0.2);
  const procrastinationScore = Math.min(1, ((procrastinationLogs?.events ?? 0) / 5) * 0.2);

  const addictionScore = socialScore + gamingScore + caffeineScore + procrastinationScore;

  return {
    socialMediaMinutes: sociaMediaLogs?.total_minutes ?? 0,
    socialMediaCount: sociaMediaLogs?.count ?? 0,
    gamingMinutes: gamingLogs?.total_minutes ?? 0,
    gamingCount: gamingLogs?.count ?? 0,
    caffeineServings: caffeineLogs?.total_servings ?? 0,
    caffeineCount: caffeineLogs?.count ?? 0,
    procrastinationEvents: procrastinationLogs?.events ?? 0,
    procrastinationMinutes: procrastinationLogs?.total_minutes ?? 0,
    relationshipInteractions: relationshipLogs?.interactions ?? 0,
    addictionScore: Math.round(addictionScore * 100) / 100,
    period: `${startDate} to ${endDate}`
  };
}

// ============================================================================
// Calendar Event Functions
// ============================================================================

export function insertCalendarEvent(userId, title, description = null, eventType = null, startTime, endTime, source = 'google_calendar', externalEventId = null) {
  db.prepare(
    `INSERT INTO calendar_events (user_id, external_event_id, title, description, event_type, start_time, end_time, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, externalEventId, title, description, eventType, startTime, endTime, source);
}

export function getCalendarEvents(userId, startTime = null, endTime = null, limit = 30) {
  let query = `SELECT event_id, title, description, event_type, start_time, end_time, stress_correlation, mood_before, mood_after, productivity_impact, source, synced_at
               FROM calendar_events
               WHERE user_id = ?`;
  const params = [userId];

  if (startTime && endTime) {
    query += ` AND start_time >= ? AND end_time <= ?`;
    params.push(startTime, endTime);
  }

  query += ` ORDER BY start_time DESC LIMIT ?`;
  params.push(limit);

  return db.prepare(query).all(...params);
}

export function updateCalendarEventMood(eventId, moodBefore = null, moodAfter = null, stressCorrelation = null) {
  db.prepare(
    `UPDATE calendar_events
     SET mood_before = COALESCE(?, mood_before), mood_after = COALESCE(?, mood_after), stress_correlation = COALESCE(?, stress_correlation)
     WHERE event_id = ?`
  ).run(moodBefore, moodAfter, stressCorrelation, eventId);
}

export function getCalendarStressAnalysis(userId, days = 7) {
  const events = db
    .prepare(
      `SELECT event_type, AVG(stress_correlation) as avg_stress, COUNT(*) as count
       FROM calendar_events
       WHERE user_id = ? AND synced_at > datetime('now', '-' || ? || ' days')
       GROUP BY event_type
       ORDER BY avg_stress DESC`
    )
    .all(userId, days);

  return {
    highStressEventTypes: events.filter((e) => e.avg_stress > 0.6),
    moderateStressEventTypes: events.filter((e) => e.avg_stress > 0.3 && e.avg_stress <= 0.6),
    allEventTypes: events,
    period: `Last ${days} days`
  };
}

// ============================================================================
// Behavior Aggregation Functions
// ============================================================================

export function updateBehaviorAggregation(userId, aggregationDate) {
  const insights = getBehaviorInsights(userId, 1);
  const currentAgg = db
    .prepare(
      `SELECT aggregation_id FROM behavior_aggregations WHERE user_id = ? AND aggregation_date = ?`
    )
    .get(userId, aggregationDate);

  if (currentAgg) {
    db.prepare(
      `UPDATE behavior_aggregations
       SET social_media_minutes = ?, social_media_count = ?, gaming_minutes = ?, gaming_count = ?,
           caffeine_servings = ?, procrastination_events = ?, procrastination_minutes = ?,
           relationship_interactions = ?, addiction_score = ?
       WHERE aggregation_id = ?`
    ).run(
      insights.socialMediaMinutes,
      insights.socialMediaCount,
      insights.gamingMinutes,
      insights.gamingCount,
      insights.caffeineServings,
      insights.procrastinationEvents,
      insights.procrastinationMinutes,
      insights.relationshipInteractions,
      insights.addictionScore,
      currentAgg.aggregation_id
    );
  } else {
    db.prepare(
      `INSERT INTO behavior_aggregations (user_id, aggregation_date, social_media_minutes, social_media_count, gaming_minutes, gaming_count, caffeine_servings, procrastination_events, procrastination_minutes, relationship_interactions, addiction_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      aggregationDate,
      insights.socialMediaMinutes,
      insights.socialMediaCount,
      insights.gamingMinutes,
      insights.gamingCount,
      insights.caffeineServings,
      insights.procrastinationEvents,
      insights.procrastinationMinutes,
      insights.relationshipInteractions,
      insights.addictionScore
    );
  }
}

export function getBehaviorAggregations(userId, days = 30) {
  return db
    .prepare(
      `SELECT aggregation_date, social_media_minutes, gaming_minutes, caffeine_servings,
              procrastination_events, procrastination_minutes, relationship_interactions, addiction_score
       FROM behavior_aggregations
       WHERE user_id = ? AND aggregation_date >= date('now', '-' || ? || ' days')
       ORDER BY aggregation_date DESC`
    )
    .all(userId, days);
}
