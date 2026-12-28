const load = (hash, stored = new Map(), study = '1.1') => {
  global.window = {
    location: { hash, search: `?StudyInstanceUIDs=${study}` },
    sessionStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  };
  let names;
  jest.isolateModules(() => {
    names = require('./seriesNames');
  });
  return names.getSeriesName;
};
const hashFor = names =>
  '#' + new URLSearchParams({ token: 't', seriesNames: JSON.stringify(names) });

describe('series names from the launch', () => {
  afterEach(() => {
    delete global.window;
  });

  it('reads the names and ignores series without one', () => {
    const name = load(hashFor({ '1.2.3': 'Arterial & portal' }));
    expect(name('1.2.3')).toBe('Arterial & portal');
    expect(name('9.9')).toBe('');
    expect(name('constructor')).toBe('');
    expect(name(undefined)).toBe('');
  });

  it('keeps the names over a reload, per study', () => {
    const stored = new Map();
    load(hashFor({ '1.2.3': 'Arterial' }), stored);
    expect(load('', stored)('1.2.3')).toBe('Arterial');
    expect(load('', stored, '2.2')('1.2.3')).toBe('');
    // A fresh launch without names clears the old ones.
    expect(load('#token=t', stored)('1.2.3')).toBe('');
  });

  it.each(['#token=t', '#seriesNames=oops', '#seriesNames=null', '#seriesNames=%5B1%5D'])(
    'has no names for %s',
    hash => expect(load(hash)('1.2.3')).toBe('')
  );
});
