const existing = process.listeners('warning');
process.removeAllListeners('warning');
process.on('warning', (warning: Error) => {
  if (warning?.name === 'ExperimentalWarning' && String(warning.message).includes('SQLite')) {
    return;
  }
  for (const fn of existing) {
    (fn as (w: Error) => void).call(process, warning);
  }
});
