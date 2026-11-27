import site from './src/_data/site.js';

// The `url` filter adds pathPrefix, so every link follows the one base URL setting. Markdown pages use it too, as Nunjucks runs inside them.
export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });
  return { dir: { input: 'src', output: '_site' }, pathPrefix: site.baseUrl, markdownTemplateEngine: 'njk' };
}
