import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// robots.txt für w0nder.Market: alles erlauben, interne/private Bereiche sperren.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/account", "/api", "/login", "/register", "/success"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
