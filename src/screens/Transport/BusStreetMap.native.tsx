import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../../theme';
import type { BusMapProps } from './GoogleMapsFallback';
import type { Coordinates } from '../../api/transport';

const edgePadding = { top: 48, right: 46, bottom: 48, left: 46 };

function MovingBusMarker({ coordinate, recent, trail }: { coordinate: Coordinates; recent?: boolean; trail: Coordinates[] }) {
  const [displayed, setDisplayed] = useState(coordinate);
  const current = useRef(coordinate);
  const previousTarget = useRef(coordinate);
  useEffect(() => {
    const from = current.current;
    if (from.latitude === coordinate.latitude && from.longitude === coordinate.longitude) return;
    const previous = previousTarget.current;
    previousTarget.current = coordinate;
    const index = trail.findLastIndex(point => point.latitude === previous.latitude && point.longitude === previous.longitude);
    const points = [from, ...(index >= 0 ? trail.slice(index + 1) : []), coordinate];
    if (!recent) {
      current.current = coordinate;
      setDisplayed(coordinate);
      return;
    }
    let frame = 0;
    let started: number | undefined;
    const animate = (time: number) => {
      started ??= time;
      const progress = Math.min((time - started) / 1200, 1);
      const segment = progress * (points.length - 1);
      const i = Math.min(Math.floor(segment), points.length - 2);
      const fraction = segment - i;
      const point = {
        latitude: points[i].latitude + (points[i + 1].latitude - points[i].latitude) * fraction,
        longitude: points[i].longitude + (points[i + 1].longitude - points[i].longitude) * fraction,
      };
      current.current = point;
      setDisplayed(point);
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [coordinate.latitude, coordinate.longitude, recent, trail]);
  return (
    <Marker coordinate={displayed}
      title={recent ? 'Current bus location' : 'Last known bus location'} anchor={{ x: 0.5, y: 0.5 }} zIndex={4}>
      <View style={[styles.busMarker, !recent && styles.staleBus]}>
        <Ionicons name="bus" color="#FFFFFF" size={22} />
      </View>
    </Marker>
  );
}
export function BusStreetMap({ start, end, startLabel, endLabel, trackStart = false, position, recent, trail }: BusMapProps) {
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const [laidOut, setLaidOut] = useState(false);
  const [following, setFollowing] = useState(false);
  const initiallyFitted = useRef(false);
  const fittedTrail = useRef(false);
  const firstPoint = start ?? end ?? position ?? trail?.[0];
  const route = trail ?? [];
  const isHistory = !position && route.length > 0;
  const sharedLocation = Boolean(start && end && start.latitude === end.latitude && start.longitude === end.longitude);

  const fitRoute = useCallback(() => {
    setFollowing(false);
    const points = [...(trail ?? [])];
    if (start) points.push(start);
    if (end) points.push(end);
    if (position) points.push(position);
    const unique = points.filter(point => point.latitude !== points[0].latitude || point.longitude !== points[0].longitude);
    if (unique.length > 0) {
      map.current?.fitToCoordinates(points, { edgePadding, animated: true });
    } else if (points[0]) {
      map.current?.animateCamera({ center: points[0], zoom: 15, altitude: 1800 }, { duration: 300 });
    }
  }, [start, end, position, trail]);

  useEffect(() => {
    if (ready && laidOut && (!initiallyFitted.current || (route.length > 1 && !fittedTrail.current) || trackStart)) {
      initiallyFitted.current = true;
      if (route.length > 1) fittedTrail.current = true;
      fitRoute();
    }
  }, [fitRoute, laidOut, ready, route.length, trackStart]);

  useEffect(() => {
    if (following && position) map.current?.animateCamera({ center: position }, { duration: 350 });
  }, [following, position]);

  if (!firstPoint) return <Text style={styles.legendText}>The school has not supplied coordinates for either endpoint.</Text>;

  return (
    <View style={styles.mapCard}>
      <View style={styles.frame} onLayout={() => setLaidOut(true)}>
        <MapView
          ref={map}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          style={StyleSheet.absoluteFill}
          initialRegion={{ ...firstPoint, latitudeDelta: 0.025, longitudeDelta: 0.025 }}
          onMapReady={() => setReady(true)}
          onPanDrag={() => setFollowing(false)}
          accessibilityLabel="Interactive school bus map"
          mapType="standard"
          loadingEnabled
          toolbarEnabled={false}
          moveOnMarkerPress={false}
        >
          {route.length > 1 && <Polyline coordinates={route} strokeColor={Colors.primary} strokeWidth={5} />}
          {start && <Marker coordinate={start} title={trackStart ? 'Current bus location' : 'Start point'} description={startLabel} pinColor={trackStart ? Colors.primary : '#0F766E'} zIndex={2} />}
          {end && <Marker coordinate={end} title={trackStart ? "End point · Today's last reading" : 'End point'} description={endLabel} pinColor="#7C3AED"
            anchor={sharedLocation ? { x: 0.5, y: 0 } : { x: 0.5, y: 1 }} zIndex={3} />}
          {position && <MovingBusMarker coordinate={position} recent={recent} trail={route} />}
        </MapView>

        <View pointerEvents="box-none" style={styles.controls}>
          <Pressable accessibilityLabel="Fit the route on the map" accessibilityRole="button" style={styles.iconButton} onPress={fitRoute}>
            <Ionicons name="expand-outline" size={21} color={Colors.primaryDark} />
          </Pressable>
          {position && (
            <Pressable accessibilityLabel="Center the map on the bus" accessibilityRole="button"
              accessibilityState={{ selected: following }} style={[styles.iconButton, following && styles.selected]}
              onPress={() => {
                setFollowing(true);
                map.current?.animateCamera({ center: position, zoom: 16, altitude: 1400 }, { duration: 350 });
              }}>
              <Ionicons name="locate-outline" size={22} color={Colors.primaryDark} />
            </Pressable>
          )}
        </View>
        <View pointerEvents="none" style={styles.mapBadge}>
          <View style={[styles.mapBadgeDot, { backgroundColor: isHistory ? '#7C3AED' : recent ? '#2E9E5B' : Colors.textSecondary }]} />
          <Text style={styles.mapBadgeText}>{isHistory ? 'TRIP ROUTE' : recent ? 'LIVE LOCATION' : 'ROUTE MAP'}</Text>
        </View>
        {!ready && <View style={styles.loading} pointerEvents="none"><ActivityIndicator color={Colors.primaryDark} /></View>}
      </View>

      <View style={styles.legend}>
        {start && <View style={styles.legendItem}><View style={[styles.dot, styles.start]} /><Text style={styles.legendText}>{isHistory ? 'Trip start' : 'Start'}</Text></View>}
        {end && <View style={styles.legendItem}><View style={[styles.dot, styles.end]} /><Text style={styles.legendText}>{isHistory ? 'Trip end' : 'Destination'}</Text></View>}
        {position && <View style={styles.legendItem}><View style={[styles.dot, recent ? styles.live : styles.last]} /><Text style={styles.legendText}>{recent ? 'Live bus' : 'Last known bus'}</Text></View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  busMarker: { width: 38, height: 38, borderRadius: 19, borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  staleBus: { backgroundColor: '#475569' },
  mapCard: { gap: 9 },
  frame: { height: 320, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceElevated },
  controls: { position: 'absolute', right: 12, top: 12, gap: 8 },
  mapBadge: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,0.96)', borderWidth: 1, borderColor: Colors.border, borderRadius: 100, paddingHorizontal: 10, paddingVertical: 8 },
  mapBadgeDot: { width: 7, height: 7, borderRadius: 4 },
  mapBadgeText: { fontSize: 10, letterSpacing: 0.8, color: Colors.textPrimary, fontFamily: Fonts.bold },
  iconButton: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1 },
  selected: { backgroundColor: Colors.primaryUltraLight, borderColor: Colors.primary },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 4, paddingBottom: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { color: Colors.textSecondary, fontSize: 12, fontFamily: Fonts.medium },
  dot: { width: 9, height: 9, borderRadius: 5 },
  start: { backgroundColor: '#0F766E' },
  end: { backgroundColor: '#7C3AED' },
  live: { backgroundColor: Colors.primary },
  last: { backgroundColor: '#475569' },
});
