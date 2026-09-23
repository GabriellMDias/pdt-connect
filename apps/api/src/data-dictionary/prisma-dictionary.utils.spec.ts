import { isSensitiveDictionaryField } from './prisma-dictionary.utils';

describe('dictionary sensitive metadata', () => {
  it.each(['DbScriptRun', 'CodeJobRun'])('protects raw %s logs by default', (model) => {
    expect(isSensitiveDictionaryField(model, 'log')).toBe(true);
  });

  it.each(['password', 'smtp_password', 'accessToken', 'api_key', 'connection_string'])('never opts credential %s into lookups', (field) => {
    expect(isSensitiveDictionaryField('Configuration', field, { sensitive: false })).toBe(true);
  });

  it('keeps ordinary business fields available and respects explicit schema sensitivity', () => {
    expect(isSensitiveDictionaryField('Store', 'storeName')).toBe(false);
    expect(isSensitiveDictionaryField('Store', 'storeName', { sensitive: true })).toBe(true);
    expect(isSensitiveDictionaryField('DbScriptRun', 'log', { sensitive: false })).toBe(false);
  });
});
