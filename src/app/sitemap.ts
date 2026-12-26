import type { MetadataRoute } from 'next';
import { STYLE_PAGES, stylePath } from '../data/stylePages';
import { SITE_URL } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/editing-styles', ...STYLE_PAGES.map((s) => stylePath(s.id)), '/pricing', '/help', '/privacy', '/terms'].map((path) => ({ url: `${SITE_URL}${path}` }));
}
