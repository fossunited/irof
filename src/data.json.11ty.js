// The public data contract: listed records as written, never read back by the build.
export default class {
  data() {
    return { permalink: 'data.json', eleventyExcludeFromCollections: true };
  }

  render({ irof }) {
    return JSON.stringify(irof.published, null, 2);
  }
}
