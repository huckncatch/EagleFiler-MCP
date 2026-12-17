import fs from 'fs';
import os from 'os';
import path from 'path';

const HOME = os.homedir();

export const DEFAULT_CONFIG_PATH = path.join(HOME, '.config', 'eaglefiler-mcp', 'libraries.json');

export interface LibraryConfig {
  libraries: Record<string, string>;
  quickenLinkLibraries: string[];
}

export function configPath(): string {
  return process.env.EAGLEFILER_LIBRARIES || DEFAULT_CONFIG_PATH;
}

function expandHome(p: string): string {
  return p.startsWith('~/') ? path.join(HOME, p.slice(2)) : p;
}

// Read on every call, so an edit to the file needs no restart.
export function loadConfig(): LibraryConfig {
  const file = configPath();
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { libraries: {}, quickenLinkLibraries: [] };
    }
    throw err;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new Error(`Library config ${file} is not valid JSON: ${(err as Error).message}`);
  }
  const obj = (raw ?? {}) as { libraries?: unknown; quickenLinkLibraries?: unknown };

  const libraries: Record<string, string> = {};
  if (obj.libraries !== undefined) {
    if (typeof obj.libraries !== 'object' || obj.libraries === null || Array.isArray(obj.libraries)) {
      throw new Error(`Library config ${file}: "libraries" must map short names to paths`);
    }
    for (const [name, p] of Object.entries(obj.libraries)) {
      if (typeof p !== 'string') {
        throw new Error(`Library config ${file}: the path of "${name}" must be a string`);
      }
      libraries[name] = expandHome(p);
    }
  }

  let quickenLinkLibraries: string[] = [];
  if (obj.quickenLinkLibraries !== undefined) {
    if (!Array.isArray(obj.quickenLinkLibraries) || !obj.quickenLinkLibraries.every((n) => typeof n === 'string')) {
      throw new Error(`Library config ${file}: "quickenLinkLibraries" must be a list of names`);
    }
    quickenLinkLibraries = obj.quickenLinkLibraries;
  }

  return { libraries, quickenLinkLibraries };
}

export function knownLibraries(): Record<string, string> {
  return loadConfig().libraries;
}

export function resolveLibrary(name: string): string {
  const known = knownLibraries();
  if (Object.hasOwn(known, name)) return known[name];
  if (name.startsWith('/')) return name;
  if (name.startsWith('~/')) return expandHome(name);
  throw new Error(
    `Unknown library: "${name}". Use a short name from ${configPath()} or an absolute path.`
  );
}
