// Site-wide values. Set IROF_BASE_URL to serve from a different path, e.g. `/` on a custom domain.
const repoUrl = 'https://github.com/fossunited/irof';

export default {
  title: 'India Runs on FOSS',
  description: 'A directory of Indian organisations that run on free and open source software.',
  baseUrl: process.env.IROF_BASE_URL ?? '/irof/',
  origin: process.env.IROF_ORIGIN ?? 'https://fossunited.github.io',
  dataDir: process.env.IROF_DATA ?? 'data',
  repoUrl,
  issueForm: `${repoUrl}/issues/new?template=add-org.yml`,
  nav: [
    { title: 'Home', path: '/' },
    { title: 'Organisations', path: '/orgs/' },
    { title: 'Software', path: '/software/' },
    { title: 'About', path: '/about/' },
    { title: 'Submit', path: '/submit/' },
  ],
};
