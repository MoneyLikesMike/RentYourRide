module.exports = function (api) {
  const isProd = api.caller((caller) => caller?.isDev === false) === true;
  api.cache.using(() => (isProd ? 'prod' : 'dev'));
  return {
    presets: ['babel-preset-expo'],
    plugins: isProd ? [stripQaDevRequires] : [],
  };
};

/** Release and TestFlight bundles do not include the QA sign-in UI. */
function stripQaDevRequires() {
  const blocked = /(?:components\/dev\/|utils\/qaTools|utils\/qaOffline)/;
  return {
    name: 'strip-qa-dev',
    visitor: {
      CallExpression(path) {
        const callee = path.get('callee');
        if (!callee.isIdentifier({ name: 'require' })) return;
        const arg = path.node.arguments[0];
        if (!arg || arg.type !== 'StringLiteral' || !blocked.test(arg.value)) return;
        path.replaceWithSourceString(
          '({default:function(){return null},QaWelcomeEntry:function(){return null},qaForceOffline:function(){return false},subscribeQaForceOffline:function(){return function(){}},setQaForceOffline:function(){},qaToolsEnabled:function(){return false},QA_ACCOUNTS:[]})',
        );
      },
    },
  };
}
