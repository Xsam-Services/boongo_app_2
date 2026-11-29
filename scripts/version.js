#!/usr/bin/env node
/**
 * Version de l'app : une seule commande pour la changer partout, et une vérification
 * lancée avant chaque build EAS (hook « eas-build-pre-install »).
 *
 *   node scripts/version.js check        → échoue si les fichiers ne concordent pas
 *   node scripts/version.js set 1.4.3    → met à jour version + runtimeVersion partout
 *
 * Vérification App Store Connect (facultative) : si ASC_KEY_ID, ASC_ISSUER_ID et
 * ASC_KEY_P8 (contenu de la clé .p8) sont définis, le build échoue quand la version
 * n'est pas strictement supérieure à la dernière version publiée sur l'App Store,
 * ou inférieure à la dernière version envoyée sur TestFlight.
 *
 * Aucune dépendance : le hook s'exécute avant `npm install` sur EAS.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, text) => fs.writeFileSync(path.join(root, file), text);

// Chaque source : où lire la valeur et comment la remplacer.
const SOURCES = [
  { kind: 'version', file: 'app.json', re: /("version":\s*")([^"]+)(")/ },
  { kind: 'version', file: 'package.json', re: /("version":\s*")([^"]+)(")/ },
  { kind: 'version', file: 'package-lock.json', re: /("version":\s*")([^"]+)(")/ },
  { kind: 'version', file: 'android/app/build.gradle', re: /(versionName\s+")([^"]+)(")/ },
  { kind: 'version', file: 'ios/Boongo.xcodeproj/project.pbxproj', re: /(MARKETING_VERSION = )([^;]+)(;)/g },
  { kind: 'runtime', file: 'app.json', re: /("runtimeVersion":\s*")([^"]+)(")/ },
  { kind: 'runtime', file: 'android/app/src/main/res/values/strings.xml', re: /(<string name="expo_runtime_version">)([^<]+)(<\/string>)/ },
  { kind: 'runtime', file: 'ios/Boongo/Supporting/Expo.plist', re: /(<key>EXUpdatesRuntimeVersion<\/key>\s*<string>)([^<]+)(<\/string>)/ },
];

const SEMVER = /^\d+\.\d+\.\d+$/;
const compare = (a, b) => {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};

const collect = () =>
  SOURCES.flatMap(source => {
    const text = read(source.file);
    const matches = source.re.global ? [...text.matchAll(source.re)] : [text.match(source.re)].filter(Boolean);
    if (!matches.length) return [{ ...source, value: null }];
    return matches.map(m => ({ ...source, value: m[2].trim() }));
  });

const checkLocal = () => {
  const found = collect();
  const errors = [];
  for (const kind of ['version', 'runtime']) {
    const entries = found.filter(e => e.kind === kind);
    const values = [...new Set(entries.map(e => e.value))];
    if (values.length !== 1 || !values[0]) {
      errors.push(`${kind === 'version' ? 'Version' : 'runtimeVersion'} incohérente :\n${entries.map(e => `  - ${e.file} : ${e.value ?? 'introuvable'}`).join('\n')}`);
    }
  }
  const version = found.find(e => e.kind === 'version').value;
  const runtime = found.find(e => e.kind === 'runtime').value;
  if (version && !SEMVER.test(version)) errors.push(`Version « ${version} » invalide (attendu X.Y.Z).`);
  if (version && runtime && version !== runtime) {
    errors.push(`runtimeVersion (${runtime}) ≠ version (${version}) : lancer « npm run version:set ${version} ».`);
  }
  return { version, errors };
};

// ---------- App Store Connect ----------
const b64url = input => Buffer.from(input).toString('base64url');
const ascToken = () => {
  const key = process.env.ASC_KEY_P8.replace(/\\n/g, '\n');
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' }));
  const signature = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64url(signature)}`;
};

const ascGet = async (url, token) => {
  const response = await fetch(`https://api.appstoreconnect.apple.com${url}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`App Store Connect ${response.status} sur ${url}`);
  return response.json();
};

const RELEASED = new Set(['READY_FOR_SALE', 'REPLACED_WITH_NEW_VERSION', 'REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE', 'PROCESSING_FOR_APP_STORE']);

const checkAppStore = async version => {
  if (!process.env.ASC_KEY_ID || !process.env.ASC_ISSUER_ID || !process.env.ASC_KEY_P8) {
    console.log('ℹ︎ Vérification App Store Connect ignorée (ASC_KEY_ID / ASC_ISSUER_ID / ASC_KEY_P8 absents).');
    return [];
  }
  const bundleId = JSON.parse(read('app.json')).expo.ios.bundleIdentifier;
  const token = ascToken();
  const apps = await ascGet(`/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}`, token);
  const appId = apps.data?.[0]?.id;
  if (!appId) return [`App ${bundleId} introuvable dans App Store Connect.`];

  const [store, beta] = await Promise.all([
    ascGet(`/v1/apps/${appId}/appStoreVersions?filter[platform]=IOS&limit=200`, token),
    ascGet(`/v1/apps/${appId}/preReleaseVersions?filter[platform]=IOS&limit=200`, token),
  ]);
  const released = store.data.filter(v => RELEASED.has(v.attributes.appStoreState)).map(v => v.attributes.versionString);
  const uploaded = beta.data.map(v => v.attributes.version);
  const max = list => list.filter(v => SEMVER.test(v)).sort(compare).pop();
  const lastReleased = max(released);
  const lastUploaded = max(uploaded);
  const errors = [];
  if (lastReleased && compare(version, lastReleased) <= 0) {
    errors.push(`Version ${version} ≤ ${lastReleased}, déjà publiée sur l'App Store.`);
  }
  if (lastUploaded && compare(version, lastUploaded) < 0) {
    errors.push(`Version ${version} < ${lastUploaded}, déjà envoyée sur TestFlight.`);
  }
  if (!errors.length) console.log(`✔ App Store Connect : dernière publiée ${lastReleased ?? '—'}, dernière envoyée ${lastUploaded ?? '—'}.`);
  return errors;
};

// ---------- Commandes ----------
const setVersion = next => {
  if (!SEMVER.test(next || '')) {
    console.error('Usage : npm run version:set X.Y.Z');
    process.exit(1);
  }
  const files = [...new Set(SOURCES.map(s => s.file))];
  for (const file of files) {
    let text = read(file);
    for (const source of SOURCES.filter(s => s.file === file)) {
      if (file === 'package-lock.json') {
        // Seules les deux premières occurrences concernent l'app (racine + packages[""]).
        let count = 0;
        text = text.replace(new RegExp(source.re.source, 'g'), (all, a, _b, c) => (count++ < 2 ? `${a}${next}${c}` : all));
      } else {
        text = text.replace(source.re, (_all, a, _b, c) => `${a}${next}${c}`);
      }
    }
    write(file, text);
  }
  console.log(`✔ Version et runtimeVersion passées en ${next}.`);
};

const main = async () => {
  const [command = 'check', arg] = process.argv.slice(2);
  if (command === 'set') return setVersion(arg);

  const { version, errors } = checkLocal();
  const platform = process.env.EAS_BUILD_PLATFORM;
  if (!errors.length && version && platform !== 'android') {
    try {
      errors.push(...(await checkAppStore(version)));
    } catch (error) {
      errors.push(`Vérification App Store Connect impossible : ${error.message}`);
    }
  }
  if (errors.length) {
    console.error(`✖ Vérification de version échouée :\n${errors.join('\n')}`);
    process.exit(1);
  }
  console.log(`✔ Version ${version} cohérente.`);
};

main();
