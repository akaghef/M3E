const fs = require('node:fs');
const path = require('node:path');

function resolveExistingParent(location) {
  if (fs.existsSync(location)) return fs.realpathSync(location);
  return path.join(resolveExistingParent(path.dirname(location)), path.basename(location));
}

function outsideCheckout(input) {
  const location = resolveExistingParent(path.resolve(input));
  for (let dir = location; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) throw new Error('Use a private directory outside any checkout.');
    if (dir === path.dirname(dir)) return location;
  }
}

module.exports = function runtimeState(sourceRoot) {
  return outsideCheckout(process.env.FLASH_STATE || path.join(sourceRoot, '.state'));
};
module.exports.outsideCheckout = outsideCheckout;
