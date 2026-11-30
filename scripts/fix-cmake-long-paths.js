// Workaround for Windows MAX_PATH (260 chars): CMake/ninja mirror the absolute
// source path into object directory names (e.g. CMakeFiles/reanimated.dir/C_/...),
// which exceeds 260 chars when the repo sits deep in the filesystem and ninja's
// mkdir then fails with "No such file or directory".
//
// This script parses every generated build.ninja under node_modules/**/\.cxx and
// pre-creates all object directories whose full path is longer than 250 chars.
// ninja tolerates already-existing directories (ERROR_ALREADY_EXISTS), so the
// subsequent build succeeds. Node's fs is long-path aware, unlike ninja.exe.
//
// Usage: node scripts/fix-cmake-long-paths.js   (run after a failed CMake build)
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const nodeModules = path.join(root, 'node_modules');
const MAX_SAFE = 250;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else yield p;
  }
}

let ninjaFiles = 0;
let created = 0;
for (const file of walk(nodeModules)) {
  if (!file.endsWith('build.ninja') || !file.includes(`${path.sep}.cxx${path.sep}`)) continue;
  ninjaFiles++;
  const buildDir = path.dirname(file);
  const content = fs.readFileSync(file, 'utf8');
  const dirs = new Set();
  const re = /build (CMakeFiles\/[^:\s]+\.o):/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const objDir = path.dirname(path.join(buildDir, m[1]));
    if (objDir.length > MAX_SAFE) dirs.add(objDir);
  }
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
    created++;
  }
}
console.log(`scanned ${ninjaFiles} build.ninja files, pre-created ${created} long object dirs`);
