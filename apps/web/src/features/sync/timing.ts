// Provider timestamps rounded to milliseconds can slightly exceed decoded media.
// Apply only at metadata validation and terminal completion, never during playback.
export const MEDIA_ENDPOINT_TOLERANCE_SECONDS = 0.001;

export function exceedsMediaEndpoint(endpoint: number, mediaTime: number) {
  // Include floating-point precision so the exact 1 ms boundary is inclusive.
  const precision =
    Number.EPSILON * Math.max(1, Math.abs(mediaTime), Math.abs(endpoint));
  return endpoint - mediaTime > MEDIA_ENDPOINT_TOLERANCE_SECONDS + precision;
}
