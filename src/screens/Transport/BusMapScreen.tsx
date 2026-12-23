import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  BUS_POLL_MS,
  BUS_STALE_MS,
  NAMED_PLACE_METERS,
  findBusTrips,
  formatTripDuration,
  loadTransport,
  metersBetween,
} from '../../api/transport';
import type { Bus, BusPosition, BusTrip, Coordinates } from '../../api/transport';
import { ModuleHeader } from '../../components/ModuleHeader';
import { Colors, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import { getTransportAccess } from '../../utils/modulePermissions';
import { BusStreetMap } from './BusStreetMap';

type Transport = Awaited<ReturnType<typeof loadTransport>>;
const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 90;
const MAX_RANGE_DAYS = 31;

const NAVY = Colors.primaryDark;
const BG = Colors.background;
const PANEL = Colors.surface;
const INK = Colors.textPrimary;
const MUTED = Colors.textSecondary;
const SUB = Colors.textSecondary;
const GREEN = '#2E9E5B';
const GREEN_BG = '#DDF5E3';
const GREEN_TEXT = '#1F6B3A';
const RED = '#D64545';
const RED_BG = '#FDE3E3';
const RED_TEXT = '#C62828';
const AMBER_BG = '#FFF0C8';
const AMBER_TEXT = '#80601B';

type FilterKind = 0 | 1 | 2;

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function formatDate(date: Date | number, options: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleDateString('en-GB', options);
}

function formatTime(timeMs: number): string {
  return new Date(timeMs).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function lettersAndDigits(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function busMatches(bus: Bus, words: string[]): boolean {
  if (!words.length) return true;
  const fields = [bus.vehicleNo, bus.registrationNo, bus.busName, bus.route, bus.startName, bus.endName]
    .map(v => v.toLowerCase());
  const haystack = fields.join('\n');
  const compact = fields.map(lettersAndDigits).join('|');
  return words.every(word => {
    if (haystack.includes(word)) return true;
    const c = lettersAndDigits(word);
    return Boolean(c && compact.includes(c));
  });
}

function busNumberText(bus: Bus): string {
  return bus.vehicleNo || bus.registrationNo || bus.busName || '--';
}

function busPointsText(bus: Bus): string {
  if (bus.startName && bus.endName) return `${bus.startName} → ${bus.endName}`;
  return bus.startName || bus.endName || '';
}

function busCrewText(bus: Bus): string {
  const d = bus.driverName ? `Driver: ${bus.driverName}` : '';
  const h = bus.helperName ? `Helper: ${bus.helperName}` : '';
  return d && h ? `${d} · ${h}` : d || h;
}

export function BusMapScreen({ navigation, route }: {
  navigation: { goBack(): void };
  route: { params?: { mode?: 'history' } };
}) {
  const user = useAuthStore(state => state.user);
  const [transport, setTransport] = useState<Transport>();
  const [selectedBusId, setSelectedBusId] = useState('');
  const [search, setSearch] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<FilterKind>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  const access = getTransportAccess(user?.access_modules, user?.school_name);
  const showHistory = route.params?.mode === 'history';
  const allowTransport = showHistory ? access.history : access.live;
  // In Alphores Dashboard.java: Students (nModule 0) go directly to BusTracking/BusHistory;
  // Teachers/Staff/Management/Other go to AllBuses/BusHistoryBuses first.
  const allowFleet = allowTransport && user?.role !== 'student';

  useFocusEffect(useCallback(() => {
    if (!user || !allowTransport) return;
    const controller = new AbortController();
    setTransport(undefined);
    setSelectedBusId('');
    setError('');
    setLoading(true);
    loadTransport(user, allowFleet, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setTransport(result);
        if (!allowFleet && result.buses[0]) {
          setSelectedBusId(result.buses[0].id);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('The buses could not be loaded.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user, allowFleet, allowTransport, revision]));

  const words = useMemo(() => {
    const trimmed = search.trim().toLowerCase();
    return trimmed ? trimmed.split(/\s+/) : [];
  }, [search]);

  const { filteredBuses, counts } = useMemo(() => {
    const all = transport?.buses ?? [];
    const c: [number, number, number] = [0, 0, 0];
    const shown: Bus[] = [];
    for (const b of all) {
      if (!busMatches(b, words)) continue;
      const bucket: 1 | 2 = b.hasGps ? 1 : 2;
      c[0] += 1;
      c[bucket] += 1;
      if (selectedFilter === 0 || selectedFilter === bucket) {
        shown.push(b);
      }
    }
    return { filteredBuses: shown, counts: c };
  }, [transport?.buses, words, selectedFilter]);

  const selectedBus = transport?.buses.find(item => item.id === selectedBusId);

  const handleBack = () => {
    if (allowFleet && selectedBus) {
      setSelectedBusId('');
      return;
    }
    navigation.goBack();
  };

  const headerTitle = showHistory
    ? 'Bus History'
    : allowFleet && !selectedBus
      ? 'All Buses'
      : 'Bus Tracking';

  const handleSelectBus = (bus: Bus) => {
    if (showHistory && !bus.hasGps) {
      Alert.alert('Bus History', 'This bus has no GPS device, so it has no trip history.');
      return;
    }
    setSelectedBusId(bus.id);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ModuleHeader title={headerTitle} onBackPress={handleBack} />

      {!allowTransport ? (
        <View style={styles.centerNoticeWrap}>
          <Notice text={showHistory ? 'Your school hasn’t enabled Bus History for this account.' : 'Your school hasn’t enabled Bus Tracking for this account.'} />
        </View>
      ) : loading ? (
        <View style={styles.centerNoticeWrap}>
          <View style={styles.notice} accessibilityRole="progressbar" accessibilityLabel="Loading buses">
            <ActivityIndicator color={NAVY} />
            <Text style={styles.mutedCenter}>Loading buses...</Text>
          </View>
        </View>
      ) : error ? (
        <View style={styles.centerNoticeWrap}>
          <Notice text={error} retry={() => setRevision(v => v + 1)} />
        </View>
      ) : allowFleet && !selectedBus && !transport?.fleetUnavailable ? (
        // Alphores AllBusesActivity / BusHistoryBusesActivity
        <View style={styles.flex}>
          <View style={styles.searchPanel}>
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={18} color={MUTED} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                accessibilityLabel="Search bus by number or route"
                placeholder="Search bus by number or route"
                placeholderTextColor="#8A94A8"
                style={styles.searchInput}
                returnKeyType="search"
              />
              {search.length > 0 && (
                <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={18} color={MUTED} />
                </Pressable>
              )}
            </View>
            <View style={styles.chipsRow}>
              <FilterChip
                label={`All ${counts[0]}`}
                active={selectedFilter === 0}
                inactiveBg={Colors.primaryUltraLight}
                inactiveColor={Colors.primaryDark}
                onPress={() => setSelectedFilter(0)}
              />
              <FilterChip
                label={`${showHistory ? 'GPS' : 'Running'} ${counts[1]}`}
                active={selectedFilter === 1}
                inactiveBg={GREEN_BG}
                inactiveColor={GREEN_TEXT}
                onPress={() => setSelectedFilter(1)}
              />
              <FilterChip
                label={`${showHistory ? 'No GPS' : 'Not Started'} ${counts[2]}`}
                active={selectedFilter === 2}
                inactiveBg={RED_BG}
                inactiveColor={RED_TEXT}
                onPress={() => setSelectedFilter(2)}
              />
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {filteredBuses.length === 0 ? (
              <Text style={styles.emptyListText}>
                {(transport?.buses.length ?? 0) === 0
                  ? 'No buses are available.'
                  : search.trim()
                    ? `No bus matches "${search.trim()}".`
                    : 'No buses in this filter.'}
              </Text>
            ) : (
              <View style={styles.busCardList}>
                {filteredBuses.map((item, idx) => {
                  const number = busNumberText(item);
                  const points = busPointsText(item) || 'Route points not set';
                  const crew = busCrewText(item);
                  const showBusName = Boolean(item.busName && item.busName.toLowerCase() !== number.toLowerCase());
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => handleSelectBus(item)}
                      style={({ pressed }) => [
                        styles.busRow,
                        idx > 0 && styles.busRowDivider,
                        pressed && styles.busRowPressed,
                      ]}
                    >
                      <View style={styles.flex}>
                        <View style={styles.busTitleRow}>
                          <Text style={styles.busNumber} numberOfLines={1}>{number}</Text>
                          <Text style={styles.busRoute} numberOfLines={1}>
                            {'· ' + (item.route || 'No route')}
                          </Text>
                        </View>
                        <Text style={styles.busPoints} numberOfLines={1}>{points}</Text>
                        {crew ? <Text style={styles.busCrew} numberOfLines={1}>{crew}</Text> : null}
                      </View>
                      <View style={styles.busRightCol}>
                        <View style={[styles.statusBadge, { backgroundColor: item.hasGps ? GREEN_BG : RED_BG }]}>
                          <Text style={[styles.statusBadgeText, { color: item.hasGps ? GREEN_TEXT : RED_TEXT }]}>
                            {item.hasGps ? 'Running' : 'Not Started'}
                          </Text>
                        </View>
                        {showBusName && (
                          <Text style={styles.busSubName} numberOfLines={1}>{item.busName}</Text>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      ) : !selectedBus || !transport ? (
        <View style={styles.centerNoticeWrap}>
          <Notice
            text={
              transport?.fleetUnavailable
                ? 'The school fleet service is unavailable, and this profile has no assigned bus.'
                : allowFleet
                  ? 'No school buses are available.'
                  : 'Bus details are not available for this student. Please open the dashboard again or contact the school.'
            }
            retry={() => setRevision(v => v + 1)}
          />
        </View>
      ) : showHistory ? (
        <BusHistoryView key={selectedBus.id} bus={selectedBus} transport={transport} />
      ) : (
        <BusTrackingView key={JSON.stringify([selectedBus.id, selectedBus.deviceId])} bus={selectedBus} transport={transport} />
      )}
    </SafeAreaView>
  );
}

function FilterChip({
  label,
  active,
  inactiveBg,
  inactiveColor,
  onPress,
}: {
  label: string;
  active: boolean;
  inactiveBg: string;
  inactiveColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, { backgroundColor: active ? NAVY : inactiveBg }]}
    >
      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : inactiveColor }]}>{label}</Text>
    </Pressable>
  );
}

// ─── MODULE 1: BUS TRACKING DETAIL (Alphores BusTrackingActivity.java) ───────
function BusTrackingView({ bus, transport }: { bus: Bus; transport: Transport }) {
  const [position, setPosition] = useState<BusPosition>();
  const [trail, setTrail] = useState<BusPosition[]>([]);
  const [updatedAt, setUpdatedAt] = useState(Date.now);
  const latestTrip = useMemo(() => findBusTrips(trail, updatedAt).at(-1), [trail, updatedAt]);
  const [issue, setIssue] = useState('');
  const [retry, setRetry] = useState(0);
  const configured = Boolean(transport.trackingConfigured && bus.deviceId);

  useFocusEffect(useCallback(() => {
    if (!configured) return;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let latest: BusPosition | undefined;

    function stop() {
      clearTimeout(timer);
      controller?.abort();
      controller = undefined;
    }

    async function poll() {
      const request = new AbortController();
      controller = request;
      const now = Date.now();
      const to = new Date(now + 60000);
      try {
        const indiaOffset = 330 * 60 * 1000;
        const todayStart = Math.floor((now + indiaOffset) / DAY_MS) * DAY_MS - indiaOffset;
        const from = Math.max(latest?.time ?? todayStart, todayStart);
        const positions = await transport.getPositions(bus.deviceId, new Date(from), to, request.signal);
        if (request.signal.aborted) return;
        setTrail(previous => {
          const points = new Map(previous.concat(positions).map(sample => [sample.time, sample]));
          return [...points.values()]
            .filter(sample => sample.time >= todayStart && sample.time <= now)
            .sort((a, b) => a.time - b.time);
        });
        const fix = positions.filter(sample => sample.time >= todayStart && sample.time <= now).at(-1);
        if (fix && (!latest || fix.time >= latest.time)) {
          latest = fix;
          setPosition(fix);
        }
        setIssue('');
      } catch {
        if (!request.signal.aborted) setIssue('Could not refresh GPS. We’ll try again shortly.');
      } finally {
        if (!request.signal.aborted) {
          setUpdatedAt(Date.now());
          timer = setTimeout(poll, BUS_POLL_MS);
        }
      }
    }

    const subscription = AppState.addEventListener('change', state => {
      stop();
      if (state === 'active') void poll();
    });
    if (AppState.currentState === 'active' || AppState.currentState === null) void poll();
    return () => {
      subscription.remove();
      stop();
    };
  }, [bus.deviceId, configured, retry, transport]));

  const recent = Boolean(position && position.time <= updatedAt + 60000 && updatedAt - position.time < BUS_STALE_MS);
  const statusInfo = !configured
    ? { label: 'Not started', bg: AMBER_BG, color: AMBER_TEXT }
    : !recent
      ? { label: 'No recent signal', bg: AMBER_BG, color: AMBER_TEXT }
      : issue
        ? { label: 'Last known', bg: AMBER_BG, color: AMBER_TEXT }
        : (position?.speedKmh ?? 0) >= 3.0
          ? { label: 'Moving', bg: GREEN_BG, color: GREEN_TEXT }
          : { label: 'Stopped', bg: RED_BG, color: RED_TEXT };

  const speedDisplay = position?.speedKmh != null ? `${Math.round(position.speedKmh)} km/h` : '--';
  const updatedDate = position ? formatDate(position.time, { day: '2-digit', month: 'short', year: 'numeric' }) : '';
  const tripStart = latestTrip?.start;
  const startLabel = tripStart
    ? `${tripStart.latitude.toFixed(5)}, ${tripStart.longitude.toFixed(5)}`
    : 'Waiting for the trip to start';
  const endPoint = bus.end;
  const stopLabel = bus.endName || 'School destination';
  const dial = (phone: string, roleLabel: string) => {
    const cleaned = phone.replace(/[^\d+]/g, '');
    if (!/^\+?\d{6,15}$/.test(cleaned)) {
      Alert.alert(roleLabel, `${roleLabel} number is not available.`);
      return;
    }
    Linking.openURL(`tel:${cleaned}`).catch(() => {
      Alert.alert(roleLabel, `No phone app found. ${roleLabel} number: ${phone}`);
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.trackingContent}>
      <View style={styles.mapOuterCard}>
        <View style={styles.routeEndpointOverlay}>
          <View style={styles.endpointRow}>
            <View style={[styles.endpointDot, { backgroundColor: '#0F766E' }]} />
            <View style={styles.flex}>
              <Text style={styles.endpointLabel}>START POINT</Text>
              <Text style={styles.routeEndpointText}>{startLabel}</Text>
              {tripStart && (
                <View style={styles.stopTimestamp}>
                  <Text style={styles.stopTime}>{formatTime(tripStart.time)}</Text>
                  <Text style={styles.caption}>{formatDate(tripStart.time, { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
                </View>
              )}
            </View>
          </View>
          <View style={styles.endpointDivider} />
          <View style={styles.endpointRow}>
            <View style={[styles.endpointDot, { backgroundColor: '#7C3AED' }]} />
            <View style={styles.flex}>
              <Text style={styles.endpointLabel}>DESTINATION</Text>
              <Text style={styles.routeEndpointText}>{stopLabel}</Text>
            </View>
          </View>
        </View>
        <BusStreetMap start={tripStart} end={endPoint} startLabel={startLabel} endLabel={stopLabel} position={position} recent={recent} trail={latestTrip?.trail} />
        {issue ? <Notice text={issue} retry={() => setRetry(v => v + 1)} /> : null}
        {!configured && <Text style={styles.mutedNote}>Your school hasn’t enabled GPS for this bus.</Text>}
      </View>

      <View style={styles.trackingCard}>
        <View style={styles.trackingHeaderRow}>
          <View style={styles.yellowBusBadge}>
            <Ionicons name="bus" size={26} color={NAVY} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.caption}>School bus</Text>
            <Text style={styles.trackingBusNumber}>{busNumberText(bus)}</Text>
            <View style={[styles.statusPill, { backgroundColor: statusInfo.bg }]}>
              <Text style={[styles.statusPillText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
            </View>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text style={styles.caption}>Last recorded speed</Text>
            <Text style={styles.metricValue}>{speedDisplay}</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.caption}>Last GPS update</Text>
            <Text style={styles.metricValue}>{position ? formatTime(position.time) : '--'}</Text>
            {updatedDate ? <Text style={styles.caption}>{updatedDate}</Text> : null}
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.contactRow}>
          <View style={styles.flex}>
            <Text style={styles.caption}>Driver</Text>
            <Text style={styles.contactName}>{bus.driverName || '--'}</Text>
          </View>
          <Pressable
            onPress={() => dial(bus.driverPhone, 'Driver')}
            accessibilityRole="button"
            accessibilityLabel="Call driver"
            style={[styles.callBtn, !bus.driverPhone && styles.callBtnDisabled]}
          >
            <Ionicons name="call" size={20} color={NAVY} />
          </Pressable>
        </View>

        <View style={[styles.contactRow, { marginTop: 10 }]}>
          <View style={styles.flex}>
            <Text style={styles.caption}>Helper</Text>
            <Text style={styles.contactName}>{bus.helperName || '--'}</Text>
          </View>
          <Pressable
            onPress={() => dial(bus.helperPhone, 'Helper')}
            accessibilityRole="button"
            accessibilityLabel="Call helper"
            style={[styles.callBtn, !bus.helperPhone && styles.callBtnDisabled]}
          >
            <Ionicons name="call" size={20} color={NAVY} />
          </Pressable>
        </View>
      </View>

    </ScrollView>
  );
}

// ─── MODULE 2: BUS HISTORY (Alphores BusHistoryActivity.java + BusTrips.java) ──
interface TripRowData {
  trip: BusTrip;
  startName: string;
  endName: string;
}

interface DayTripsResult {
  dayMs: number;
  positions: number;
  trips: TripRowData[];
  error?: string;
}

function BusHistoryView({ bus, transport }: { bus: Bus; transport: Transport }) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const earliestDay = useMemo(() => addDays(today, -HISTORY_DAYS), [today]);

  const [fromDay, setFromDay] = useState<Date>(() => today);
  const [toDay, setToDay] = useState<Date>(() => today);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);

  const [expandedTrip, setExpandedTrip] = useState<number | null>(null);
  const [days, setDays] = useState<DayTripsResult[]>([]);
  const [headerText, setHeaderText] = useState('');
  const [statusText, setStatusText] = useState('');
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);

  const canLoad = Boolean(bus.deviceId && transport.trackingConfigured);

  const routePlaces = useMemo(() => {
    const list: { name: string; point: Coordinates }[] = [];
    if (bus.startName && bus.start) list.push({ name: bus.startName, point: bus.start });
    if (bus.endName && bus.end) list.push({ name: bus.endName, point: bus.end });
    return list;
  }, [bus.end, bus.endName, bus.start, bus.startName]);

  const placeName = useCallback((point: Coordinates): string => {
    for (const p of routePlaces) {
      if (metersBetween(point, p.point) <= NAMED_PLACE_METERS) return p.name;
    }
    return `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`;
  }, [routePlaces]);

  useEffect(() => {
    if (!canLoad) return;
    const controller = new AbortController();

    const dayList: number[] = [];
    let cursor = startOfDay(fromDay);
    const end = startOfDay(toDay);
    while (cursor.getTime() <= end.getTime() && dayList.length < MAX_RANGE_DAYS) {
      dayList.push(cursor.getTime());
      cursor = addDays(cursor, 1);
    }
    if (!dayList.length) return;

    const singleDay = dayList.length === 1;
    setHeaderText(
      singleDay
        ? `Trips on ${formatDate(dayList[0], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}`
        : `Trips from ${formatDate(dayList[0], { day: '2-digit', month: 'short' })} to ${formatDate(dayList[dayList.length - 1], { day: '2-digit', month: 'short', year: 'numeric' })}`,
    );
    setDays([]);
    setExpandedTrip(null);
    setLoading(true);
    setStatusText('Loading trips...');

    (async () => {
      const collected: DayTripsResult[] = [];
      let totalTrips = 0;
      let daysWithTrips = 0;
      let failedDays = 0;
      let totalMeters = 0;

      for (let i = 0; i < dayList.length; i++) {
        if (controller.signal.aborted) return;
        const dayStart = dayList[i];
        const nextDay = addDays(new Date(dayStart), 1).getTime();
        const toMs = Math.min(nextDay, Date.now());
        if (!singleDay) {
          setStatusText(`Loading day ${i + 1} of ${dayList.length}...`);
        }

        let res: DayTripsResult;
        try {
          const fixes = await transport.getPositions(bus.deviceId, new Date(dayStart), new Date(toMs), controller.signal);
          if (controller.signal.aborted) return;
          const found = findBusTrips(fixes, Date.now());
          const tripRows: TripRowData[] = found.map(trip => ({
            trip,
            startName: placeName(trip.start),
            endName: placeName(trip.end),
          }));
          res = { dayMs: dayStart, positions: fixes.length, trips: tripRows };
          if (tripRows.length > 0) {
            daysWithTrips += 1;
            totalTrips += tripRows.length;
            for (const r of tripRows) totalMeters += r.trip.meters;
          }
        } catch {
          if (controller.signal.aborted) return;
          failedDays += 1;
          res = { dayMs: dayStart, positions: 0, trips: [], error: 'The trips could not be loaded. Please try again.' };
        }
        collected.push(res);
        setDays([...collected]);
      }

      if (controller.signal.aborted) return;
      setLoading(false);

      let summary = '';
      if (singleDay) {
        const only = collected[0];
        const dStr = formatDate(dayList[0], { day: '2-digit', month: 'short', year: 'numeric' });
        if (only.error) summary = only.error;
        else if (!only.trips.length) {
          summary = only.positions === 0
            ? `No GPS data for this bus on ${dStr}. The bus may not have run, or its tracker was off.`
            : `The bus made no trips on ${dStr}.`;
        }
      } else if (totalTrips === 0) {
        summary = `The bus made no trips in these ${dayList.length} days.`;
      } else {
        summary = `${totalTrips} ${totalTrips === 1 ? 'trip' : 'trips'} on ${daysWithTrips} ${daysWithTrips === 1 ? 'day' : 'days'} · ${(totalMeters / 1000).toFixed(1)} km in all`;
      }
      if (!singleDay && failedDays > 0) {
        summary = `${summary ? summary + '\n' : ''}${failedDays} ${failedDays === 1 ? 'day' : 'days'} could not be loaded. Tap Show Trips to try again.`;
      }
      setStatusText(summary);
    })();

    return () => controller.abort();
  }, [bus.deviceId, canLoad, fromDay, placeName, revision, toDay, transport]);

  const maxToForFrom = useMemo(() => {
    const plus30 = addDays(fromDay, MAX_RANGE_DAYS - 1);
    return plus30.getTime() > today.getTime() ? today : plus30;
  }, [fromDay, today]);

  const onSelectDate = (picked: Date) => {
    if (pickerTarget === 'from') {
      setFromDay(picked);
      const maxTo = addDays(picked, MAX_RANGE_DAYS - 1);
      const clampedMax = maxTo.getTime() > today.getTime() ? today : maxTo;
      if (toDay.getTime() < picked.getTime()) setToDay(picked);
      else if (toDay.getTime() > clampedMax.getTime()) setToDay(clampedMax);
    } else if (pickerTarget === 'to') {
      setToDay(picked);
    }
    setPickerTarget(null);
  };

  const multiDay = days.length > 1;

  return (
    <ScrollView contentContainerStyle={styles.historyContent}>
      {/* Bus Info Card */}
      <View style={styles.historyCard}>
        <View style={styles.busTitleRow}>
          <Text style={styles.historyBusNum} numberOfLines={1}>{busNumberText(bus)}</Text>
          {bus.route ? <Text style={styles.busRoute} numberOfLines={1}>{'· ' + bus.route}</Text> : null}
        </View>
        {busPointsText(bus) ? (
          <Text style={styles.historyBusPoints} numberOfLines={2}>{busPointsText(bus)}</Text>
        ) : null}
      </View>

      {/* Date Range Card */}
      <View style={[styles.historyCard, { marginTop: 12 }]}>
        <View style={styles.dateRangeRow}>
          <Pressable
            disabled={!canLoad}
            onPress={() => setPickerTarget('from')}
            style={[styles.dateBox, !canLoad && styles.disabledBox]}
          >
            <Text style={styles.dateBoxLabel}>From</Text>
            <View style={styles.dateValueRow}>
              <Text style={styles.dateValue}>{formatDate(fromDay, { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
              <Ionicons name="calendar-outline" size={18} color={MUTED} />
            </View>
          </Pressable>

          <Pressable
            disabled={!canLoad}
            onPress={() => setPickerTarget('to')}
            style={[styles.dateBox, { marginLeft: 10 }, !canLoad && styles.disabledBox]}
          >
            <Text style={styles.dateBoxLabel}>To</Text>
            <View style={styles.dateValueRow}>
              <Text style={styles.dateValue}>{formatDate(toDay, { day: '2-digit', month: 'short', year: 'numeric' })}</Text>
              <Ionicons name="calendar-outline" size={18} color={MUTED} />
            </View>
          </Pressable>
        </View>

        <Pressable
          disabled={!canLoad}
          onPress={() => setRevision(v => v + 1)}
          style={[styles.showTripsBtn, !canLoad && styles.disabledBox]}
        >
          <Text style={styles.showTripsText}>Show Trips</Text>
        </Pressable>
        <Text style={styles.rangeHint}>Up to 31 days at a time, from the last 90 days.</Text>
      </View>

      {!canLoad ? (
        <Text style={styles.historyMessage}>
          {!bus.deviceId
            ? 'No GPS device is linked to this bus, so there is no trip history.'
            : 'Bus history is not set up for this account (the tracking login is missing).'}
        </Text>
      ) : (
        <>
          {headerText ? <Text style={styles.historyDayHeader}>{headerText}</Text> : null}

          {(loading || statusText) ? (
            <View style={styles.statusRow}>
              {loading && <ActivityIndicator size="small" color={NAVY} style={{ marginRight: 8 }} />}
              <Text style={styles.historyMessageInline}>{statusText}</Text>
            </View>
          ) : null}

          {days.map(dayRes => {
            const hasTrips = dayRes.trips.length > 0;
            const daySummary = dayRes.error
              ? 'could not be loaded'
              : !hasTrips
                ? dayRes.positions === 0 ? 'No GPS data' : 'No trips'
                : `${dayRes.trips.length} ${dayRes.trips.length === 1 ? 'trip' : 'trips'}`;
            return (
              <View key={dayRes.dayMs}>
                {multiDay && (
                  <Text style={[styles.multiDayHeader, hasTrips && styles.multiDayHeaderBold]}>
                    {formatDate(dayRes.dayMs, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                    {'  ·  '}
                    {daySummary}
                  </Text>
                )}
                {dayRes.trips.map((row, idx) => (
                  <View key={`${dayRes.dayMs}-${idx}`} style={styles.tripCard}>
                    <View style={styles.tripTitleRow}>
                      <Text style={styles.tripTitle}>{`Trip ${idx + 1}`}</Text>
                      {row.trip.inProgress && (
                        <View style={styles.inProgressBadge}>
                          <Text style={styles.inProgressText}>In progress</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.tripPointRow}>
                      <View style={[styles.tripDot, { backgroundColor: GREEN }]} />
                      <View style={styles.flex}>
                        <Text style={styles.tripPointLabel}>Start Point</Text>
                        <Text style={styles.tripPointValue} numberOfLines={2}>{row.startName}</Text>
                      </View>
                    </View>

                    <View style={[styles.tripPointRow, { marginTop: 10 }]}>
                      <View style={[styles.tripDot, { backgroundColor: row.trip.inProgress ? NAVY : RED }]} />
                      <View style={styles.flex}>
                        <Text style={styles.tripPointLabel}>{row.trip.inProgress ? 'Last Point' : 'End Point'}</Text>
                        <Text style={styles.tripPointValue} numberOfLines={2}>{row.endName}</Text>
                      </View>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expandedTrip === row.trip.start.time }}
                      style={styles.openMapsBtn}
                      onPress={() => setExpandedTrip(current => current === row.trip.start.time ? null : row.trip.start.time)}
                    >
                      <Ionicons name="map-outline" size={18} color={NAVY} />
                      <Text style={styles.openMapsText}>{expandedTrip === row.trip.start.time ? 'Hide trip map' : 'View trip map'}</Text>
                    </Pressable>
                    {expandedTrip === row.trip.start.time && (
                      <View style={styles.mapExpansion}>
                        <BusStreetMap start={row.trip.start} end={row.trip.end} startLabel={row.startName} endLabel={row.endName} trail={row.trip.trail} />
                      </View>
                    )}
                    <View style={styles.tripDivider} />

                    <View style={styles.tripMetaRow}>
                      <View style={styles.tripMetaCol}>
                        <Text style={styles.tripMetaLabel}>Date</Text>
                        <Text style={styles.tripMetaValue}>
                          {formatDate(row.trip.start.time, { day: '2-digit', month: 'short', year: 'numeric' })}
                        </Text>
                      </View>
                      <View style={styles.tripMetaCol}>
                        <Text style={styles.tripMetaLabel}>Start Time</Text>
                        <Text style={styles.tripMetaValue}>{formatTime(row.trip.start.time)}</Text>
                      </View>
                      <View style={styles.tripMetaCol}>
                        <Text style={styles.tripMetaLabel}>{row.trip.inProgress ? 'Last Update' : 'End Time'}</Text>
                        <Text style={styles.tripMetaValue}>{formatTime(row.trip.end.time)}</Text>
                      </View>
                    </View>

                    <View style={styles.tripMetaRow}>
                      <View style={styles.tripMetaCol}>
                        <Text style={styles.tripMetaLabel}>Average Speed</Text>
                        <Text style={styles.tripMetaValue}>{`${row.trip.averageSpeedKmh.toFixed(1)} km/h`}</Text>
                      </View>
                      <View style={styles.tripMetaCol}>
                        <Text style={styles.tripMetaLabel}>Distance</Text>
                        <Text style={styles.tripMetaValue}>{`${(row.trip.meters / 1000).toFixed(1)} km`}</Text>
                      </View>
                      <View style={styles.tripMetaCol}>
                        <Text style={styles.tripMetaLabel}>Duration</Text>
                        <Text style={styles.tripMetaValue}>{formatTripDuration(row.trip.durationMs)}</Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            );
          })}
        </>
      )}

      {pickerTarget && (
        <DatePickerModal
          title={pickerTarget === 'from' ? 'Select From Date' : 'Select To Date'}
          selected={pickerTarget === 'from' ? fromDay : toDay}
          minDate={pickerTarget === 'from' ? earliestDay : fromDay}
          maxDate={pickerTarget === 'from' ? today : maxToForFrom}
          onClose={() => setPickerTarget(null)}
          onSelect={onSelectDate}
        />
      )}
    </ScrollView>
  );
}

function DatePickerModal({
  title,
  selected,
  minDate,
  maxDate,
  onClose,
  onSelect,
}: {
  title: string;
  selected: Date;
  minDate: Date;
  maxDate: Date;
  onClose: () => void;
  onSelect: (d: Date) => void;
}) {
  const [cursorMonth, setCursorMonth] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));
  const year = cursorMonth.getFullYear();
  const month = cursorMonth.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));

  const minTime = startOfDay(minDate).getTime();
  const maxTime = startOfDay(maxDate).getTime();
  const selTime = startOfDay(selected).getTime();

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalCard} onPress={() => {}}>
          <Text style={styles.modalTitle}>{title}</Text>
          <View style={styles.monthHeader}>
            <Pressable onPress={() => setCursorMonth(new Date(year, month - 1, 1))} style={styles.monthArrow}>
              <Ionicons name="chevron-back" size={20} color={NAVY} />
            </Pressable>
            <Text style={styles.monthLabel}>
              {cursorMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </Text>
            <Pressable onPress={() => setCursorMonth(new Date(year, month + 1, 1))} style={styles.monthArrow}>
              <Ionicons name="chevron-forward" size={20} color={NAVY} />
            </Pressable>
          </View>
          <View style={styles.weekdaysRow}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => (
              <Text key={w} style={styles.weekdayText}>{w}</Text>
            ))}
          </View>
          <View style={styles.daysGrid}>
            {cells.map((cell, idx) => {
              if (!cell) return <View key={`empty-${idx}`} style={styles.dayCell} />;
              const t = cell.getTime();
              const disabled = t < minTime || t > maxTime;
              const isSelected = t === selTime;
              return (
                <Pressable
                  key={t}
                  disabled={disabled}
                  onPress={() => onSelect(cell)}
                  style={[
                    styles.dayCell,
                    isSelected && styles.dayCellSelected,
                  ]}
                >
                  <Text style={[
                    styles.dayCellText,
                    disabled && styles.dayCellDisabled,
                    isSelected && styles.dayCellSelectedText,
                  ]}>
                    {cell.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={onClose} style={styles.modalCancelBtn}>
            <Text style={styles.modalCancelText}>Cancel</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Notice({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.mutedCenter} accessibilityLiveRegion="polite">{text}</Text>
      {retry && (
        <Pressable accessibilityRole="button" onPress={retry} style={styles.retryBtn}>
          <Text style={styles.retryBtnText}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  flex: { flex: 1 },
  centerNoticeWrap: { flex: 1, padding: 16, justifyContent: 'center' },
  notice: { backgroundColor: Colors.surface, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 18, alignItems: 'center', gap: 12 },
  mutedCenter: { fontSize: 14, color: MUTED, textAlign: 'center', lineHeight: 20, fontFamily: Fonts.regular },
  retryBtn: { backgroundColor: NAVY, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  retryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14, fontFamily: Fonts.bold },

  // AllBuses / BusHistoryBuses
  searchPanel: { backgroundColor: PANEL, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.border },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    height: 48,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: INK, fontFamily: Fonts.regular },
  chipsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  chip: { borderRadius: 100, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '700', fontFamily: Fonts.bold },
  listContent: { padding: 16, paddingBottom: 28 },
  emptyListText: { fontSize: 14, color: MUTED, textAlign: 'center', marginTop: 40, fontFamily: Fonts.regular },
  busCardList: { backgroundColor: Colors.surface, borderRadius: 16, paddingHorizontal: 16, borderWidth: 1, borderColor: Colors.border },
  busRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 14, minHeight: 64 },
  busRowDivider: { borderTopWidth: 1, borderTopColor: Colors.borderLight },
  busRowPressed: { opacity: 0.7 },
  busTitleRow: { flexDirection: 'row', alignItems: 'center' },
  busNumber: { fontSize: 16, fontWeight: '700', color: INK, maxWidth: 190, fontFamily: Fonts.bold },
  busRoute: { flex: 1, fontSize: 13, color: SUB, marginLeft: 8, fontFamily: Fonts.regular },
  busPoints: { fontSize: 13, color: SUB, marginTop: 4, fontFamily: Fonts.regular },
  busCrew: { fontSize: 12, color: MUTED, marginTop: 3, fontFamily: Fonts.regular },
  busRightCol: { alignItems: 'flex-end', marginLeft: 10 },
  statusBadge: { borderRadius: 100, paddingHorizontal: 10, paddingVertical: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: '700', fontFamily: Fonts.bold },
  busSubName: { fontSize: 12, color: SUB, marginTop: 6, maxWidth: 110, fontFamily: Fonts.regular },

  // BusTrackingActivity
  trackingContent: { padding: 16, paddingBottom: 28, gap: 16 },
  trackingCard: { backgroundColor: Colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.border },
  trackingHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  yellowBusBadge: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#FFF2CE', alignItems: 'center', justifyContent: 'center' },
  trackingBusNumber: { fontSize: 16, fontWeight: '700', color: INK, fontFamily: Fonts.bold },
  statusPill: { alignSelf: 'flex-start', borderRadius: 100, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
  statusPillText: { fontSize: 12, fontWeight: '700', fontFamily: Fonts.bold },
  cardDivider: { height: 1, backgroundColor: Colors.borderLight, marginVertical: 16 },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricBox: { flex: 1, minWidth: 0, backgroundColor: Colors.surfaceElevated, borderRadius: 12, padding: 12, gap: 6, alignItems: 'flex-start' },
  metricValue: { fontSize: 19, lineHeight: 26, fontWeight: '700', color: INK, fontVariant: ['tabular-nums'], fontFamily: Fonts.bold },
  caption: { fontSize: 12, color: MUTED, fontFamily: Fonts.regular },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  contactName: { fontSize: 14, fontWeight: '700', color: INK, marginTop: 2, fontFamily: Fonts.bold },
  callBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: Colors.primaryUltraLight, alignItems: 'center', justifyContent: 'center' },
  callBtnDisabled: { opacity: 0.4 },
  mapOuterCard: { backgroundColor: Colors.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: Colors.border, gap: 12 },
  routeEndpointOverlay: { padding: 4 },
  endpointLabel: { fontSize: 11, letterSpacing: 0.8, color: MUTED, fontFamily: Fonts.semiBold },
  endpointRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  endpointDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  endpointDivider: { height: 1, backgroundColor: Colors.borderLight, marginLeft: 22, marginVertical: 12 },
  routeEndpointText: { fontSize: 14, lineHeight: 21, fontWeight: '600', color: NAVY, marginTop: 4, fontFamily: Fonts.semiBold },
  stopTimestamp: { marginTop: 8, gap: 3 },
  stopTime: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: INK, fontVariant: ['tabular-nums'], fontFamily: Fonts.semiBold },
  openMapsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.primaryUltraLight, borderRadius: 12, paddingVertical: 12, minHeight: 44 },
  openMapsText: { fontSize: 14, fontWeight: '700', color: NAVY, fontFamily: Fonts.bold },
  mutedNote: { fontSize: 13, color: MUTED, textAlign: 'center', paddingBottom: 4, fontFamily: Fonts.regular },
  mapExpansion: { marginTop: 12 },

  // BusHistoryActivity
  historyContent: { padding: 16, paddingBottom: 32 },
  historyCard: { backgroundColor: Colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.border },
  historyBusNum: { fontSize: 17, fontWeight: '700', color: INK, maxWidth: 200, fontFamily: Fonts.bold },
  historyBusPoints: { fontSize: 13, color: SUB, marginTop: 4, fontFamily: Fonts.regular },
  dateRangeRow: { flexDirection: 'row' },
  dateBox: { flex: 1, minWidth: 0, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: Colors.surfaceElevated },
  disabledBox: { opacity: 0.5 },
  dateBoxLabel: { fontSize: 11, color: MUTED, fontFamily: Fonts.regular },
  dateValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  dateValue: { fontSize: 14, fontWeight: '700', color: INK, fontFamily: Fonts.bold },
  showTripsBtn: { backgroundColor: Colors.primary, borderRadius: 12, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  showTripsText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', fontFamily: Fonts.bold },
  rangeHint: { fontSize: 11, color: '#8A94A8', marginTop: 8, fontFamily: Fonts.regular },
  historyDayHeader: { fontSize: 15, fontWeight: '700', color: INK, marginTop: 18, fontFamily: Fonts.bold },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, backgroundColor: Colors.primaryUltraLight, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: Colors.primaryLight },
  historyMessage: { fontSize: 14, color: MUTED, marginTop: 14, lineHeight: 20, fontFamily: Fonts.regular },
  historyMessageInline: { flex: 1, fontSize: 14, color: MUTED, lineHeight: 20, fontFamily: Fonts.regular },
  multiDayHeader: { fontSize: 14, color: MUTED, marginTop: 18, fontFamily: Fonts.regular },
  multiDayHeaderBold: { color: INK, fontWeight: '700', fontFamily: Fonts.bold },

  // item_bus_trip
  tripCard: { backgroundColor: Colors.surface, borderRadius: 16, padding: 16, marginTop: 12, borderWidth: 1, borderColor: Colors.border },
  tripTitleRow: { flexDirection: 'row', alignItems: 'center' },
  tripTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: INK, fontFamily: Fonts.bold },
  inProgressBadge: { backgroundColor: GREEN_BG, borderRadius: 100, paddingHorizontal: 10, paddingVertical: 3 },
  inProgressText: { fontSize: 11, fontWeight: '700', color: GREEN_TEXT, fontFamily: Fonts.bold },
  tripPointRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 12 },
  tripDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  tripPointLabel: { fontSize: 12, color: MUTED, marginLeft: 12, fontFamily: Fonts.regular },
  tripPointValue: { fontSize: 14, color: INK, marginLeft: 12, marginTop: 2, fontFamily: Fonts.regular },
  tripDivider: { height: 1, backgroundColor: Colors.borderLight, marginTop: 14 },
  tripMetaRow: { flexDirection: 'row', marginTop: 12 },
  tripMetaCol: { flex: 1 },
  tripMetaLabel: { fontSize: 11, color: MUTED, fontFamily: Fonts.regular },
  tripMetaValue: { fontSize: 14, fontWeight: '700', color: INK, marginTop: 2, fontFamily: Fonts.bold },

  // DatePickerModal
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: Colors.surface, borderRadius: 18, padding: 16 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: INK, marginBottom: 12, textAlign: 'center', fontFamily: Fonts.bold },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthArrow: { padding: 6 },
  monthLabel: { fontSize: 15, fontWeight: '700', color: INK, fontFamily: Fonts.bold },
  weekdaysRow: { flexDirection: 'row', marginBottom: 6 },
  weekdayText: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '600', color: MUTED, fontFamily: Fonts.semiBold },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.285%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  dayCellSelected: { backgroundColor: NAVY },
  dayCellText: { fontSize: 14, color: INK, fontWeight: '600', fontFamily: Fonts.semiBold },
  dayCellDisabled: { color: '#C5CDDC', fontWeight: '400', fontFamily: Fonts.regular },
  dayCellSelectedText: { color: '#FFFFFF', fontWeight: '700', fontFamily: Fonts.bold },
  modalCancelBtn: { alignSelf: 'flex-end', paddingHorizontal: 14, paddingVertical: 8, marginTop: 8 },
  modalCancelText: { fontSize: 14, fontWeight: '700', color: NAVY, fontFamily: Fonts.bold },
});
