import process from "node:process";

const CRISIS_PATTERNS = [
  /suicide/i,
  /kill myself/i,
  /self harm/i,
  /hurt myself/i,
  /end my life/i,
  /i want to die/i
];

function hasCrisisContent(message = "") {
  return CRISIS_PATTERNS.some((pattern) => pattern.test(message));
}

function fallbackWellnessReply(message, context) {
  const normalized = message.toLowerCase();

  if (/exam|deadline|assignment|project|test/.test(normalized)) {
    return `That sounds like a heavy academic load right now. Let's make this manageable: pick one 25-minute priority block, then take a 5-minute breathing break. Based on your latest sleep (${context.sleepHours.toFixed(
      1
    )}h), protect your wind-down tonight so tomorrow feels easier.`;
  }

  if (/anxious|panic|overwhelm|stressed/.test(normalized)) {
    return "You're not alone in feeling this. Try this sequence now: unclench your jaw, drop your shoulders, and do a slow 4-second inhale + 6-second exhale for 2 minutes. If you'd like, I can guide a short grounding prompt next.";
  }

  if (/lonely|alone|isolated/.test(normalized)) {
    return "Thank you for sharing that — loneliness can feel really heavy. A low-pressure next step could be a 10-minute outdoor walk and one text to someone you trust. Small social reconnection often helps faster than waiting for motivation.";
  }

  return "Thank you for checking in. I’m here with you. Based on your current signals, a short reset (breathing or 10-minute walk) would likely help right now. If you want, tell me what feels hardest at this moment and we’ll break it down together.";
}

export async function generateWellnessReply({ message, userContext }) {

  if (hasCrisisContent(message)) {
    console.log("[LLM] Escalation: crisis pattern detected");
    return {
      escalation: true,
      riskLevel: "critical",
      reply:
        "I’m really glad you reached out. You deserve immediate human support right now. Please contact local emergency services or a trusted crisis helpline immediately. If possible, also reach out to someone physically near you and let them know you need urgent support.",
      suggestedActions: ["Call emergency services", "Contact crisis helpline", "Notify trusted person"]
    };
  }

  // Use Groq config from .env

  const apiKey = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY;
  const baseUrl = process.env.GROQ_BASE_URL || process.env.OPENAI_BASE_URL || "https://api.groq.com/openai/v1";
  const model = process.env.LLM_MODEL || "llama-3-8b-8192";
  const isGroqKey = !!process.env.GROQ_API_KEY && apiKey === process.env.GROQ_API_KEY;

  if (!apiKey || apiKey.includes("your_openai_compatible_api_key_here")) {
    console.log("[LLM] Fallback: No valid API key found");
    return {
      escalation: false,
      riskLevel: userContext.overallRisk >= 0.72 ? "high" : "moderate",
      reply: fallbackWellnessReply(message, userContext),
      provider: "fallback"
    };
  }

  try {
    console.log(`[LLM] Using provider: ${isGroqKey ? "groq" : "openai"}, model: ${model}`);
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 400,
        messages: [
          {
            role: "system",
            content:
              "You are a mental wellness AI copilot for students. Be empathetic, practical, and non-judgmental. Do not provide diagnosis. Use concise coaching, grounding steps, and healthy routines. If user hints self-harm, strongly advise immediate human help and emergency resources."
          },
          {
            role: "system",
            content: `Current user context: overall_risk=${Math.round(
              userContext.overallRisk * 100
            )}%, sleep=${userContext.sleepHours.toFixed(1)}h, screen_time=${Math.round(
              userContext.screenTimeMin
            )}m, steps=${Math.round(userContext.steps)}`
          },
          {
            role: "user",
            content: message
          }
        ]
      })
    });


    if (!response.ok) {
      const text = await response.text();
      console.error(`[LLM] API error: ${response.status} ${text}`);
      throw new Error(`LLM call failed: ${response.status}`);
    }

    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();

    const provider = isGroqKey ? "groq" : "openai";
    console.log(`[LLM] Success: provider=${provider}`);
    return {
      escalation: false,
      riskLevel: userContext.overallRisk >= 0.72 ? "high" : "moderate",
      reply: reply || fallbackWellnessReply(message, userContext),
      provider
    };
  } catch (error) {
    console.error("[LLM] Generation error:", error);
    return {
      escalation: false,
      riskLevel: userContext.overallRisk >= 0.72 ? "high" : "moderate",
      reply: fallbackWellnessReply(message, userContext),
      provider: "fallback-error"
    };
  }
}
