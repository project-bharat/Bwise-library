import { getLanguage } from '../i18n';
import { Capacitor, registerPlugin } from '@capacitor/core';
const scanner = registerPlugin('ShelfScanner');
export const canScan = Capacitor.getPlatform() === 'android';
export const scanEdition = (prompt, torchLabel, language = getLanguage(), source = 'camera') => scanner.scan({ prompt, torchLabel, language, source });

export const requestScannerPermission = () => scanner.requestPermissions();
