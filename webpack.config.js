/**
 * Build web N1 do app do motorista do Nexus (fork AGPL).
 * A API é resolvida em runtime; nenhuma chave/host Fleetbase/segredo entra no bundle.
 */
require('dotenv').config({ path: process.env.ENVFILE || '.env' });

const fs = require('fs');
const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const root = (...segments) => path.resolve(__dirname, ...segments);
const packageJson = require('./package.json');
const commit = process.env.APP_COMMIT || process.env.GITHUB_SHA || 'dev';
const sourceBase = (process.env.AGPL_SOURCE_URL || 'https://github.com/spiesdan/nexus-motorista').replace(/\/$/, '');
const sourceUrl = `${sourceBase}/tree/${commit === 'dev' ? 'main' : commit}`;

const PUBLIC_ENV = ['APP_NAME', 'DEFAULT_COORDINATES', 'DEFAULT_LOCALE', 'NEXUS_API_BASE'];
const publicConfig = Object.fromEntries(PUBLIC_ENV.filter((key) => process.env[key] !== undefined).map((key) => [key, process.env[key]]));

module.exports = (env = {}, argv = {}) => {
    const production = argv.mode === 'production';
    return {
        target: 'web',
        mode: production ? 'production' : 'development',
        devtool: production ? false : 'eval-cheap-module-source-map',
        entry: root('index.web.tsx'),
        output: {
            path: root('dist'),
            filename: production ? '[name].[contenthash].js' : '[name].js',
            publicPath: env.publicPath || '/motorista/',
            clean: true,
        },
        performance: { maxAssetSize: 2 * 1024 * 1024, maxEntrypointSize: 2 * 1024 * 1024 },
        module: {
            rules: [
                {
                    test: /\.(ts|tsx)$/,
                    include: [root('src'), root('index.web.tsx'), root('App.web.tsx')],
                    use: {
                        loader: 'babel-loader',
                        options: { babelrc: false, configFile: root('babel.config.js'), cacheDirectory: true },
                    },
                },
                {
                    test: /\.css$/,
                    use: [MiniCssExtractPlugin.loader, 'css-loader'],
                },
                {
                    test: /\.(ttf|otf|woff2?)$/,
                    type: 'asset/resource',
                    generator: { filename: 'fonts/[name].[hash:8][ext]' },
                },
                {
                    test: /\.(png|jpe?g|gif|webp|svg)$/,
                    type: 'asset',
                    generator: { filename: 'images/[name].[hash:8][ext]' },
                },
            ],
        },
        resolve: {
            extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
        },
        plugins: [
            new webpack.DefinePlugin({
                __DEV__: JSON.stringify(!production),
                __WEB_CONFIG__: JSON.stringify(publicConfig),
                __APP_VERSION__: JSON.stringify(packageJson.version),
                __APP_COMMIT__: JSON.stringify(commit),
                __AGPL_SOURCE_URL__: JSON.stringify(sourceUrl),
            }),
            new MiniCssExtractPlugin({ filename: production ? '[name].[contenthash].css' : '[name].css' }),
            new HtmlWebpackPlugin({
                template: root('web', 'index.html'),
                title: process.env.APP_NAME || 'Nexus Entregas',
                favicon: root('assets', 'nexus-icon.svg'),
            }),
        ],
        devServer: {
            port: Number(process.env.WEB_PORT) || 8080,
            historyApiFallback: true,
            hot: true,
        },
        stats: 'errors-warnings',
    };
};
