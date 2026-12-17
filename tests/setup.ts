import path from 'path';
import { fileURLToPath } from 'url';

// Point every test at the fixture map, never at the real one on this Mac.
process.env.EAGLEFILER_LIBRARIES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'libraries.json');
