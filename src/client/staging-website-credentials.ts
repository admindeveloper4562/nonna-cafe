/** Only the private staging website needs to retain its HTTP Basic gate on public reads. */
export function stagingWebsiteReadCredentials(): RequestCredentials {
  if (typeof document === "undefined" || typeof location === "undefined") return "omit";
  const previewHost = /^(?:staging|[a-f0-9]{8})-nonna\.admin-developer4562\.workers\.dev$/;
  if (location.protocol !== "https:" || location.port || !previewHost.test(location.hostname)) return "omit";
  return document.querySelector('meta[name="nonna-staging-website"][content="read-only"]') ? "same-origin" : "omit";
}
