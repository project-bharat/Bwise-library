import { getLanguage } from '../i18n';
import { Capacitor, registerPlugin } from '@capacitor/core';
const scanner = registerPlugin('ShelfScanner');
export const canScan = Capacitor.getPlatform() === 'android';
export const scanEdition = (prompt, torchLabel, language = getLanguage()) => scanner.scan({ prompt, torchLabel, language });

export const requestScannerPermission = () => scanner.requestPermissions();
