import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/dispatcher.js', () => ({ run: vi.fn() }));

import * as dispatcher from '../../src/dispatcher.js';
import {
  handleListRecords,
  handleGetRecord,
  handleSearch,
  handleSearchByTags,
  handleFindQuickenLinks,
  recordTools,
} from '../../src/tools/records.js';

const mockRun = vi.mocked(dispatcher.run);
beforeEach(() => vi.clearAllMocks());

const fakeData = { records: [], total: 0 };

describe('handleListRecords', () => {
  it('passes library path, empty folder_guid, default limit/offset', async () => {
    mockRun.mockResolvedValue(fakeData);
    await handleListRecords({ library: 'main' });
    expect(mockRun).toHaveBeenCalledWith('list_records', [
      expect.stringContaining('main.eflibrary'),
      '',
      '100',
      '0',
    ]);
  });

  it('passes folder_guid when provided', async () => {
    mockRun.mockResolvedValue(fakeData);
    await handleListRecords({ library: 'main', folder_guid: 'abc', limit: 10, offset: 20 });
    expect(mockRun).toHaveBeenCalledWith('list_records', [
      expect.any(String),
      'abc',
      '10',
      '20',
    ]);
  });

  it('rejects unknown library', async () => {
    await expect(handleListRecords({ library: 'nope' })).rejects.toThrow('Unknown library');
  });
});

describe('handleGetRecord', () => {
  it('passes library path and guid', async () => {
    mockRun.mockResolvedValue({});
    await handleGetRecord({ library: 'main', guid: 'test-guid' });
    expect(mockRun).toHaveBeenCalledWith('get_record', [
      expect.stringContaining('main.eflibrary'),
      'test-guid',
    ]);
  });

  it('rejects missing guid', async () => {
    await expect(handleGetRecord({ library: 'main' })).rejects.toThrow();
  });
});

describe('handleSearch', () => {
  it('passes query and defaults', async () => {
    mockRun.mockResolvedValue(fakeData);
    await handleSearch({ library: 'main', query: 'taxes' });
    expect(mockRun).toHaveBeenCalledWith('search', [
      expect.any(String),
      'taxes',
      '100',
      '0',
    ]);
  });
});

describe('handleSearchByTags', () => {
  it('passes JSON-encoded tags', async () => {
    mockRun.mockResolvedValue(fakeData);
    await handleSearchByTags({ library: 'main', tags: ['2024', 'receipt'] });
    expect(mockRun).toHaveBeenCalledWith('search_by_tags', [
      expect.any(String),
      '["2024","receipt"]',
      '100',
      '0',
    ]);
  });

  it('rejects empty tags array', async () => {
    await expect(handleSearchByTags({ library: 'main', tags: [] })).rejects.toThrow();
  });
});

describe('handleFindQuickenLinks', () => {
  const dentist = {
    guid: 'g1',
    title: 'Dentist Receipt 2025-08-20',
    note_text: 'Quicken QTX006381: 2025-08-21 · Visa · Example Dental · -185.00',
  };
  const twoCharges = {
    guid: 'g2',
    title: 'Receipt 2026-02-09',
    note_text: 'Order 1234\nQuicken QTX008557: 2026-02-10 · Visa · Shop · -10.00\nQuicken QTX0085570: 2026-02-11 · Visa · Shop · -5.00',
  };
  const roof = {
    guid: 'g3',
    title: 'Roof Repair Invoice',
    note_text: 'Quicken QTX006381: 2025-08-21 · Visa · Example Dental · -185.00',
  };

  it('reads main and archive by default and matches tokens across both', async () => {
    mockRun
      .mockResolvedValueOnce({ records: [dentist, twoCharges] })
      .mockResolvedValueOnce({ records: [roof] });
    const result = await handleFindQuickenLinks({ tokens: ['QTX006381', 'QTX008557'] });
    expect(mockRun).toHaveBeenCalledTimes(2);
    expect(mockRun).toHaveBeenNthCalledWith(1, 'find_quicken_links', [expect.stringContaining('main.eflibrary')]);
    expect(mockRun).toHaveBeenNthCalledWith(2, 'find_quicken_links', [expect.stringContaining('archive.eflibrary')]);
    expect(result).toEqual({
      results: [
        {
          token: 'QTX006381',
          records: [
            { library: 'main', ...dentist },
            { library: 'archive', ...roof },
          ],
        },
        { token: 'QTX008557', records: [{ library: 'main', ...twoCharges }] },
      ],
    });
  });

  it('matches whole tokens only', async () => {
    mockRun.mockResolvedValue({ records: [twoCharges] });
    const result = await handleFindQuickenLinks({ tokens: ['QTX008557', 'QTX0085570', 'QTX000855'], libraries: ['main'] });
    expect(result).toEqual({
      results: [
        { token: 'QTX008557', records: [{ library: 'main', ...twoCharges }] },
        { token: 'QTX0085570', records: [{ library: 'main', ...twoCharges }] },
        { token: 'QTX000855', records: [] },
      ],
    });
  });

  it('returns each token once, in input order, with empty records when unmatched', async () => {
    mockRun.mockResolvedValue({ records: [] });
    const result = await handleFindQuickenLinks({ tokens: ['QTX000002', 'QTX000001', 'QTX000002'], libraries: ['main'] });
    expect(result).toEqual({
      results: [
        { token: 'QTX000002', records: [] },
        { token: 'QTX000001', records: [] },
      ],
    });
  });

  it('rejects a bare id or an unpadded token', async () => {
    await expect(handleFindQuickenLinks({ tokens: ['6381'] })).rejects.toThrow();
    await expect(handleFindQuickenLinks({ tokens: ['QTX6381'] })).rejects.toThrow();
    expect(mockRun).not.toHaveBeenCalled();
  });

  it('rejects an empty token list', async () => {
    await expect(handleFindQuickenLinks({ tokens: [] })).rejects.toThrow();
  });

  it('rejects an unknown library before reading any notes', async () => {
    await expect(handleFindQuickenLinks({ tokens: ['QTX006381'], libraries: ['main', 'nope'] })).rejects.toThrow('Unknown library');
    expect(mockRun).not.toHaveBeenCalled();
  });
});

describe('recordTools', () => {
  it('exports five tools', () => {
    expect(recordTools).toHaveLength(5);
  });
});
