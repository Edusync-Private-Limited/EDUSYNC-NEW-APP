module.exports = ({ config }) => {
  const androidKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  return {
    ...config,
    extra: { ...config.extra, androidGoogleMapsEnabled: Boolean(androidKey) },
    plugins: [
      ...(config.plugins ?? []),
      'expo-status-bar',
      ...(androidKey ? [['react-native-maps', { androidGoogleMapsApiKey: androidKey }]] : []),
    ],
  };
};
