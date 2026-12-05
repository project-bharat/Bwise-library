import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { SplashScreen } from '@capacitor/splash-screen';
import { registerDueNotificationActions } from './dueNotifications';

export async function initNative() {
  if (!Capacitor.isNativePlatform()) return;
  // WhatsApp / LinkedIn / GitHub links opened with window.open() -> system browser / app
  window.open = (url) => { if (url) Browser.open({ url: String(url) }); return null; };
  // Register notification actions so the WhatsApp action opens the prefilled chat.
  registerDueNotificationActions().catch(error => console.warn('[notifications] init failed', error));

}

export async function hideNativeSplash() {
  if (!Capacitor.isNativePlatform()) return;
  try { await SplashScreen.hide(); } catch (error) { console.warn('[splash] hide failed', error); }
}

export function setLightStatusBackground(light) {
  if (Capacitor.getPlatform() === 'android') SystemBars.setStyle({bar: SystemBarType.StatusBar, style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark}).catch(() => {});
}

export function setLightNavigationBackground(light) {
  if (Capacitor.getPlatform() !== 'android') return;
  SystemBars.setStyle({
    bar: SystemBarType.NavigationBar,
    style: light ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
  }).catch(() => {});
}
