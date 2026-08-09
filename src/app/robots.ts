import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  // Private, authenticated personal CRM — keep search engines out entirely.
  return {
    rules: {
      userAgent: '*',
      disallow: '/',
    },
  };
}
