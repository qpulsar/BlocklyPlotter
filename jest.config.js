export default {
    testEnvironment: 'node',
    transform: {},
    roots: ['<rootDir>/static/js'],
    testMatch: ['**/tests/**/*.test.js'],
    collectCoverageFrom: ['static/js/{engine,blocks}/**/*.js', 'static/js/runner.js'],
    coverageDirectory: 'coverage',
};
