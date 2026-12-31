/**
 * CommonJS 模块加载器 shim
 * 让 require() 在浏览器中工作
 */

(function() {
  const modules = {};
  const cache = {};

  // 简单的 require 实现
  window.require = function(path) {
    // 规范化路径
    if (!path.endsWith('.js')) path += '.js';
    if (path.startsWith('./')) path = path.substring(2);

    if (cache[path]) return cache[path].exports;

    const module = { exports: {} };
    cache[path] = module;

    const code = modules[path];
    if (!code) {
      throw new Error('Module not found: ' + path);
    }

    // 执行模块代码
    const fn = new Function('module', 'exports', 'require', code);
    fn(module, module.exports, window.require);

    return module.exports;
  };

  // 注册模块
  window.registerModule = function(path, code) {
    if (path.startsWith('./')) path = path.substring(2);
    modules[path] = code;
  };
})();
