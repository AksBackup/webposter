/**
 * Pluggable AI video generators. Each provider implements the same two calls:
 *   start(prompt) -> job id,  poll(jobId) -> { done, videoUrl }
 * The worker polls open jobs, downloads the finished video, uploads it to the Drive Library folder and
 * adds it to the library, where it follows the normal pipeline.
 *
 * Implemented: Veo (through the Gemini API, one GEMINI_API_KEY covers it).
 * Stubs: Runway, Kling, custom. Fill in from each vendor's API docs when you have a key.
 */
export interface AiVideoProvider {
  id: "veo" | "runway" | "kling" | "custom";
  label: string;
  enabled(): boolean;
  start(prompt: string, opts?: { aspect?: "9:16" | "16:9" }): Promise<{ jobId: string }>;
  poll(jobId: string): Promise<{ done: boolean; videoUrl?: string; headers?: Record<string, string>; error?: string }>;
}

const GEMINI = "https://generativelanguage.googleapis.com/v1beta";

const veo: AiVideoProvider = {
  id: "veo",
  label: "Google Veo (Gemini API)",
  enabled: () => Boolean(process.env.GEMINI_API_KEY),
  async start(prompt, opts) {
    const model = process.env.VEO_MODEL ?? "veo-3.0-generate-001";   // check ai.google.dev/gemini-api/docs/video for current model ids
    const res = await fetch(`${GEMINI}/models/${model}:predictLongRunning`, {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ instances: [{ prompt }], parameters: { aspectRatio: opts?.aspect ?? "9:16" } }),
    });
    const b: any = await res.json().catch(() => ({}));
    if (!res.ok || !b.name) throw new Error(`Veo start failed: ${b.error?.message ?? res.status}`);
    return { jobId: b.name };
  },
  async poll(jobId) {
    const res = await fetch(`${GEMINI}/${jobId}`, { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! } });
    const b: any = await res.json().catch(() => ({}));
    if (!res.ok) return { done: true, error: b.error?.message ?? `poll failed (${res.status})` };
    if (!b.done) return { done: false };
    if (b.error) return { done: true, error: b.error.message };
    const uri = b.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
    if (!uri) return { done: true, error: b.response?.generateVideoResponse?.raiMediaFilteredReasons?.[0] ?? "no video returned (possibly blocked by safety filters)" };
    return { done: true, videoUrl: uri, headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! } };
  },
};

const todo = (id: "runway" | "kling" | "custom", label: string, envKey: string): AiVideoProvider => ({
  id, label,
  enabled: () => false,   // flip to Boolean(process.env[envKey]) once the adapter below is written
  async start() { throw new Error(`${label} adapter not written yet (needs ${envKey})`); },
  async poll() { throw new Error(`${label} adapter not written yet`); },
});

export const aiProviders: AiVideoProvider[] = [
  veo,
  todo("runway", "Runway", "RUNWAY_API_KEY"),
  todo("kling", "Kling", "KLING_API_KEY"),
  todo("custom", "Custom provider", "CUSTOM_AI_KEY"),
];
