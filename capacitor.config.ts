import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fampocket.app',
  appName: 'FamPocket',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
