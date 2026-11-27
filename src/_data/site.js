// Site-wide values. Set IROF_BASE_URL to serve from a different path, e.g. `/` on a custom domain.
const repoUrl = 'https://github.com/fossunited/irof';

export default {
  title: 'India Runs on FOSS',
  description: 'A growing directory of Indian organisations that build, teach, report and run on free and open source software, and say so publicly.',
  baseUrl: process.env.IROF_BASE_URL ?? '/irof/',
  origin: process.env.IROF_ORIGIN ?? 'https://fossunited.github.io',
  dataDir: process.env.IROF_DATA ?? 'data',
  repoUrl,
  issueForm: `${repoUrl}/issues/new?template=add-org.yml`,
  nav: [
    { title: 'Home', path: '/' },
    { title: 'Directory', path: '/orgs/' },
    { title: 'Software', path: '/software/' },
    { title: 'About', path: '/about/' },
    { title: 'Submit your /stack', path: '/submit/' },
  ],
};
