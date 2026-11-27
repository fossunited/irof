// Site-wide values. Set IROF_BASE_URL to serve from a different path, e.g. `/` on a custom domain.
export default {
  title: 'India Runs on FOSS',
  description: 'A directory of Indian organisations that run on free and open source software.',
  baseUrl: process.env.IROF_BASE_URL ?? '/irof/',
  dataDir: process.env.IROF_DATA ?? 'data',
  nav: [
    { title: 'Home', path: '/' },
    { title: 'Organisations', path: '/orgs/' },
    { title: 'Software', path: '/software/' },
  ],
};
