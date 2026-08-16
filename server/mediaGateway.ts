export type MediaStreamStatus = "idle" | "connecting" | "live" | "error";

export type MediaStreamResponse = {
  id: string;
  status: MediaStreamStatus;
  startedAt: number | null;
  updatedAt: number;
  error: string | null;
  manifestUrl: string | null;
};

function mediaConfig() {
  const baseUrl = process.env.MEDIA_SERVER_URL?.replace(/\/$/, "");
  const apiKey = process.env.MEDIA_SERVER_API_KEY;
  if (!baseUrl || !apiKey) throw new Error("Media server is not configured");
  return { baseUrl, apiKey };
}

export function isMediaServerConfigured() {
  return Boolean(process.env.MEDIA_SERVER_URL?.trim() && process.env.MEDIA_SERVER_API_KEY?.trim());
}

async function mediaRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const { baseUrl, apiKey } = mediaConfig();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", ...init?.headers },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Media server request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export async function verifyMediaServerCredentials() {
  try {
    const result = await mediaRequest<MediaStreamResponse>("/v1/streams/credential-probe");
    return { valid: result.status === "idle", reason: result.status === "idle" ? null : "Unexpected media-server response" };
  } catch (error) {
    return { valid: false, reason: error instanceof Error ? error.message : "Media server verification failed" };
  }
}

export async function startMediaStream(input: { id: string; sourceUrl: string; playbackToken: string }) {
  return mediaRequest<MediaStreamResponse>("/v1/streams", { method: "POST", body: JSON.stringify(input) });
}

export async function getMediaStream(id: string) {
  return mediaRequest<MediaStreamResponse>(`/v1/streams/${encodeURIComponent(id)}`);
}

export async function stopMediaStream(id: string) {
  return mediaRequest<MediaStreamResponse>(`/v1/streams/${encodeURIComponent(id)}`, { method: "DELETE" });
}
