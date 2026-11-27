import site from './src/_data/site.js';

// The `url` filter in templates adds pathPrefix, so every link follows the one base URL setting.
export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });
  return { dir: { input: 'src', output: '_site' }, pathPrefix: site.baseUrl };
}
