import routing from "../functions-legacy-router/route.cjs";
const { LEGACY_HOSTS, APP_PATHS, redirectFor, keepLegacyAsset } = routing;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!LEGACY_HOSTS.has(url.hostname) || (!APP_PATHS.has(url.pathname) && keepLegacyAsset(url.pathname))) {
      const asset = await env.ASSETS.fetch(request);
      if (!/^\/quest\/lake(?:\/(?:index\.html)?)?$/.test(url.pathname)) return asset;
      // Revalidate the entry page before loading its versioned scripts.
      const response = new Response(asset.body, asset);
      response.headers.set("Cache-Control", "no-cache");
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      return response;
    }
    const { status, location } = redirectFor(url);
    return new Response(null, {
      status,
      headers: { Location: location, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  },
};
