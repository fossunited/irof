// The checked, joined data every template reads as `irof`.
import { loadAll, derive } from '../../lib/data.js';

export default async () => derive(await loadAll('data'));
