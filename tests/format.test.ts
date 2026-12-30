import { describe, expect, it } from 'vitest';
import type { UndoRecord, UndoSession } from '../src/core/types';
import { describeFailures } from '../src/renderer/format';

const sweep = (...records: Array<[path: string, status: UndoRecord['status']]>): UndoSession => ({
  sessionId: 's',
  rootDir: 'C:\\Users\\me\\Desktop',
  isSandbox: false,
  executedAt: '',
  createdDirs: [],
  records: records.map(([sourcePath, status]) => ({ actionId: 'a', kind: 'sort', sourcePath, status }))
});
const BUDGET = 'C:\\Users\\me\\Desktop\\Budget.xlsx';

describe('files a sweep could not move', () => {
  it('says nothing when everything moved', () => {
    expect(describeFailures(sweep([BUDGET, 'moved']), true)).toBe('');
  });

  it('names the file, and on Windows says what usually causes it', () => {
    const session = sweep([BUDGET, 'failed'], ['C:\\Users\\me\\Desktop\\a.txt', 'moved']);
    expect(describeFailures(session, true)).toBe(
      '“Budget.xlsx” couldn’t be moved. If it’s open in another app, close it and sweep again.'
    );
    expect(describeFailures(session, false)).toBe('“Budget.xlsx” couldn’t be moved.');
  });
});
