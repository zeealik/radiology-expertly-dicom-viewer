// Focused loading regressions run against the current Node runtime. Avoid the
// legacy browser/regenerator transform used by the upstream OHIF test suites.
module.exports = {
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@cornerstonejs/([^/]+)/(.*)$': '<rootDir>/node_modules/@cornerstonejs/$1/dist/esm/$2',
    '^@cornerstonejs/([^/]+)$': '<rootDir>/node_modules/@cornerstonejs/$1/dist/esm',
  },
  modulePathIgnorePatterns: ['<rootDir>/addOns/', '<rootDir>/platform/app/dist/'],
  testMatch: [
    '<rootDir>/platform/app/src/serviceWorker/*.test.js',
    '<rootDir>/platform/app/src/routes/Mode/updateAuthServiceAndCleanUrl.test.js',
    '<rootDir>/platform/core/src/utils/seriesNames.test.js',
    '<rootDir>/extensions/default/src/DicomWebDataSource/wado/metadataRetry.test.js',
    '<rootDir>/extensions/cornerstone/src/utils/imageLoadRetry.test.js',
    '<rootDir>/extensions/cornerstone/src/utils/imageRequestTimeout.test.js',
    '<rootDir>/extensions/cornerstone/src/Viewport/Overlays/ViewportImageSliceLoadingIndicator.test.tsx',
    '<rootDir>/extensions/cornerstone/src/initWADOImageLoader.test.js',
    '<rootDir>/extensions/cornerstone/src/initStudyPrefetcherService.test.ts',
    '<rootDir>/platform/core/src/services/StudyPrefetcherService/*.test.ts',
  ],
  transform: {
    '^.+\\.[jt]sx?$': [
      'babel-jest',
      {
        configFile: false,
        babelrc: false,
        presets: [
          ['@babel/preset-env', { targets: { node: 'current' } }],
          '@babel/preset-typescript',
          '@babel/preset-react',
        ],
      },
    ],
  },
};
