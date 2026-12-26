module.exports = {
    presets: [
        ['@babel/preset-env', { targets: { browsers: ['last 2 Chrome versions', 'last 2 Safari versions', 'last 2 Firefox versions'] } }],
        ['@babel/preset-react', { runtime: 'automatic' }],
        ['@babel/preset-typescript', { allExtensions: true, isTSX: true }],
    ],
};
