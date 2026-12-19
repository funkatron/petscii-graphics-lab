import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The iPad app's Xcode project (packaging plan, step 3.2). Each check guards something that
// fails only on a device or at App Store upload, long after the change that broke it.
const read = file => fs.readFileSync(new URL('../apps/ipad/' + file, import.meta.url));
const text = file => read(file).toString('utf8');
const INFO = 'ios/App/App/Info.plist';
const PROJECT = 'ios/App/App.xcodeproj/project.pbxproj';

/** The value after <key>name</key> in a plist: a string's text, or true/false. */
function plistValue(plist, name) {
  const match = plist.match(new RegExp(`<key>${name}</key>\\s*(?:<string>([^<]*)</string>|<(true|false)/>)`));
  if (!match) return undefined;
  return match[1] ?? match[2] === 'true';
}

test('the app is iPad-only, from iPadOS 16.4, with the same identifier as the desktop app', () => {
  const project = text(PROJECT);
  const families = [...project.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)].map(match => match[1]);
  assert.ok(families.length > 0);
  assert.deepEqual([...new Set(families)], ['2']);
  const targets = [...project.matchAll(/IPHONEOS_DEPLOYMENT_TARGET = ([^;]+);/g)].map(match => match[1]);
  assert.deepEqual([...new Set(targets)], ['16.4']);
  const appId = JSON.parse(text('capacitor.config.json')).appId;
  assert.match(project, new RegExp(`PRODUCT_BUNDLE_IDENTIFIER = ${appId.replaceAll('.', '\\.')};`));
  const desktop = fs.readFileSync(new URL('../apps/desktop/electron-builder.yml', import.meta.url), 'utf8');
  assert.match(desktop, new RegExp(`^appId: ${appId.replaceAll('.', '\\.')}$`, 'm'));
});

test('Info.plist names the app, explains camera and photo use, and skips the encryption question', () => {
  const info = text(INFO);
  assert.equal(plistValue(info, 'CFBundleDisplayName'), 'PETSCII Lab');
  // Without these the photo picker's camera, and Save Image, crash the app.
  assert.ok(plistValue(info, 'NSCameraUsageDescription')?.trim());
  assert.ok(plistValue(info, 'NSPhotoLibraryAddUsageDescription')?.trim());
  assert.equal(plistValue(info, 'ITSAppUsesNonExemptEncryption'), false);
  assert.equal(plistValue(info, 'UIStatusBarHidden'), true);
  assert.equal(plistValue(info, 'UIViewControllerBasedStatusBarAppearance'), false);
  const ipadOrientations = info.match(/<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>([\s\S]*?)<\/array>/)[1];
  for (const orientation of ['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight'])
    assert.match(ipadOrientations, new RegExp(`<string>UIInterfaceOrientation${orientation}</string>`));
});

test('the privacy manifest says nothing is collected, and the app bundles it', () => {
  const manifest = text('ios/App/App/PrivacyInfo.xcprivacy');
  assert.equal(plistValue(manifest, 'NSPrivacyTracking'), false);
  assert.match(manifest, /<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  assert.match(text(PROJECT), /\/\* PrivacyInfo\.xcprivacy in Resources \*\/,/);
});

test('the app icon is a 1024 px PNG with no transparency, as the App Store requires', () => {
  const icon = read('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  assert.equal(icon.readUInt32BE(16), 1024);
  assert.equal(icon.readUInt32BE(20), 1024);
  const RGB_NO_ALPHA = 2;
  assert.equal(icon[25], RGB_NO_ALPHA);
});

test('export options upload to App Store Connect with automatic signing', () => {
  const options = text('ExportOptions.plist');
  assert.equal(plistValue(options, 'method'), 'app-store-connect');
  assert.equal(plistValue(options, 'destination'), 'upload');
  assert.equal(plistValue(options, 'signingStyle'), 'automatic');
});
