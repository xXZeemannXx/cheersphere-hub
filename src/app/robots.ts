import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "Google-Calendar-Importer",
        allow: ["/api/coaches/*/calendar.ics", "/api/coaches/"],
      },
      {
        userAgent: "*",
        allow: ["/", "/api/coaches/*/calendar.ics"],
        disallow: ["/api/", "/dashboard", "/importer", "/account", "/booking/"],
      },
    ],
    sitemap: "https://www.cheersphere.net/sitemap.xml",
  };
}
