'use strict';

const { spawnSync } = require('child_process');
const path = require('path');

const arch = process.arch === 'arm64' ? '--arm64' : '--x64';
const bin = path.join(__dirname, '..', 'node_modules', '.bin', process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder');

const result = spawnSync(bin, ['--linux', 'deb', arch], { stdio: 'inherit', cwd: path.join(__dirname, '..') });
process.exit(result.status === null ? 1 : result.status);
