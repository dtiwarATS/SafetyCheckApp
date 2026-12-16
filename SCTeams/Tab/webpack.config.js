// Copyright (c) Wictor Wilén. All rights reserved.
// Copyright (c) Microsoft Corporation. All rights reserved.
// Licensed under the MIT license.

const webpack = require("webpack");
const nodeExternals = require("webpack-node-externals");
const ESLintPlugin = require("eslint-webpack-plugin");
const ForkTsCheckerWebpackPlugin = require("fork-ts-checker-webpack-plugin");
// Ships with webpack 5 (its default minifier); used to drop console.* in production.
const TerserPlugin = require("terser-webpack-plugin");

const path = require("path");
const fs = require("fs");
const argv = require("yargs").argv;

const debug = argv.debug !== undefined;
const lint = !(argv["no-linting"] || argv.l === true);

const config = [
  {
    entry: {
      server: [path.join(__dirname, "/src/server/server.ts")],
    },
    mode: debug ? "development" : "production",
    performance: {
      hints: false,
      maxEntrypointSize: 512000,
      maxAssetSize: 512000
    },
    output: {
      path: path.join(__dirname, "/dist"),
      filename: "[name].js",
      devtoolModuleFilenameTemplate: debug ? "[absolute-resource-path]" : "[]",
    },
    externals: [nodeExternals()],
    devtool: debug ? "source-map" : "source-map",
    resolve: {
      extensions: [".ts", ".tsx", ".js"],
      alias: {},
    },
    target: "node",
    node: {
      __dirname: false,
      __filename: false,
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: {
            loader: "ts-loader",
            options: {
              transpileOnly: true,
            },
          },
        },
        {
          test: /\.css$/,
          use: ["style-loader", "css-loader", "sass-loader"],
        },
        {
          test: /\.(png|jpg|jpeg|gif)$/i,
          type: "asset/resource",
        },
      ],
    },
    plugins: [
      new ForkTsCheckerWebpackPlugin({
        typescript: {
          configFile: "./src/server/tsconfig.json",
        },
      }),
    ],
  },
  {
    entry: {
      client: [path.join(__dirname, "/src/client/client.ts")],
    },
    mode: debug ? "development" : "production",
    output: {
      path: path.join(__dirname, "/dist/web/scripts"),
      filename: "[name].js",
      libraryTarget: "umd",
      library: "areYouSafe",
      publicPath: "/scripts/",
    },
    externals: {},
    // No source maps in production builds (test/prod): the original source is not published.
    devtool: debug ? "source-map" : false,
    // Production build (npm run build / CI): strip every console.* call from the browser
    // bundle. `npm run debug` keeps them for local work. Server logging is unaffected.
    optimization: debug
      ? {}
      : {
          minimize: true,
          minimizer: [
            new TerserPlugin({
              extractComments: false,
              terserOptions: {
                compress: { drop_console: true, drop_debugger: true },
              },
            }),
          ],
        },
    resolve: {
      extensions: [".ts", ".tsx", ".js"],
      alias: {},
    },
    target: "web",
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: {
            loader: "ts-loader",
            options: {
              transpileOnly: true,
            },
          },
        },
        {
          test: /\.css$/,
          exclude: /node_modules/,
          use: ["style-loader", "css-loader"],
        },
        {
          test: /\.(png|jpg|jpeg|gif)$/i,
          type: "asset/resource",
        },
      ],
    },
    plugins: [
      new webpack.EnvironmentPlugin({
        PUBLIC_HOSTNAME: null,
        TAB_APP_ID: null,
        TAB_APP_URI: null,
      }),
      new ForkTsCheckerWebpackPlugin({
        typescript: {
          configFile: "./src/client/tsconfig.json",
        },
      }),
      new webpack.DefinePlugin({
        "process.env.NODE_ENV": JSON.stringify("development")
      })
    ],
    devServer: {
      hot: false,
      host: "localhost",
      port: 9000,
      allowedHosts: "all",
      client: {
        overlay: {
          warnings: false,
          errors: true,
        },
      },
      devMiddleware: {
        writeToDisk: true,
        stats: {
          all: false,
          colors: true,
          errors: true,
          warnings: true,
          timings: true,
          entrypoints: true,
        },
      },
    },
  },
];

if (lint !== false) {
  config[0].plugins.push(
    new ESLintPlugin({
      extensions: ["ts", "tsx"],
      failOnError: false,
      lintDirtyModulesOnly: debug,
    })
  );
  config[1].plugins.push(
    new ESLintPlugin({
      extensions: ["ts", "tsx"],
      failOnError: false,
      lintDirtyModulesOnly: debug,
    })
  );
}

module.exports = config;
