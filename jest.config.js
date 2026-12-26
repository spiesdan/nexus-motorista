module.exports = {
    testEnvironment: 'node',
    roots: ['<rootDir>/src/v3/nexus'],
    testMatch: ['**/__tests__/**/*.test.(ts|tsx)'],
    transform: {
        '^.+\\.(ts|tsx|js|jsx)$': ['babel-jest', { configFile: './babel.config.js' }],
    },
    moduleNameMapper: {
        '\\.(css|ttf|otf|woff2?|png|jpe?g|gif|webp|svg)$': '<rootDir>/src/v3/nexus/__tests__/fileMock.js',
    },
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
};
