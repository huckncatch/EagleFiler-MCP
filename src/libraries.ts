import os from 'os';
import path from 'path';

const HOME = os.homedir();
const BASE = path.join(HOME, 'EagleFiler');

export const KNOWN_LIBRARIES: Record<string, string> = {
  main:        path.join(BASE, 'main', 'main.eflibrary'),
};

export function resolveLibrary(name: string): string {
  if (KNOWN_LIBRARIES[name]) return KNOWN_LIBRARIES[name];
  if (name.startsWith('/')) return name;
  if (name.startsWith('~/')) return path.join(HOME, name.slice(2));
  throw new Error(`Unknown library: "${name}". Use a known short name or an absolute path.`);
}
