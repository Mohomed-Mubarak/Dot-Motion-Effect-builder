import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SITE_');
  const origin = new URL(env.SITE_ORIGIN || 'https://dotmotion-studio-preview-1209.shadycaper256.chatgpt.site');
  if (origin.protocol !== 'https:') throw new Error('SITE_ORIGIN must use HTTPS');
  const home = origin.origin + '/';
  const indexable = env.SITE_INDEXABLE === 'true';
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + home + '</loc></url></urlset>\n';
  const robots = indexable
    ? 'User-agent: *\nAllow: /\nSitemap: ' + home + 'sitemap.xml\n'
    : 'User-agent: *\nDisallow: /\n';

  return { plugins: [{
    name: 'site-metadata',
    transformIndexHtml(html) {
      return html.replaceAll('__SITE_HOME__', home)
        .replaceAll('__ROBOTS__', indexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow');
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries({ 'robots.txt': robots, 'sitemap.xml': sitemap })) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  }] };
});
