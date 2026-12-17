# EagleFiler MCP Server

A [Model Context Protocol](https://modelcontextprotocol.io) server that gives AI assistants (Claude, etc.) full read/write access to [EagleFiler](https://c-command.com/eaglefiler/) libraries on macOS.

## Requirements

- macOS (uses AppleScript + `osascript`)
- [EagleFiler](https://c-command.com/eaglefiler/) installed and licensed
- Node.js 18+

## Installation

```bash
npm install
npm run build
```

Register in Claude Code:

```bash
claude mcp add --scope user eaglefiler -- node /path/to/eaglefiler-mcp/dist/index.js
```

Or in Claude Desktop (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "eaglefiler": {
      "command": "node",
      "args": ["/path/to/eaglefiler-mcp/dist/index.js"]
    }
  }
}
```

## Configuration

The server reads its library map from `~/.config/eaglefiler-mcp/libraries.json`. Set `EAGLEFILER_LIBRARIES` to read another file. The server reads the file on each call, so an edit needs no rebuild or restart.

```json
{
  "libraries": {
    "docs": "~/EagleFiler/docs/docs.eflibrary",
    "archive": "/Volumes/Data/EagleFiler/archive/archive.eflibrary"
  },
  "quickenLinkLibraries": ["docs"]
}
```

- `libraries` maps a short name to the path of its `.eflibrary` file. A path can start with `~/`.
- `quickenLinkLibraries` lists the libraries that `find_quicken_links` searches by default. Without it, the tool searches every library in `libraries`.

Without the file, the map is empty. All tools accept a short name from the map (`"docs"`) or an absolute or `~/` path to the `.eflibrary` file.

## Tools

### Libraries

| Tool | Description |
| ---- | ----------- |
| `list_libraries` | List all known libraries and which are currently open |
| `open_library` | Open a library by short name or path |

### Records

| Tool | Description |
| ---- | ----------- |
| `list_records` | List records in a library root or folder, with pagination |
| `get_record` | Get full details of a record by GUID (metadata, tags, note, file path, URL) |
| `get_record_text` | Get the text of a record's file (PDF, text, RTF, HTML, web archive, e-mail) as EagleFiler extracts it; returns at most `max_chars` (default 20000) from `offset` |
| `search` | Full-text search of the whole library; supports EagleFiler query syntax including `tag:tagname`. Runs in the background when EagleFiler's Always Search All Records is on; otherwise brings EagleFiler to the front and selects the library's Records source |
| `search_by_tags` | Find records matching ALL specified tags (AND semantics) |
| `find_quicken_links` | Find the records whose notes hold each of a list of Quicken link tokens (`QTX006381`), in one call; returns each record's note text. Searches the config's `quickenLinkLibraries` by default and keeps EagleFiler in the background |

### Metadata

| Tool | Description |
| ---- | ----------- |
| `set_tags` | Replace a record's tag set (provide the complete desired list) |
| `set_note` | Write a plain-text note on a record; replaces the whole note |
| `append_note` | Add text to the end of a record's note on a new line; keeps the note and its formatting |
| `flag_record` | Flag or unflag a record |
| `set_label` | Set label colour (0=none 1=grey 2=green 3=purple 4=blue 5=yellow 6=red 7=orange) |
| `mark_read` | Mark a record as read or unread |
| `rename_record` | Set a record's title and/or filename; a blank title links the title to the filename |
| `list_tags` | List a library's tags with live record counts, most used first; marks built-in tags |
| `tag_records` | Add and/or remove tags on many records at once; matches existing tags without regard to case |
| `rename_tag` | Rename a tag; refuses a name that already exists (merge with `tag_records`) |

### Import & Structure

| Tool | Description |
| ---- | ----------- |
| `import_url` | Import a URL as bookmark, HTML, PDF, plain text, or web archive |
| `import_text` | Create a new `.txt` record with provided content |
| `import_file` | Import local files, with optional tags and note; moves the file by default (`delete_source: false` copies) |
| `add_folder` | Create a new folder in a library |
| `move_record` | Move a record to a different folder within the same library |
| `move_to_library` | Move a record to another library: imports a copy with its metadata, checks the checksum, trashes the original. The copy gets a new GUID, so the result returns the old and new `x-eaglefiler://` links |
| `trash_record` | Move a record to the library trash (recoverable from EagleFiler) |

### Import formats

`import_url` accepts: `bookmark` | `html` | `pdf` | `pdf_single_page` | `plain_text` | `webarchive` (default: `webarchive`)

## Architecture

```text
src/
  index.ts          # MCP server entry point, tool dispatch
  libraries.ts      # reads the library map, resolveLibrary()
  dispatcher.ts     # runs osascript with a named script + argv
  tools/
    libraries.ts    # list_libraries, open_library
    records.ts      # list_records, get_record, get_record_text, search,
                    # search_by_tags, find_quicken_links
    metadata.ts     # set_tags, set_note, append_note, flag_record, set_label, mark_read,
                    # rename_record, list_tags, tag_records, rename_tag
    import.ts       # import_url, import_text, import_file, add_folder, move_record,
                    # move_to_library, trash_record
scripts/
  *.applescript     # one script per tool, called by dispatcher via osascript
```

Each tool is implemented as an AppleScript that receives arguments via `argv` and returns a JSON string:

```json
{ "ok": true, "data": { ... } }
{ "ok": false, "error": "description" }
```

### AppleScript / ASObjC notes

All scripts use `use framework "Foundation"` for JSON serialisation via `NSJSONSerialization`. A key implementation detail: inside an `on run argv` handler, `POSIX path of (file of lib)` fails with error -1700 when called inside a `tell application "EagleFiler"` block. The fix used throughout is to collect `file of lib` alias objects inside the tell block, then call `POSIX path of f` and all Foundation methods outside the tell block.

## Development

```bash
npm run build       # compile TypeScript → dist/
npm test            # run Vitest unit tests
npm run test:watch  # watch mode
```

Scripts can be tested directly:

```bash
# List records from a library
osascript scripts/list_records.applescript \
  '/path/to/docs.eflibrary' '' 10 0

# Search
osascript scripts/search.applescript \
  '/path/to/docs.eflibrary' 'tag:receipt' 10 0

# List libraries (pass known libraries as JSON)
osascript scripts/list_libraries.applescript \
  '{"docs":"/path/to/docs.eflibrary"}'
```

## License

MIT
