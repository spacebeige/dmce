import process from "node:process";
import {
  getDeviceIntegration,
  setDeviceIntegration,
  updateDeviceSyncStatus,
  insertSmartphoneSignal,
  insertWearableSignal,
  insertBehaviorLog,
  insertCalendarEvent,
  getCalendarEvents,
  updateBehaviorAggregation
} from "../db.js";

// ============================================================================
// Google Fit API Integration
// ============================================================================

export async function syncGoogleFitData(userId) {
  const integration = getDeviceIntegration(userId, "google_fit");
  if (!integration || !integration.access_token) {
    throw new Error("Google Fit integration not configured");
  }

  try {
    const now = Date.now();
    const oneWeekAgo = now - 7 * 24 * 3600 * 1000;

    // Fetch step count
    const stepsResponse = await fetch("https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${integration.access_token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        aggregateBy: [
          {
            dataTypeName: "com.google.step_count.delta"
          }
        ],
        bucketByTime: { durationMillis: 86400000 },
        startTimeMillis: oneWeekAgo,
        endTimeMillis: now
      })
    });

    if (!stepsResponse.ok) {
      throw new Error(`Google Fit API error: ${stepsResponse.status}`);
    }

    const stepsData = await stepsResponse.json();
    const latestSteps = stepsData.bucket[stepsData.bucket.length - 1]?.dataset[0]?.point[0]?.value[0]?.intVal ?? 0;

    // Fetch heart rate
    const hrResponse = await fetch("https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${integration.access_token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        aggregateBy: [
          {
            dataTypeName: "com.google.heart_rate.bpm"
          }
        ],
        bucketByTime: { durationMillis: 86400000 },
        startTimeMillis: oneWeekAgo,
        endTimeMillis: now
      })
    });

    if (hrResponse.ok) {
      const hrData = await hrResponse.json();
      const latestHR = hrData.bucket[hrData.bucket.length - 1]?.dataset[0]?.point[0]?.value[0]?.fpVal ?? 0;

      // Store wearable signal
      insertWearableSignal(userId, {
        heartRate: latestHR,
        hrv: 0,
        sleepDurationHours: 0,
        sleepQualityScore: 0,
        stepCount: latestSteps,
        activityIntensity: 0.5,
        stressIndicator: 0
      });
    }

    updateDeviceSyncStatus(integration.integration_id, "success", null, new Date().toISOString());
    return { success: true, stepsCount: latestSteps };
  } catch (error) {
    updateDeviceSyncStatus(integration.integration_id, "failed", error.message);
    throw error;
  }
}

// ============================================================================
// Fitbit API Integration
// ============================================================================

export async function syncFitbitData(userId) {
  const integration = getDeviceIntegration(userId, "fitbit");
  if (!integration || !integration.access_token) {
    throw new Error("Fitbit integration not configured");
  }

  try {
    const baseUrl = "https://api.fitbit.com/1/user/-";

    // Fetch today's data
    const todayResponse = await fetch(`${baseUrl}/activities/date/today.json`, {
      headers: {
        Authorization: `Bearer ${integration.access_token}`
      }
    });

    if (!todayResponse.ok) {
      throw new Error(`Fitbit API error: ${todayResponse.status}`);
    }

    const todayData = await todayResponse.json();
    const summary = todayData.summary || {};

    // Fetch sleep data
    const sleepResponse = await fetch(`${baseUrl}/sleep/date/today.json`, {
      headers: {
        Authorization: `Bearer ${integration.access_token}`
      }
    });

    let sleepHours = 0;
    if (sleepResponse.ok) {
      const sleepData = await sleepResponse.json();
      sleepHours = (sleepData.sleep?.[0]?.duration ?? 0) / 3600000;
    }

    // Fetch heart rate variability
    const hrvResponse = await fetch(`${baseUrl}/activities/heart/date/today/1d.json`, {
      headers: {
        Authorization: `Bearer ${integration.access_token}`
      }
    });

    let hrv = 0;
    if (hrvResponse.ok) {
      const hrvData = await hrvResponse.json();
      hrv = hrvData["activities-heart"]?.[0]?.value?.restingHeartRate ?? 0;
    }

    // Store wearable signal
    insertWearableSignal(userId, {
      heartRate: summary.restingHeartRate ?? 70,
      hrv: hrv,
      sleepDurationHours: sleepHours,
      sleepQualityScore: 75,
      stepCount: summary.steps ?? 0,
      activityIntensity: (summary.activeMinutes ?? 0) / 60,
      stressIndicator: 0
    });

    // Store smartphone signal (Fitbit sometimes provides screen time via connected devices)
    insertSmartphoneSignal(userId, {
      screenTimeMin: 0,
      appUsageJson: JSON.stringify({}),
      unlockCount: 0,
      nighttimeUsageMin: 0,
      socialMediaMin: 0,
      activityPatternScore: (summary.steps ?? 0) / 10000
    });

    updateDeviceSyncStatus(integration.integration_id, "success", null, new Date().toISOString());
    return { success: true, steps: summary.steps, heartRate: summary.restingHeartRate };
  } catch (error) {
    updateDeviceSyncStatus(integration.integration_id, "failed", error.message);
    throw error;
  }
}

// ============================================================================
// Google Calendar API Integration
// ============================================================================

export async function syncGoogleCalendarData(userId) {
  const integration = getDeviceIntegration(userId, "google_calendar");
  if (!integration || !integration.access_token) {
    throw new Error("Google Calendar integration not configured");
  }

  try {
    const now = new Date();
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000);

    const eventsResponse = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?` +
        `timeMin=${oneMonthAgo.toISOString()}&` +
        `timeMax=${now.toISOString()}&` +
        `maxResults=50&` +
        `orderBy=startTime&` +
        `singleEvents=true`,
      {
        headers: {
          Authorization: `Bearer ${integration.access_token}`
        }
      }
    );

    if (!eventsResponse.ok) {
      throw new Error(`Google Calendar API error: ${eventsResponse.status}`);
    }

    const eventsData = await eventsResponse.json();
    const events = eventsData.items || [];

    // Store calendar events and detect patterns
    for (const event of events) {
      const eventType = event.description?.includes("exam") ? "exam" : 
                        event.summary?.toLowerCase().includes("meeting") ? "meeting" :
                        event.summary?.toLowerCase().includes("deadline") ? "deadline" : "other";

      insertCalendarEvent(userId, event.summary, event.description, eventType, event.start.dateTime, event.end.dateTime, "google_calendar", event.id);

      // Detect procrastination pattern: multiple deadline events close together
      if (eventType === "deadline") {
        insertBehaviorLog(userId, "procrastination", "deadline_clustering", 1, JSON.stringify(event), 0, "deadline_pattern", "calendar");
      }
    }

    updateDeviceSyncStatus(integration.integration_id, "success", null, new Date().toISOString());
    return { success: true, eventsCount: events.length };
  } catch (error) {
    updateDeviceSyncStatus(integration.integration_id, "failed", error.message);
    throw error;
  }
}

// ============================================================================
// Synthetic Data Generation (for testing without real API keys)
// ============================================================================

export function generateSyntheticPhoneData(userId) {
  const now = new Date();
  // Add more randomness and outlier patterns
  const screenTime = Math.floor(Math.random() * 350) + Math.floor(Math.random() * 150); // 0-500 min
  const socialMedia = Math.floor(screenTime * (0.2 + Math.random() * 0.6)); // 20-80% of screen time
  const nighttime = Math.floor(Math.random() * 180) + Math.floor(Math.random() * 60); // 0-240 min
  const unlockCount = Math.floor(Math.random() * 120) + Math.floor(Math.random() * 80); // 0-200
  const learning = Math.floor(screenTime * (0.1 + Math.random() * 0.4));
  const productivity = Math.floor(screenTime * (0.05 + Math.random() * 0.3));
  const other = Math.floor(screenTime * (0.05 + Math.random() * 0.2));
  const activityPatternScore = Math.random() * (Math.random() > 0.5 ? 1 : 0.5);

  insertSmartphoneSignal(userId, {
    screenTimeMin: screenTime,
    appUsageJson: JSON.stringify({
      social: socialMedia,
      learning,
      productivity,
      other
    }),
    unlockCount,
    nighttimeUsageMin: nighttime,
    socialMediaMin: socialMedia,
    activityPatternScore
  });

  // Log social media behavior with random spikes
  if (socialMedia > 180 || Math.random() > 0.7) {
    insertBehaviorLog(userId, "social_media", "usage", socialMedia, null, Math.min(1, socialMedia / 300), "excessive_usage");
  }

  return { screenTime, socialMedia, nighttime, unlockCount };
}

export function generateSyntheticWearableData(userId) {
  // Add more randomness and outlier patterns
  const sleepHours = Math.random() * 5 + Math.random() * 4; // 0-9 hours
  const steps = Math.floor(Math.random() * 12000) + Math.floor(Math.random() * 4000); // 0-16000 steps
  const heartRate = Math.floor(Math.random() * 50) + Math.floor(Math.random() * 60); // 0-110 bpm
  const hrv = Math.floor(Math.random() * 80) + Math.floor(Math.random() * 30); // 0-110
  const sleepQualityScore = Math.floor(Math.random() * 60) + Math.floor(Math.random() * 40); // 0-100
  const activityIntensity = steps / (8000 + Math.random() * 8000);
  const stressIndicator = Math.random() * (Math.random() > 0.5 ? 1 : 0.5);

  insertWearableSignal(userId, {
    heartRate,
    hrv,
    sleepDurationHours: sleepHours,
    sleepQualityScore,
    stepCount: steps,
    activityIntensity,
    stressIndicator
  });

  // Log behavior: randomize sleep disruption
  if (sleepHours < 5.5 || Math.random() > 0.6) {
    insertBehaviorLog(userId, "sleep_disruption", "insufficient_sleep", sleepHours, null, Math.random() * 0.9);
  }

  return { sleepHours, steps, heartRate, hrv, sleepQualityScore };
}

export function generateSyntheticBehaviorData(userId) {
  // Add more randomness and outlier patterns
  const behaviors = [
    { type: "social_media", category: ["instagram", "whatsapp", "tiktok", "facebook"][Math.floor(Math.random() * 4)], value: Math.floor(Math.random() * 120) + Math.floor(Math.random() * 80) },
    { type: "gaming", category: ["mobile_games", "console_games", "pc_games"][Math.floor(Math.random() * 3)], value: Math.floor(Math.random() * 180) + Math.floor(Math.random() * 60) },
    { type: "caffeine", category: ["coffee", "tea", "energy_drink"][Math.floor(Math.random() * 3)], value: Math.floor(Math.random() * 6) },
    { type: "procrastination", category: ["assignment_delay", "meeting_delay", "project_delay"][Math.floor(Math.random() * 3)], value: Math.floor(Math.random() * 360) }
  ];

  for (const behavior of behaviors) {
    insertBehaviorLog(userId, behavior.type, behavior.category, behavior.value, null, Math.random() * 0.9);
  }

  // Update daily aggregation
  const today = new Date().toISOString().split("T")[0];
  updateBehaviorAggregation(userId, today);

  return behaviors;
}

export function generateSyntheticCalendarData(userId) {
  // Add more randomness and outlier patterns
  const eventTypes = ["exam", "deadline", "meeting", "workshop", "therapy", "sports", "social"];
  const events = Array.from({ length: Math.floor(Math.random() * 6) + 3 }, () => {
    const type = eventTypes[Math.floor(Math.random() * eventTypes.length)];
    return {
      title: `${type.charAt(0).toUpperCase() + type.slice(1)} Event ${Math.floor(Math.random() * 100)}`,
      type,
      daysFromNow: Math.floor(Math.random() * 30)
    };
  });

  for (const event of events) {
    const startTime = new Date();
    startTime.setDate(startTime.getDate() + event.daysFromNow);
    startTime.setHours(Math.floor(Math.random() * 12) + 8);

    const endTime = new Date(startTime);
    endTime.setHours(endTime.getHours() + Math.floor(Math.random() * 3) + 1);

    insertCalendarEvent(userId, event.title, null, event.type, startTime.toISOString(), endTime.toISOString(), "synthetic");
  }

  return events;
}

// ============================================================================
// Full Device Sync Orchestration
// ============================================================================

export async function syncAllDevices(userId) {
  const results = {
    googleFit: null,
    fitbit: null,
    googleCalendar: null,
    synthetic: {
      phone: generateSyntheticPhoneData(userId),
      wearable: generateSyntheticWearableData(userId),
      behavior: generateSyntheticBehaviorData(userId),
      calendar: generateSyntheticCalendarData(userId)
    }
  };

  // Try real integrations
  try {
    results.googleFit = await syncGoogleFitData(userId);
  } catch (e) {
    console.log(`Google Fit sync failed: ${e.message}`);
  }

  try {
    results.fitbit = await syncFitbitData(userId);
  } catch (e) {
    console.log(`Fitbit sync failed: ${e.message}`);
  }

  try {
    results.googleCalendar = await syncGoogleCalendarData(userId);
  } catch (e) {
    console.log(`Google Calendar sync failed: ${e.message}`);
  }

  return results;
}

// ============================================================================
// OAuth Helper Functions
// ============================================================================

export function generateGoogleOAuthUrl(clientId, redirectUri, scopes) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: scopes.join(" "),
    access_type: "offline",
    prompt: "consent"
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function generateFitbitOAuthUrl(clientId, redirectUri, scopes) {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope: scopes.join(" "),
    prompt: "login"
  });

  return `https://www.fitbit.com/oauth2/authorize?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(code, clientId, clientSecret, redirectUri) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    }).toString()
  });

  if (!response.ok) {
    throw new Error(`OAuth token exchange failed: ${response.status}`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    scope: data.scope
  };
}

export async function exchangeFitbitAuthCode(code, clientId, clientSecret, redirectUri) {
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch("https://api.fitbit.com/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri
    }).toString()
  });

  if (!response.ok) {
    throw new Error(`Fitbit OAuth token exchange failed: ${response.status}`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    scope: data.scope
  };
}
