// Types for Phaser's key code table, which the unit tests import directly from Phaser's source
// because the full Phaser bundle needs a browser.
declare module 'phaser-keycodes' {
  import type Phaser from 'phaser';

  const KeyCodes: typeof Phaser.Input.Keyboard.KeyCodes;
  // The file is CommonJS (module.exports), which arrives as a default export.
  // eslint-disable-next-line no-restricted-syntax
  export default KeyCodes;
}
