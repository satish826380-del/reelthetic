import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/site';

/** Private pages say noindex themselves, which search engines can only read if they may open them. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/oauth/'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
