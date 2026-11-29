import { Capacitor, registerPlugin } from '@capacitor/core';
const scanner = registerPlugin('ShelfScanner');
export const canScan = Capacitor.getPlatform() === 'android';
export const scanEdition = (prompt, torchLabel) => scanner.scan({ prompt, torchLabel });

export const requestScannerPermission = () => scanner.requestPermissions();
