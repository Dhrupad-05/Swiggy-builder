import type { MetadataRoute } from "next";
// Private student prototype. Keep crawlers out of all routes, including
// invite links, checkout, API routes and account pages.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
