import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme';
import { normalizeAttachmentUrl } from '../utils/attachmentUtils';

export function InstitutionMark({ uri, size = 44 }: { uri?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const source = uri?.trim() ? normalizeAttachmentUrl(uri) : '';
  useEffect(() => setFailed(false), [source]);
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size / 2 }]}>
      {source && !failed ? (
        <Image source={{ uri: source }} resizeMode="contain" onError={() => setFailed(true)} style={{ width: size - 10, height: size - 10 }} />
      ) : (
        <Ionicons name="school-outline" size={size * 0.48} color={Colors.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
