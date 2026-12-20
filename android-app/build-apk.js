/* Builds the Android app. Tools live outside the repo (default C:/Users/DELL/android-build: jdk21, sdk, keys).
   node build-apk.js            -> debug APK  (dist/rncc-coach-debug.apk)       for testing on a phone
   node build-apk.js release    -> signed release APK + AAB (dist/...)          AAB is what Google Play takes
   The upload key is created once in <tools>/keys and is NEVER committed. Back it up: losing it blocks updates. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const T = process.env.ANDROID_BUILD_DIR || 'C:/Users/DELL/android-build', release = process.argv[2] === 'release';
const jdk = path.join(T, 'jdk21', fs.readdirSync(path.join(T, 'jdk21')).find(n => n.startsWith('jdk'))), sdk = path.join(T, 'sdk');
const env = Object.assign({}, process.env, { JAVA_HOME: jdk, ANDROID_HOME: sdk, ANDROID_SDK_ROOT: sdk, Path: path.join(jdk, 'bin') + path.delimiter + process.env.Path });
const A = path.join(__dirname, 'android'), dist = path.join(__dirname, 'dist'); fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(A, 'local.properties'), 'sdk.dir=' + sdk.replace(/\\/g, '/') + '\n');
const run = (cmd, args, opt) => { const r = cp.spawnSync(cmd, args, Object.assign({ cwd: A, env, stdio: 'inherit', shell: true }, opt)); if (r.status !== 0) { console.error('failed:', cmd, args.join(' ')); process.exit(r.status || 1); } };
let signing = [];
if (release) {
  const kd = path.join(T, 'keys'), ks = path.join(kd, 'upload.jks'), pf = path.join(kd, 'upload.properties'); fs.mkdirSync(kd, { recursive: true });
  if (!fs.existsSync(ks)) {
    const pw = crypto.randomBytes(18).toString('base64').replace(/[^A-Za-z0-9]/g, 'x');
    run(path.join(jdk, 'bin', 'keytool.exe'), ['-genkeypair', '-v', '-keystore', ks, '-alias', 'upload', '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000', '-storepass', pw, '-keypass', pw, '-dname', '"CN=RNCC Coach 3D, O=VBHSRS, C=IN"'], { cwd: kd });
    fs.writeFileSync(pf, 'storeFile=' + ks.replace(/\\/g, '/') + '\nstorePassword=' + pw + '\nkeyAlias=upload\nkeyPassword=' + pw + '\n');
    console.log('NEW upload key created in', kd, '- back this folder up.');
  }
  const P = Object.fromEntries(fs.readFileSync(pf, 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split(/=(.*)/s).slice(0, 2)));
  signing = ['-Pandroid.injected.signing.store.file=' + P.storeFile, '-Pandroid.injected.signing.store.password=' + P.storePassword, '-Pandroid.injected.signing.key.alias=' + P.keyAlias, '-Pandroid.injected.signing.key.password=' + P.keyPassword];
}
run(path.join(A, 'gradlew.bat'), release ? ['assembleRelease', 'bundleRelease', ...signing] : ['assembleDebug']);
const out = path.join(A, 'app', 'build', 'outputs');
const cpf = (f, n) => { if (fs.existsSync(f)) { fs.copyFileSync(f, path.join(dist, n)); console.log('->', path.join('dist', n), (fs.statSync(f).size / 1048576).toFixed(1) + ' MB'); } };
if (release) { cpf(path.join(out, 'apk/release/app-release.apk'), 'rncc-coach-release.apk'); cpf(path.join(out, 'bundle/release/app-release.aab'), 'rncc-coach-release.aab'); } else cpf(path.join(out, 'apk/debug/app-debug.apk'), 'rncc-coach-debug.apk');
