import { z } from 'zod';
import { run } from '../dispatcher.js';
import { resolveLibrary, loadConfig } from '../libraries.js';

const ListRecordsInput = z.object({
  library: z.string(),
  folder_guid: z.string().optional().default(''),
  limit: z.number().int().min(1).max(1000).optional().default(100),
  offset: z.number().int().min(0).optional().default(0),
});

const GetRecordInput = z.object({
  library: z.string(),
  guid: z.string(),
});

const GetRecordTextInput = z.object({
  library: z.string(),
  guid: z.string(),
  max_chars: z.number().int().min(1).max(100000).optional().default(20000),
  offset: z.number().int().min(0).optional().default(0),
});

const SearchInput = z.object({
  library: z.string(),
  query: z.string(),
  limit: z.number().int().min(1).max(1000).optional().default(100),
  offset: z.number().int().min(0).optional().default(0),
});

const SearchByTagsInput = z.object({
  library: z.string(),
  tags: z.array(z.string()).min(1),
  limit: z.number().int().min(1).max(1000).optional().default(100),
  offset: z.number().int().min(0).optional().default(0),
});

const FindQuickenLinksInput = z.object({
  tokens: z.array(z.string().regex(/^QTX\d{6,}$/, 'Token must be QTX and a zero-padded id, such as QTX006381')).min(1).max(1000),
  libraries: z.array(z.string()).min(1).optional(),
});

type NotedRecord = { guid: string; title: string; note_text: string };

function defaultQuickenLinkLibraries(): string[] {
  const { libraries, quickenLinkLibraries } = loadConfig();
  if (quickenLinkLibraries.length > 0) return quickenLinkLibraries;
  const names = Object.keys(libraries);
  if (names.length === 0) {
    throw new Error('No libraries given, and the library config names none. Pass libraries.');
  }
  return names;
}

export async function handleFindQuickenLinks(args: unknown) {
  const { tokens, libraries: given } = FindQuickenLinksInput.parse(args);
  const libraries = given ?? defaultQuickenLinkLibraries();
  const uniqueTokens = [...new Set(tokens)];
  const paths = libraries.map((library) => resolveLibrary(library));

  const noted: Array<NotedRecord & { library: string }> = [];
  for (let i = 0; i < libraries.length; i++) {
    const data = (await run('find_quicken_links', [paths[i]])) as { records: NotedRecord[] };
    for (const rec of data.records) noted.push({ library: libraries[i], ...rec });
  }

  const results = uniqueTokens.map((token) => {
    const pattern = new RegExp(`\\b${token}\\b`);
    return { token, records: noted.filter((rec) => pattern.test(rec.note_text)) };
  });
  return { results };
}

export async function handleListRecords(args: unknown) {
  const { library, folder_guid, limit, offset } = ListRecordsInput.parse(args);
  return run('list_records', [resolveLibrary(library), folder_guid, String(limit), String(offset)]);
}

export async function handleGetRecord(args: unknown) {
  const { library, guid } = GetRecordInput.parse(args);
  return run('get_record', [resolveLibrary(library), guid]);
}

export async function handleGetRecordText(args: unknown) {
  const { library, guid, max_chars, offset } = GetRecordTextInput.parse(args);
  return run('get_record_text', [resolveLibrary(library), guid, String(max_chars), String(offset)]);
}

export async function handleSearch(args: unknown) {
  const { library, query, limit, offset } = SearchInput.parse(args);
  return run('search', [resolveLibrary(library), query, String(limit), String(offset)]);
}

export async function handleSearchByTags(args: unknown) {
  const { library, tags, limit, offset } = SearchByTagsInput.parse(args);
  return run('search_by_tags', [resolveLibrary(library), JSON.stringify(tags), String(limit), String(offset)]);
}

export const recordTools = [
  {
    name: 'list_records',
    description:
      'List records in the root of a library or in a specific folder. Returns records[] and total count. Use offset to page when total > records.length.',
    inputSchema: {
      type: 'object',
      properties: {
        library: { type: 'string', description: 'Short library name or full path' },
        folder_guid: { type: 'string', description: 'GUID of folder to list (omit for root)' },
        limit: { type: 'integer', default: 100, minimum: 1, maximum: 1000, description: 'Max records to return (1–1000)' },
        offset: { type: 'integer', default: 0, minimum: 0, description: 'Number of records to skip' },
      },
      required: ['library'],
    },
  },
  {
    name: 'get_record',
    description:
      'Get full details of a single record by GUID: metadata, tags, note text, file path, source URL.',
    inputSchema: {
      type: 'object',
      properties: {
        library: { type: 'string', description: 'Short library name or full path' },
        guid: { type: 'string', description: 'Record GUID' },
      },
      required: ['library', 'guid'],
    },
  },
  {
    name: 'get_record_text',
    description:
      'Get the text contents of a record\'s file, as EagleFiler extracts it for its index (PDF, plain and rich text, HTML, web archive, e-mail). Returns at most max_chars characters from offset: { guid, text, offset, total_length, truncated }. When truncated is true, call again with offset + text length to read on. A file with no text (an image, a scanned PDF without OCR) returns empty text. Folders are refused.',
    inputSchema: {
      type: 'object',
      properties: {
        library: { type: 'string', description: 'Short library name or full path' },
        guid: { type: 'string', description: 'Record GUID' },
        max_chars: { type: 'integer', default: 20000, minimum: 1, maximum: 100000, description: 'Max characters to return (1–100000)' },
        offset: { type: 'integer', default: 0, minimum: 0, description: 'Number of characters to skip' },
      },
      required: ['library', 'guid'],
    },
  },
  {
    name: 'search',
    description:
      'Full-text search of the whole library. Supports EagleFiler query syntax including tag:tagname. Runs in the background when EagleFiler\'s Always Search All Records setting is on; otherwise brings EagleFiler to the front and selects the Records source in the library window. Returns records[] and total.',
    inputSchema: {
      type: 'object',
      properties: {
        library: { type: 'string', description: 'Short library name or full path' },
        query: { type: 'string', description: 'Search query. Supports tag:tagname syntax.' },
        limit: { type: 'integer', default: 100, minimum: 1, maximum: 1000, description: 'Max records to return (1–1000)' },
        offset: { type: 'integer', default: 0, minimum: 0, description: 'Number of records to skip' },
      },
      required: ['library', 'query'],
    },
  },
  {
    name: 'find_quicken_links',
    description:
      'Find the records linked to Quicken transactions, for many tokens in one call. A token is QTX and the Quicken search_transactions id padded to 6 digits (QTX006381); it matches as a whole word in record notes. Reads notes directly, so EagleFiler stays in the background. Trashed records are left out. Returns results[] in token order: { token, records[] }, each record with library, guid, title and note_text; records is empty when no note has the token.',
    inputSchema: {
      type: 'object',
      properties: {
        tokens: { type: 'array', items: { type: 'string', pattern: '^QTX\\d{6,}$' }, minItems: 1, maxItems: 1000, description: 'Quicken link tokens, such as QTX006381' },
        libraries: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'Short library names or full paths to search (default: quickenLinkLibraries in the library config, else every known library)' },
      },
      required: ['tokens'],
    },
  },
  {
    name: 'search_by_tags',
    description:
      'Find records that have ALL of the specified tags (AND semantics). Uses AppleScript tag access directly. Returns records[] and total.',
    inputSchema: {
      type: 'object',
      properties: {
        library: { type: 'string', description: 'Short library name or full path' },
        tags: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'Tags to match (all required — AND semantics)' },
        limit: { type: 'integer', default: 100, minimum: 1, maximum: 1000, description: 'Max records to return (1–1000)' },
        offset: { type: 'integer', default: 0, minimum: 0, description: 'Number of records to skip' },
      },
      required: ['library', 'tags'],
    },
  },
];
