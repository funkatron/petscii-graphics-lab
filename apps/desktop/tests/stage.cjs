// Stage the editor once before the desktop smoke tests, as `npm start` does.
module.exports = async () => {
  const {stageApp, currentSha} = await import('../../../scripts/stage-app.mjs');
  stageApp({out: 'apps/desktop/app-web', channel: 'desktop', sha: currentSha()});
};
