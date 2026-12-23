import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { loadDriverRoutes, loadDriverStops, loadStopRoster } from '../../api/transport';
import type { DriverRoute, DriverStop } from '../../api/transport';
import { ModuleHeader } from '../../components/ModuleHeader';
import { useAuthStore } from '../../state/authStore';
import { Colors } from '../../theme';

export function DriverTransportScreen() {
  const user = useAuthStore(state => state.user);
  const signOut = useAuthStore(state => state.clearSession);
  const [routes, setRoutes] = useState<DriverRoute[]>([]);
  const [route, setRoute] = useState<DriverRoute>();
  const [stops, setStops] = useState<DriverStop[]>([]);
  const [stop, setStop] = useState<DriverStop>();
  const [students, setStudents] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (user?.account_type !== 'DRIVER') return;
    const request = new AbortController();
    setLoading(true);
    setError('');
    const execute = async () => {
      if (route && stop) {
        setStudents([]);
        const rows = await loadStopRoster(user, route.id, stop.id, request.signal);
        if (!request.signal.aborted) setStudents(rows);
      } else if (route) {
        setStops([]);
        const rows = await loadDriverStops(user, route.id, request.signal);
        if (!request.signal.aborted) setStops(rows);
      } else {
        setRoutes([]);
        const rows = await loadDriverRoutes(user, request.signal);
        if (!request.signal.aborted) setRoutes(rows);
      }
    };
    execute().catch(() => {
      if (!request.signal.aborted) setError('Could not load transport details. Please try again.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [user, route, stop, revision]);

  const back = stop ? () => setStop(undefined) : route ? () => setRoute(undefined) : undefined;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ModuleHeader title="Driver transport" onBackPress={back} rightAction={
        <Pressable style={styles.logout} accessibilityLabel="Sign out" accessibilityRole="button" onPress={signOut}>
          <Ionicons name="log-out-outline" color={Colors.textPrimary} size={23} />
        </Pressable>
      } />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.subtitle}>{user?.school_name || 'School transport'}</Text>
          <Text style={styles.title} accessibilityRole="header">{stop?.name || route?.name || 'Your routes'}</Text>
          {stop && <Text style={styles.subtitle}>Student roster</Text>}
          {route && !stop && <Text style={styles.subtitle}>Select a stop to view its roster.</Text>}
        </View>
        {loading ? (
          <ActivityIndicator color={Colors.primary} accessibilityLabel="Loading transport details" />
        ) : error ? (
          <>
            <Text style={styles.body} accessibilityLiveRegion="polite">{error}</Text>
            <Pressable style={styles.row} accessibilityRole="button" onPress={() => setRevision(value => value + 1)}>
              <Text style={styles.rowTitle}>Try again</Text>
            </Pressable>
          </>
        ) : stop ? (
          students.length === 0 ? <Text style={styles.body}>No students are listed for this stop.</Text>
            : students.map((name, index) => (
              <View key={name + index} style={styles.row}><Text style={styles.rowTitle}>{name}</Text></View>
            ))
        ) : route ? (
          stops.length === 0 ? <Text style={styles.body}>No stops are listed for this route.</Text>
            : stops.map(item => (
              <Pressable key={item.id} style={styles.row} accessibilityRole="button" onPress={() => setStop(item)}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                {item.pickup && <Text style={styles.body}>Pickup {item.pickup}</Text>}
                {item.drop && <Text style={styles.body}>Drop-off {item.drop}</Text>}
              </Pressable>
            ))
        ) : routes.length === 0 ? <Text style={styles.body}>No routes are available for this school.</Text>
          : routes.map(item => (
            <Pressable key={item.id} style={styles.row} accessibilityRole="button" onPress={() => setRoute(item)}>
              <Text style={styles.rowTitle}>{item.name}</Text>
              {item.vehicle && <Text style={styles.body}>{item.vehicle}</Text>}
            </Pressable>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 10 },
  hero: { backgroundColor: '#142B50', borderRadius: 24, padding: 20, marginBottom: 8, gap: 4 },
  title: { color: '#FFFFFF', fontSize: 27, fontWeight: '700' },
  subtitle: { color: '#D8E6F8', fontSize: 16, lineHeight: 22 },
  body: { color: Colors.textSecondary, fontSize: 16, lineHeight: 22 },
  row: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: Colors.border, minHeight: 52, padding: 14, justifyContent: 'center' },
  rowTitle: { color: Colors.textPrimary, fontSize: 17, fontWeight: '600' },
  logout: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
