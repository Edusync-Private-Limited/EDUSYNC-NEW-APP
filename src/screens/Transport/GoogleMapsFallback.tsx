import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Coordinates } from '../../api/transport';
import { Colors, Fonts } from '../../theme';
import { RouteMapFrame } from './RouteMapFrame';

export type BusMapProps = {
  start?: Coordinates | null;
  end?: Coordinates | null;
  startLabel?: string;
  trackStart?: boolean;
  endLabel?: string;
  position?: Coordinates;
  recent?: boolean;
  trail?: Coordinates[];
};

export function GoogleMapsFallback({ start, end, position, recent, trail }: BusMapProps) {
  const point = position ?? trail?.at(-1) ?? start ?? end;
  if (point) {
    const pair = (p: Coordinates) => [Number(p.latitude), Number(p.longitude)];
    const route = JSON.stringify((trail ?? []).map(pair));
    const markers = JSON.stringify([
      start && [pair(start), 'Start', '#0f766e'],
      end && [pair(end), 'End', '#7c3aed'],
      position && [pair(position), recent ? 'Live bus' : 'Last known bus', '#3156c5'],
    ].filter(Boolean));
    const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
      <style>html,body,#map{height:100%;margin:0}#status{position:absolute;bottom:12px;left:12px;background:white;color:#17243a;border-radius:8px;padding:5px 8px;font:12px sans-serif;z-index:1000}</style></head>
      <body><div id="map"></div><div id="status" role="status">Loading street map…</div>
      <script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
      <script>
        const statusBox=document.getElementById('status');
        if(!window.L){statusBox.textContent='Street map could not load. Check your connection.'}
        else {
          const map=L.map('map'), trail=${route}, markers=${markers};
          const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'});
          tiles.on('tileload',()=>statusBox.textContent='');
          tiles.on('tileerror',()=>statusBox.textContent='Street tiles could not load.');
          tiles.addTo(map);
          if(trail.length>1)L.polyline(trail,{color:'#3156c5',weight:5}).addTo(map);
          for(const [p,label,color] of markers){
            L.circleMarker(p,{radius:8,color:'white',weight:3,fillColor:color,fillOpacity:1}).addTo(map)
              .bindTooltip(label,{permanent:true,direction:label==='Start'?'left':'right'});
          }
          map.fitBounds(L.latLngBounds(trail.concat(markers.map(m=>m[0]))),{padding:[60,45],maxZoom:16});
        }
      </script></body></html>`;
    return <RouteMapFrame html={html} />;
  }

  return (
    <View style={styles.panel}>
      <Ionicons name="map-outline" size={27} color={Colors.primaryDark} />
      <Text style={styles.title}>Waiting for location</Text>
      <Text style={styles.body}>
        The map will appear when the school sends a route point or GPS update.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { minHeight: 160, backgroundColor: Colors.primaryUltraLight, borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 18, gap: 8 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '700', fontFamily: Fonts.bold, color: Colors.textPrimary },
  body: { fontSize: 14, lineHeight: 20, fontFamily: Fonts.regular, textAlign: 'center', color: Colors.textSecondary },
});
