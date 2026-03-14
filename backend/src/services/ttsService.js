import process from "node:process";

export async function synthesizeGoogleTTS({ text, voiceName }) {
  const apiKey = process.env.GOOGLE_TTS_API_KEY;
  const selectedVoice = voiceName || process.env.GOOGLE_TTS_VOICE || "en-US-Neural2-F";

  if (!text || !text.trim()) {
    return {
      provider: "none",
      fallback: true,
      message: "Text is required for speech synthesis."
    };
  }

  if (!apiKey || apiKey.includes("your_google_tts_api_key_here")) {
    return {
      provider: "browser-speech-synthesis",
      fallback: true,
      message:
        "Google TTS key not configured. Falling back to browser speech synthesis. Add GOOGLE_TTS_API_KEY in .env to use Google Cloud free-tier quota."
    };
  }

  try {
    const response = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { text },
          voice: {
            languageCode: selectedVoice.split("-").slice(0, 2).join("-") || "en-US",
            name: selectedVoice
          },
          audioConfig: {
            audioEncoding: "MP3",
            speakingRate: 1,
            pitch: 0
          }
        })
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google TTS failed: ${response.status} ${errorText}`);
    }

    const data = await response.json();

    return {
      provider: "google-cloud-tts",
      fallback: false,
      audioContent: data.audioContent,
      voiceName: selectedVoice
    };
  } catch (error) {
    return {
      provider: "browser-speech-synthesis",
      fallback: true,
      message: `Google TTS unavailable. Using browser voice. ${error.message}`
    };
  }
}
