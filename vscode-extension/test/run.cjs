const { existsSync } = require('node:fs');
const { cp, mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { runTests } = require('@vscode/test-electron');

async function main() {
  const extensionRoot = path.resolve(__dirname, '..');
  const session = await mkdtemp(path.join(tmpdir(), 'svg-lab-test-'));
  const workspace = path.join(session, 'workspace');
  const macExecutable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
  const installedCode = process.platform === 'darwin' && existsSync(macExecutable)
    ? macExecutable
    : undefined;

  try {
    await cp(path.join(extensionRoot, 'demo'), workspace, { recursive: true });
    await runTests({
      vscodeExecutablePath: process.env.VSCODE_EXECUTABLE_PATH || installedCode,
      cachePath: path.join(extensionRoot, '.vscode-test'),
      extensionDevelopmentPath: extensionRoot,
      extensionTestsPath: require.resolve('./host.cjs'),
      launchArgs: [
        workspace,
        '--disable-extensions',
        '--disable-telemetry',
        '--new-window',
        '--user-data-dir=' + path.join(session, 'user-data'),
        '--extensions-dir=' + path.join(session, 'extensions'),
      ],
    });
  } finally {
    await rm(session, { recursive: true, force: true, maxRetries: 3 });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
