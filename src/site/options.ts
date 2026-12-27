/** Deployment-specific values belong in this vault's plugin settings only. */
export interface SiteOptions {
  previewUrl?: string;
  birthTime?: number;
}

export function siteOptions(data: unknown): SiteOptions {
  const options: SiteOptions = {};
  if (!data || typeof data !== "object") return options;
  if ("sitePreviewUrl" in data && typeof data.sitePreviewUrl === "string") {
    try {
      const url = new URL(data.sitePreviewUrl);
      if (
        (url.protocol === "https:" || url.protocol === "http:") &&
        !url.username &&
        !url.password
      ) {
        options.previewUrl = url.href;
      }
    } catch {
      // Keep the editor usable with a missing or invalid private endpoint.
    }
  }
  if ("siteBirthDate" in data && typeof data.siteBirthDate === "string") {
    const date = data.siteBirthDate;
    const time = Date.parse(date);
    if (
      Number.isFinite(time) &&
      time <= Date.now() &&
      new Date(time).toISOString().slice(0, 10) === date
    ) {
      options.birthTime = time;
    }
  }
  return options;
}
