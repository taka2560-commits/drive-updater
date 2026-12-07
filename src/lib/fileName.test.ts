import { describe, expect, it } from 'vitest';
import { validateFileName } from './fileName';

describe('validateFileName', () => {
  it('accepts ordinary names, including Japanese', () => {
    expect(validateFileName('報告書 v2.docx')).toBeNull();
  });
  it.each([
    ['', '名前を入力してください'],
    ['   ', '名前を入力してください'],
    ['..', '「.」「..」は使用できません'],
    ['a:b', '次の文字は使用できません: \\ / : * ? " < > |'],
    ['a\u0001b', '次の文字は使用できません: \\ / : * ? " < > |'],
    ['name.', '名前の末尾にピリオドや空白は使用できません'],
    ['name ', '名前の末尾にピリオドや空白は使用できません'],
    ['CON', 'Windows の予約名のため使用できません'],
    ['lpt1.txt', 'Windows の予約名のため使用できません'],
    ['x'.repeat(256), '名前が長すぎます'],
  ])('rejects %j', (name, msg) => {
    expect(validateFileName(name)).toBe(msg);
  });
});
