#!/usr/bin/env python3
"""Run AFTER `npx cap add android` / `npx cap sync android` (idempotent).
 - locks the activity to portrait
 - stamps versionCode / versionName into android/app/build.gradle
Usage: python scripts/android-post-setup.py <versionCode> <versionName>
"""
import json, re, sys, os, shutil
from xml.sax.saxutils import escape
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'android', 'app')
code = sys.argv[1] if len(sys.argv) > 1 else '1'
name = sys.argv[2] if len(sys.argv) > 2 else '1.0'

manifest = os.path.join(ROOT, 'src', 'main', 'AndroidManifest.xml')
s = open(manifest, encoding='utf-8').read()
# Declare runtime permissions for device contact selection and Android 13 notifications.
for permission in ('android.permission.READ_CONTACTS', 'android.permission.POST_NOTIFICATIONS', 'android.permission.SCHEDULE_EXACT_ALARM'):
    declaration = f'<uses-permission android:name="{permission}" />'
    if declaration not in s:
        s = s.replace('<application', f'    {declaration}\n    <application', 1)
        print('manifest: added', permission)
if not re.search(r'<activity\b[^>]*android:screenOrientation', s):
    s = s.replace('<activity', '<activity android:screenOrientation="portrait"', 1)
    print('manifest: portrait lock added')
else:
    print('manifest: portrait lock already present')
shortcuts_filter = '''
        <intent-filter>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="bwise" />
        </intent-filter>'''
activity_match = re.search(r'<activity\b[\s\S]*?</activity>', s)
if activity_match and 'android:name=".MainActivity"' in activity_match.group(0):
    activity = activity_match.group(0)
    if 'android:launchMode=' in activity:
        activity = re.sub(r'android:launchMode="[^"]*"', 'android:launchMode="singleTask"', activity, count=1)
    else:
        activity = activity.replace('<activity', '<activity android:launchMode="singleTask"', 1)
    if 'android.app.shortcuts' not in activity:
        activity = activity.replace('</activity>', '        <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />\n    </activity>')
    if 'android:scheme="bwise"' not in activity:
        activity = activity.replace('</activity>', shortcuts_filter + '\n    </activity>')
    if 'android:name=".FreeLauncher"' not in s:
        launcher_filter = re.search(
            r'<intent-filter>\s*<action android:name="android.intent.action.MAIN"\s*/>\s*'
            r'<category android:name="android.intent.category.LAUNCHER"\s*/>\s*</intent-filter>',
            activity,
        )
        if launcher_filter is None:
            raise ValueError('Default launcher intent filter not found')
        launcher_intent = launcher_filter.group(0)
        activity = activity[:launcher_filter.start()] + activity[launcher_filter.end():]
        for alias, icon, enabled in (
            ('FreeLauncher', 'ic_launcher', 'true'),
            ('PremiumLauncher', 'ic_launcher_premium', 'false'),
            ('LibraryLauncher', 'ic_launcher', 'false'),
        ):
            shortcut_meta = '<meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />' if alias == 'FreeLauncher' else ''
            activity += f'''
        <activity-alias
            android:name=".{alias}"
            android:targetActivity=".MainActivity"
            android:icon="@mipmap/{icon}"
            android:label="@string/app_name"
            android:enabled="{enabled}"
            android:exported="true">
            {launcher_intent}
            {shortcut_meta}
        </activity-alias>'''
    s = s[:activity_match.start()] + activity + s[activity_match.end():]
    print('manifest: launcher shortcuts and bwise deep links configured')
else:
    print('manifest: launcher activity not found; shortcuts metadata skipped')

xml_dir = os.path.join(ROOT, 'src', 'main', 'res', 'xml')
os.makedirs(xml_dir, exist_ok=True)
shortcuts_xml = '''<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
    <shortcut android:shortcutId="new_book" android:enabled="true" android:icon="@drawable/ic_shortcut_add_book" android:shortcutShortLabel="@string/shortcut_add_book" android:shortcutLongLabel="@string/shortcut_add_book_long">
        <intent android:action="android.intent.action.VIEW" android:targetPackage="com.bharatrasve.bwiselibrary" android:targetClass="com.bharatrasve.bwiselibrary.MainActivity" android:data="bwise://shortcut/add-book" />
    </shortcut>
    <shortcut android:shortcutId="wishlist_book" android:enabled="true" android:icon="@drawable/ic_shortcut_add_wishlist" android:shortcutShortLabel="@string/shortcut_add_wishlist" android:shortcutLongLabel="@string/shortcut_add_wishlist_long">
        <intent android:action="android.intent.action.VIEW" android:targetPackage="com.bharatrasve.bwiselibrary" android:targetClass="com.bharatrasve.bwiselibrary.MainActivity" android:data="bwise://shortcut/add-wishlist" />
    </shortcut>
    <shortcut android:shortcutId="scan_isbn" android:enabled="true" android:icon="@drawable/ic_shortcut_scan_isbn" android:shortcutShortLabel="@string/shortcut_scan_isbn">
        <intent android:action="android.intent.action.VIEW" android:targetPackage="com.bharatrasve.bwiselibrary" android:targetClass="com.bharatrasve.bwiselibrary.MainActivity" android:data="bwise://shortcut/scan-isbn" />
    </shortcut>
</shortcuts>
'''
with open(os.path.join(xml_dir, 'shortcuts.xml'), 'w', encoding='utf-8') as shortcut_file:
    shortcut_file.write(shortcuts_xml)

values_dir = os.path.join(ROOT, 'src', 'main', 'res', 'values')
os.makedirs(values_dir, exist_ok=True)
strings_path = os.path.join(values_dir, 'strings.xml')
if os.path.isfile(strings_path):
    strings_xml = open(strings_path, encoding='utf-8').read()
else:
    strings_xml = '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n'
with open(os.path.join(ROOT, '..', '..', 'capacitor.config.json'), encoding='utf-8') as config_file:
    app_label = escape(json.load(config_file)['appName'])
shortcut_strings = {
    'app_name': app_label,
    'title_activity_main': app_label,
    'default_web_client_id': escape(os.getenv('GOOGLE_WEB_CLIENT_ID', '')),
    'play_internal_test': 'true' if os.getenv('BWISE_PLAY_INTERNAL_TEST') == 'true' else 'false',
    'play_subscription_id': escape(os.getenv('PLAY_SUBSCRIPTION_ID', '')),
    'play_monthly_id': escape(os.getenv('PLAY_MONTHLY_BASE_PLAN_ID', '')),
    'play_yearly_id': escape(os.getenv('PLAY_YEARLY_BASE_PLAN_ID', '')),
    'play_lifetime_id': escape(os.getenv('PLAY_LIFETIME_PRODUCT_ID', '')),
    'shortcut_scan_isbn': 'Scan ISBN',
    'shortcut_add_book': 'Add book',
    'shortcut_add_book_long': 'Add a book to your library',
    'shortcut_add_wishlist': 'Add wishlist',
    'shortcut_add_wishlist_long': 'Add a book to your wishlist'
}
for key, value in shortcut_strings.items():
    if key in ('app_name', 'title_activity_main', 'default_web_client_id') or key.startswith('play_'):
        strings_xml = re.sub(rf'<string name="{re.escape(key)}">.*?</string>\s*', '', strings_xml)
    if f'<string name="{key}">' not in strings_xml:
        strings_xml = strings_xml.replace('</resources>', f'    <string name="{key}">{value}</string>\n</resources>')
with open(strings_path, 'w', encoding='utf-8') as strings_file:
    strings_file.write(strings_xml)

if 'android:name=".ShortcutActivity"' not in s:
    s = s.replace('</application>', '''    <activity android:name=".ShortcutActivity"
            android:exported="true" android:noHistory="true" android:excludeFromRecents="true"
            android:taskAffinity="" android:theme="@android:style/Theme.NoDisplay" />
    </application>''', 1)

if 'android:name=".PortraitShelfCapture"' not in s:
    s = s.replace('</application>', '''    <activity
            android:name=".PortraitShelfCapture"
            android:exported="false"
            android:screenOrientation="portrait"
            android:stateNotNeeded="true"
            android:theme="@style/zxing_CaptureTheme"
            android:windowSoftInputMode="stateAlwaysHidden" />
    </application>''', 1)

premium_res = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), '..', 'resources', 'brand',
    'Bwise_Brand_Assets', 'premium', 'icon', 'android', 'res'
)
android_res = os.path.join(ROOT, 'src', 'main', 'res')
shutil.copytree(os.path.join(os.path.dirname(__file__), '..', 'native', 'res'), android_res, dirs_exist_ok=True)
if 'com.google.firebase.messaging.default_notification_icon' not in s:
    s = s.replace('</application>', '''    <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_bwise" />
        <meta-data android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color/bwise_notification" />
    </application>''', 1)
shutil.copytree(premium_res, android_res, dirs_exist_ok=True, ignore=shutil.ignore_patterns('drawable'))
os.makedirs(os.path.join(android_res, 'drawable'), exist_ok=True)
shutil.copyfile(
    os.path.join(premium_res, 'drawable', 'ic_launcher_background.xml'),
    os.path.join(android_res, 'drawable', 'ic_launcher_premium_background.xml'),
)
open(manifest, 'w', encoding='utf-8').write(s)

gradle = os.path.join(ROOT, 'build.gradle')
g = open(gradle, encoding='utf-8').read()
g = re.sub(r'versionCode\s+\d+', 'versionCode ' + code, g, count=1)
g = re.sub(r'versionName\s+"[^"]*"', 'versionName "' + name + '"', g, count=1)
open(gradle, 'w', encoding='utf-8').write(g)
print('gradle: versionCode', code, 'versionName', name)

# Capacitor generates the Android project in CI. Install tracked native sources after sync.
source_dir = os.path.join(os.path.dirname(__file__), '..', 'native', 'premium-android')
activity_dir = os.path.join(ROOT, 'src', 'main', 'java', 'com', 'bharatrasve', 'bwiselibrary')
for source in os.listdir(source_dir):
    if source.endswith('.java'):
        shutil.copyfile(os.path.join(source_dir, source), os.path.join(activity_dir, source))
main_activity = os.path.join(activity_dir, 'MainActivity.java')
with open(main_activity, encoding='utf-8') as main_file:
    main_source = main_file.read()
if 'registerPlugin(PremiumPlugin.class)' not in main_source:
    main_source = main_source.replace('extends BridgeActivity {', '''extends BridgeActivity {
    @Override public void onCreate(android.os.Bundle state) {
        if (android.os.Build.VERSION.SDK_INT >= 24) registerPlugin(PremiumPlugin.class);
        registerPlugin(ShelfScanner.class);
        super.onCreate(state);
    }
''', 1)
contacts_registration = 'registerPlugin(getcapacitor.community.contacts.LibraryContacts.class);'
if contacts_registration not in main_source:
    main_source = main_source.replace(
        '        registerPlugin(ShelfScanner.class);',
        '        registerPlugin(ShelfScanner.class);\n        ' + contacts_registration,
        1,
    )
if 'registerPlugin(LibraryRoutes.class)' not in main_source:
    main_source = main_source.replace('registerPlugin(ShelfScanner.class);', 'registerPlugin(ShelfScanner.class);\n        registerPlugin(LibraryRoutes.class);', 1)
if 'registerPlugin(BookSuggestions.class)' not in main_source:
    main_source = main_source.replace('registerPlugin(LibraryRoutes.class);', 'registerPlugin(LibraryRoutes.class);\n        registerPlugin(BookSuggestions.class);', 1)
if 'registerPlugin(LibraryDeviceSettings.class)' not in main_source:
    main_source = main_source.replace('registerPlugin(LibraryRoutes.class);', 'registerPlugin(LibraryRoutes.class);\n        registerPlugin(LibraryDeviceSettings.class);', 1)
if 'LibraryRoutes.capture(this, getIntent())' not in main_source:
    main_source = main_source.replace('        super.onCreate(state);',
        '        LibraryRoutes.capture(this, getIntent());\n        super.onCreate(state);', 1)
    main_source = main_source.replace('extends BridgeActivity {', """extends BridgeActivity {
    @Override protected void onNewIntent(android.content.Intent intent) {
        LibraryRoutes.capture(this, intent);
        super.onNewIntent(intent);
    }
""", 1)
if 'LibraryRoutes.clearRecreatedShortcut(this, state)' not in main_source:
    main_source = main_source.replace(
        '        LibraryRoutes.capture(this, getIntent());',
        '        LibraryRoutes.clearRecreatedShortcut(this, state);\n        LibraryRoutes.capture(this, getIntent());',
        1,
    )
if 'EdgeLayout.install(this)' not in main_source:
    main_source = main_source.replace(
        '        super.onCreate(state);',
        '        super.onCreate(state);\n        if (getBridge() != null) EdgeLayout.install(this);',
        1,
    )
with open(main_activity, 'w', encoding='utf-8') as main_file:
    main_file.write(main_source)
dependencies = (
    'com.journeyapps:zxing-android-embedded:4.3.0',
    'com.google.zxing:core:3.3.3',
    'com.android.billingclient:billing:8.0.0',
    'androidx.credentials:credentials:1.3.0',
    'androidx.credentials:credentials-play-services-auth:1.3.0',
    'com.google.android.libraries.identity.googleid:googleid:1.1.1',
    'com.google.android.gms:play-services-auth:21.3.0',
    'androidx.work:work-runtime:2.9.1',
)
with open(gradle, encoding='utf-8') as gradle_file:
    gradle_source = gradle_file.read()
for dependency in dependencies:
    if dependency not in gradle_source:
        gradle_source = gradle_source.replace('dependencies {', f'dependencies {{\n    implementation "{dependency}"', 1)
with open(gradle, 'w', encoding='utf-8') as gradle_file:
    gradle_file.write(gradle_source)


# Use the same branded first frame for Android's starting window and the WebView.
styles_path = os.path.join(android_res, 'values', 'styles.xml')
with open(styles_path, encoding='utf-8') as file:
    styles = file.read()
styles = re.sub(r'(<style name="AppTheme.NoActionBarLaunch"[^>]*>).*?</style>', r'''\1
        <item name="windowSplashScreenBackground">#183531</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/bwise_launch_mark</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>''', styles, flags=re.S)
styles = styles.replace('<item name="android:background">@null</item>', '<item name="android:windowBackground">#183531</item>')
with open(styles_path, 'w', encoding='utf-8') as file:
    file.write(styles)
launch_dir = os.path.join(android_res, 'drawable-nodpi')
os.makedirs(launch_dir, exist_ok=True)
shutil.copy2(os.path.join(os.path.dirname(__file__), '..', 'public', 'launch-mark.png'),
             os.path.join(launch_dir, 'bwise_launch_mark.png'))

# Build a transparent, safely-scaled monogram for the native Android splash.
# The native splash background is supplied by capacitor.config.json; the HTML splash
# that follows uses public/horizontal-logo.png on the branded gradient.
res = os.path.join(ROOT, 'src', 'main', 'res')
brand_splash = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    '..', 'resources', 'brand', 'Bwise_Brand_Assets', 'android', 'res', 'drawable-nodpi', 'splash_icon_white.png'
)
if os.path.isfile(brand_splash):
    drawable = os.path.join(res, 'drawable')
    os.makedirs(drawable, exist_ok=True)
    shutil.copy2(brand_splash, os.path.join(drawable, 'splash.png'))
    print('native splash: official white brand mark copied')
else:
    icons = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'resources', 'icons')
    fg_path = os.path.join(icons, 'ic_launcher_foreground.png')
    if not os.path.isfile(fg_path):
        print('native splash: source icon asset missing; retaining default')
    else:
        fg_source = Image.open(fg_path).convert('RGBA')
        alpha = fg_source.getchannel('A').point(lambda value: 255 if value > 8 else 0)
        bbox = alpha.getbbox()
        if bbox:
            mark = fg_source.crop(bbox)
            canvas_size = max(fg_source.size)
            # Keep the mark well inside Android 12's splash icon safe area.
            target = int(canvas_size * 0.52)
            scale = min(target / mark.width, target / mark.height)
            mark = mark.resize((max(1, round(mark.width * scale)), max(1, round(mark.height * scale))), Image.Resampling.LANCZOS)
            foreground = Image.new('RGBA', (canvas_size, canvas_size), (0, 0, 0, 0))
            foreground.alpha_composite(mark, ((canvas_size - mark.width) // 2, (canvas_size - mark.height) // 2))
            drawable = os.path.join(res, 'drawable')
            os.makedirs(drawable, exist_ok=True)
            foreground.save(os.path.join(drawable, 'splash.png'), optimize=True)
            print('native splash: transparent centered monogram generated; background comes from Capacitor config')
        else:
            print('native splash: foreground has no visible artwork; retaining default')


# Reuse the official white horizontal wordmark in the native ISBN scanner.
scanner_logo = os.path.join(os.path.dirname(__file__), '..', 'public', 'horizontal-logo.png')
scanner_drawable = os.path.join(res, 'drawable-nodpi')
os.makedirs(scanner_drawable, exist_ok=True)
shutil.copy2(scanner_logo, os.path.join(scanner_drawable, 'scanner_brand.png'))
