import { totalMemory } from 'expo-device';
import { Platform } from 'react-native';

/**
 * Android phones with 4 GB of memory or less, which report a little under that. They draw 3D smaller and less often, and
 * let go of pictures while the app is in the background, so Android has less reason to close it.
 */
export const light = Platform.OS === 'android' && totalMemory !== null && totalMemory < 4.5e9;
