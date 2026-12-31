import fs from 'fs';
import path from 'path';

test('Android manifest does not request broad photo or video library access', () => {
    const manifest = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');

    expect(manifest).not.toContain('android.permission.READ_MEDIA_IMAGES');
    expect(manifest).not.toContain('android.permission.READ_MEDIA_VIDEO');
    // WRITE_EXTERNAL_STORAGE so pode aparecer como tools:node="remove" (ver lista abaixo).
    expect(manifest).not.toContain('android.permission.READ_PHONE_STATE');
    expect(manifest).toMatch(/android\.permission\.READ_EXTERNAL_STORAGE" tools:node="remove"/);
    expect(manifest).toContain('android:allowBackup="false"');

    const removidas = [
        'ACCESS_BACKGROUND_LOCATION',
        'ACCESS_WIFI_STATE',
        'ACTIVITY_RECOGNITION',
        'FOREGROUND_SERVICE',
        'FOREGROUND_SERVICE_LOCATION',
        'RECORD_AUDIO',
        'RECEIVE_BOOT_COMPLETED',
        'SCHEDULE_EXACT_ALARM',
        'SYSTEM_ALERT_WINDOW',
        'USE_BIOMETRIC',
        'USE_FINGERPRINT',
        'VIBRATE',
        'WAKE_LOCK',
        'WRITE_EXTERNAL_STORAGE',
    ];
    for (const p of removidas) {
        expect(manifest).toMatch(new RegExp(`android\\.permission\\.${p}"\\s+tools:node="remove"`));
    }
    for (const externa of [
        'com.google.android.c2dm.permission.RECEIVE',
        'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
        'com.google.android.gms.permission.ACTIVITY_RECOGNITION',
        'com.huawei.hms.permission.ACTIVITY_RECOGNITION',
        'com.huawei.permission.external_app_settings.USE_COMPONENT',
        'oppo.permission.OPPO_COMPONENT_SAFE',
    ]) {
        expect(manifest).toContain(`android:name="${externa}" tools:node="remove"`);
    }
    const debugManifest = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'debug', 'AndroidManifest.xml'), 'utf8');
    expect(debugManifest).not.toContain('usesCleartextTraffic');
    const networkConfig = fs.readFileSync(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'xml', 'network_security_config.xml'), 'utf8');
    expect(networkConfig).toContain('cleartextTrafficPermitted="false"');
    expect(networkConfig).not.toContain('cleartextTrafficPermitted="true"');
});
