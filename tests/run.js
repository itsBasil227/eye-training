// تشغيل الاختبارات في Node بدون مكتبات:  node tests/run.js
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var root = path.join(__dirname, '..');
var files = ['js/config.js', 'js/storage.js', 'js/stats.js', 'js/difficulty.js', 'js/mot.js', 'js/relief.js', 'js/pursuit.js', 'tests/tests.js'];

var sandbox = { Math: Math, console: console };
sandbox.window = sandbox;
vm.createContext(sandbox);
files.forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
});

var results = sandbox.ET.testResults;
var failed = 0;
results.forEach(function (r) {
  if (r.ok) console.log('  ok   ' + r.name);
  else { failed++; console.log('  FAIL ' + r.name + '\n       ' + r.error); }
});
console.log('\n' + (results.length - failed) + '/' + results.length + ' passed');
process.exitCode = failed ? 1 : 0;
