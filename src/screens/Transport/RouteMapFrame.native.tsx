import React from 'react';
import { WebView } from 'react-native-webview';

export function RouteMapFrame({ html }: { html: string }) {
  return <WebView originWhitelist={['*']} source={{ html }} style={{ height: 360, flex: 0 }} scrollEnabled={false} />;
}
