import { Alert } from 'react-native';

/**
 * Checks whether a given attachment or filename corresponds to an image format.
 */
export function isImageFile(fileName?: string, url?: string, type?: string): boolean {
  if (type === 'image') return true;
  const target = (fileName || url || '').toLowerCase().split('?')[0];
  return /\.(jpg|jpeg|png|webp|gif|bmp|heic|svg)$/i.test(target);
}

export interface SaveImageResult {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Downloads an image directly to the local cache and registers it into
 * the device's native Gallery/Photos. Never opens Chrome or any external browser.
 */
export async function saveImageToGallery(
  url?: string,
  fileName?: string
): Promise<SaveImageResult> {
  if (!url) {
    return { success: false, error: 'No image link available to save.' };
  }

  try {
    const [FileSystem, MediaLibrary] = await Promise.all([
      import('expo-file-system/legacy'),
      import('expo-media-library/legacy'),
    ]);

    // 1. Request media library write permissions
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission Required',
        'Photos permission is required to save images directly to your device Gallery. Please allow access in your device settings.',
        [{ text: 'OK' }]
      );
      return { success: false, error: 'Permission denied' };
    }

    // 2. Identify file extension or default to jpg
    let ext = 'jpg';
    const cleanUrl = url.split('?')[0].toLowerCase();
    if (cleanUrl.endsWith('.png')) ext = 'png';
    else if (cleanUrl.endsWith('.jpeg')) ext = 'jpeg';
    else if (cleanUrl.endsWith('.webp')) ext = 'webp';
    else if (cleanUrl.endsWith('.gif')) ext = 'gif';

    // 3. Create sanitized unique local cache file path
    const safePrefix = (fileName || 'image_attachment')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32) || 'attachment';
    const localFilePath = `${FileSystem.cacheDirectory}${safePrefix}_${Date.now()}.${ext}`;

    // 4. Download raw original quality bytes from server to local storage
    const downloadResult = await FileSystem.downloadAsync(url, localFilePath);

    if (downloadResult.status !== 200) {
      throw new Error(`Download failed with status code ${downloadResult.status}`);
    }

    // 5. Commit image into the device's Gallery / Photos
    if (typeof MediaLibrary.createAssetAsync === 'function') {
      await MediaLibrary.createAssetAsync(downloadResult.uri);
    } else if (typeof MediaLibrary.saveToLibraryAsync === 'function') {
      await MediaLibrary.saveToLibraryAsync(downloadResult.uri);
    } else {
      throw new Error('Gallery saving method not available on this platform.');
    }

    // 6. Clean up temporary cache file
    try {
      await FileSystem.deleteAsync(downloadResult.uri, { idempotent: true });
    } catch (_) {}

    return { success: true, message: 'Image saved to Gallery' };
  } catch (error: any) {
    console.error('Failed to save image to Gallery:', error);
    return {
      success: false,
      error: error?.message || 'Could not save image to device Gallery.',
    };
  }
}
