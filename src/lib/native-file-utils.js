import * as FileSystem from "expo-file-system";
import * as MediaLibrary from "expo-media-library";

export async function createUploadBlob(uri) {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error("Unable to read the selected file for upload.");
  }
  return response.blob();
}

export async function downloadImageToGallery(url, title = "hanuman-wallpaper") {
  const permission = await MediaLibrary.requestPermissionsAsync();
  if (permission.status !== "granted") {
    throw new Error("Media library permission is required to save the wallpaper.");
  }

  const safeTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "hanuman-wallpaper";

  const fileUri = `${FileSystem.cacheDirectory}${safeTitle}-${Date.now()}.jpg`;
  const downloadResult = await FileSystem.downloadAsync(url, fileUri);
  await MediaLibrary.createAssetAsync(downloadResult.uri);

  return downloadResult.uri;
}
