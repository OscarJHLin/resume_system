import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_EXPORT_FILENAME,
  rememberExportFilename,
  resolveSuggestedExportName,
} from './features/workbench/exportFilename.js';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('export filename memory', () => {
  it('defaults to a neutral name without personal hardcoding', () => {
    const storage = new MemoryStorage();
    assert.equal(resolveSuggestedExportName('r1', storage), DEFAULT_EXPORT_FILENAME);
    assert.equal(DEFAULT_EXPORT_FILENAME, '简历.docx');
  });

  it('remembers the last saved name per resume', () => {
    const storage = new MemoryStorage();
    rememberExportFilename('r1', '投递-前端.docx', storage);
    rememberExportFilename('r2', '另一份.docx', storage);
    assert.equal(resolveSuggestedExportName('r1', storage), '投递-前端.docx');
    assert.equal(resolveSuggestedExportName('r2', storage), '另一份.docx');
    assert.equal(resolveSuggestedExportName('r3', storage), DEFAULT_EXPORT_FILENAME);
  });

  it('normalizes remembered names to .docx', () => {
    const storage = new MemoryStorage();
    rememberExportFilename('r1', '自定义名', storage);
    assert.equal(resolveSuggestedExportName('r1', storage), '自定义名.docx');
  });
});
