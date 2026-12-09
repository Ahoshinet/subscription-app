import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * True when the app runs inside Expo Go on iOS (loaded from `tools/expo-go-server`
 * or a Metro dev server) rather than as its own native build.
 *
 * Expo Go ships the native code of the Expo SDK packages as they were when that
 * Expo Go was built, so a few native features need a JavaScript-only path here.
 */
export const isIosExpoGo =
  Platform.OS === 'ios' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
