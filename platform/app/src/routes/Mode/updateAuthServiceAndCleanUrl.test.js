/**
 * A review page keeps several viewers open at once, one iframe per study. They
 * share the tab's sessionStorage, and each holds a token for its own study only.
 */
const origin = 'https://viewer.example';
const searchFor = study => `?StudyInstanceUIDs=${study}&dicomAccess=evaluation-admin`;

describe('viewer tokens with several studies open', () => {
  let stored;

  // Each iframe has its own window and its own copy of the module.
  const openFrame = study => {
    let frameModule;
    jest.isolateModules(() => {
      frameModule = require('./updateAuthServiceAndCleanUrl');
    });
    const search = searchFor(study);
    let authorization;
    const authService = {
      setServiceImplementation: ({ getAuthorizationHeader }) => {
        authorization = getAuthorizationHeader().Authorization;
      },
    };
    const inFrame = run => {
      global.window = {
        location: { origin, pathname: '/viewer', search },
        history: { replaceState: jest.fn() },
        sessionStorage: {
          getItem: key => stored.get(key) ?? null,
          setItem: (key, value) => stored.set(key, value),
        },
      };
      run();
      return authorization;
    };
    return {
      launch: token =>
        inFrame(() => frameModule.updateAuthServiceAndCleanUrl(token, { search }, authService)),
      // Later renders find no token in the URL and restore it instead.
      render: () => inFrame(() => frameModule.restoreStoredDicomAccessToken(authService)),
    };
  };

  beforeEach(() => {
    stored = new Map();
  });
  afterEach(() => {
    delete global.window;
  });

  it('keeps each study on its own token when another opens after it', () => {
    const first = openFrame('1.1');
    const second = openFrame('2.2');
    first.launch('token-1');
    second.launch('token-2');
    expect(first.render()).toBe('Bearer token-1');
    expect(second.render()).toBe('Bearer token-2');
  });

  it('restores the right token after a frame reloads', () => {
    openFrame('1.1').launch('token-1');
    openFrame('2.2').launch('token-2');
    expect(openFrame('1.1').render()).toBe('Bearer token-1');
  });

  it('uses the newest token of a relaunched study', () => {
    const frame = openFrame('1.1');
    frame.launch('old');
    frame.launch('new');
    expect(frame.render()).toBe('Bearer new');
  });
});
