#!/bin/bash
# 合并所有模块为一个文件

cd "$(dirname "$0")"

echo "// 微信小游戏 H5 适配版本" > game-bundle.js
echo "// 自动生成，不要手动修改" >> game-bundle.js
echo "" >> game-bundle.js

# 添加全局模块对象
cat >> game-bundle.js << 'MODULES'
const __modules = {};
const __cache = {};

function require(path) {
  if (!path.endsWith('.js')) path += '.js';
  if (path.startsWith('./')) path = path.substring(2);
  
  if (__cache[path]) return __cache[path].exports;
  
  const module = { exports: {} };
  __cache[path] = module;
  
  const code = __modules[path];
  if (!code) throw new Error('Module not found: ' + path);
  
  const fn = new Function('module', 'exports', 'require', code);
  fn(module, module.exports, require);
  
  return module.exports;
}

MODULES

# 注册所有模块
echo "// 注册模块: js/game-core.js" >> game-bundle.js
echo "__modules['js/game-core.js'] = \`" >> game-bundle.js
# 读取文件，转义反引号和反斜杠
sed 's/\\/\\\\/g; s/`/\\`/g; s/\$/\\$/g' js/game-core.js >> game-bundle.js
echo "\`;" >> game-bundle.js
echo "" >> game-bundle.js

echo "// 注册模块: js/wx-audio.js" >> game-bundle.js
echo "__modules['js/wx-audio.js'] = \`" >> game-bundle.js
sed 's/\\/\\\\/g; s/`/\\`/g; s/\$/\\$/g' js/wx-audio.js >> game-bundle.js
echo "\`;" >> game-bundle.js
echo "" >> game-bundle.js

echo "// 注册模块: js/share-card.js" >> game-bundle.js
echo "__modules['js/share-card.js'] = \`" >> game-bundle.js
sed 's/\\/\\\\/g; s/`/\\`/g; s/\$/\\$/g' js/share-card.js >> game-bundle.js
echo "\`;" >> game-bundle.js
echo "" >> game-bundle.js

# 最后添加主游戏代码（不包装在模块中）
echo "// 主游戏入口" >> game-bundle.js
# 去掉 game.js 中的 require 语句和 'use strict'
sed -E "/^'use strict';/d; /^const core = require/d; /^const \{ WxAudioManager/d; /^const \{ generateShareCardImage/d; /^const \{$/,/^\} = core;/d" game.js >> game-bundle.js

echo "构建完成: game-bundle.js"
