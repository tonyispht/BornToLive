import globals from '/home/claude/wtest/node_modules/globals/index.js';
export default [{ languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, ...globals.worker, ...globals.node } }, linterOptions: { reportUnusedDisableDirectives: false }, rules: { 'no-undef': 'error' } }];
