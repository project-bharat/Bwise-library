import { registerPlugin } from '@capacitor/core';

const deviceSettings = registerPlugin('LibraryDeviceSettings');
export const openDeviceSettings = kind => deviceSettings.open({ kind });
