import axios from 'axios';
import apiClient, { parseWcfResponse } from './client';
import type { User } from '../models/auth';

const campusService = '/campusservice/campusservice.svc';
const tracker = 'https://live.nextmyles.com/api';
const timeout = 15000;
export const BUS_POLL_MS = 3000;
export const BUS_STALE_MS = 5 * 60 * 1000;
export const LOOK_BACK_HOURS = 12;

// BusTrips constants (matching Alphores BusTrips.java)
export const GAP_ENDS_TRIP_MS = 900000; // 15 min
export const STOP_ENDS_TRIP_MS = 600000; // 10 min
export const IN_PROGRESS_MS = 600000; // 10 min
export const MIN_TRIP_METERS = 500;
export const MIN_TRIP_MS = 180000; // 3 min
export const MOVING_SPEED_KMH = 5.0;
export const NAMED_PLACE_METERS = 400;

type Row = Record<string, unknown>;

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface BusPosition extends Coordinates {
  time: number;
  speedKmh: number | null;
  motion: boolean | null;
  distanceMeters: number | null;
}

export interface Bus {
  id: string;
  vehicleId: string;
  vehicleNo: string;
  busName: string;
  registrationNo: string;
  deviceId: string;
  routeId: string;
  label: string;
  route: string;
  startName: string;
  endName: string;
  start: Coordinates | null;
  end: Coordinates | null;
  driverName: string;
  driverPhone: string;
  helperName: string;
  helperPhone: string;
  hasGps: boolean;
  hasRoute: boolean;
}

export interface BusTrip {
  trail: Coordinates[];
  start: BusPosition;
  end: BusPosition;
  inProgress: boolean;
  meters: number;
  maxSpeedKmh: number;
  averageSpeedKmh: number;
  durationMs: number;
}

function field(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const text = String(value).trim();
  return /^null$/i.test(text) ? '' : text;
}

function number(value: unknown) {
  const text = field(value);
  const parsed = text ? Number(text) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function coordinates(lat: unknown, lon: unknown): Coordinates | null {
  const latitude = number(lat);
  const longitude = number(lon);
  if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return null;
  }
  return latitude === 0 && longitude === 0 ? null : { latitude, longitude };
}

function normalizeBus(row: Row): Bus {
  const vehicleId = field(row.VehicleId);
  const vehicleNo = field(row.VehicleNo);
  const registrationNo = field(row.RegistrationNumber);
  const busName = field(row.BusName);
  const deviceId = field(row.VehicleDeviceId);
  const routeId = field(row.RouteID ?? row.RouteId);
  const route = field(row.RouteName);
  const label = vehicleNo || registrationNo || busName || route || 'Assigned school bus';
  return {
    id: vehicleId || deviceId || routeId || label,
    vehicleId,
    vehicleNo,
    busName,
    registrationNo,
    deviceId,
    routeId,
    label,
    route,
    startName: field(row.StartPointName),
    endName: field(row.EndPointName),
    start: coordinates(
      row.StartPointLatitude ?? row.StartLatitude ?? row.StartPointLat,
      row.StartPointLongitude ?? row.StartLongitude ?? row.StartPointLong ?? row.StartPointLng,
    ),
    end: coordinates(
      row.EndPointLatitude ?? row.EndLatitude ?? row.EndPointLat,
      row.EndPointLongitude ?? row.EndLongitude ?? row.EndPointLong ?? row.EndPointLng,
    ),
    driverName: field(row.DriverName),
    driverPhone: field(row.DriverMobileNo),
    helperName: field(row.CleanerName),
    helperPhone: field(row.CleanerMobileNo),
    hasGps: Boolean(deviceId),
    hasRoute: Boolean(routeId || route),
  };
}

// Matches BusAdapter.Bus.listFrom(): deduplicate by vehicleId (or lowercase number), preferring rows with a route.
function deduplicateBuses(buses: Bus[]): Bus[] {
  const busKey = (b: Bus) =>
    b.vehicleId ? `id:${b.vehicleId}` : (b.vehicleNo || b.registrationNo || b.busName || b.id).toLowerCase();
  const keysWithRoute = new Set<string>();
  for (const b of buses) {
    if (b.hasRoute) keysWithRoute.add(busKey(b));
  }
  return buses.filter(b => b.hasRoute || !keysWithRoute.has(busKey(b)));
}

/**
 * Loads assigned bus/fleet metadata and returns a NextMyles live GPS position loader.
 *
 * - **Method & Endpoint:**
 *   - `GET /campusservice/campusservice.svc/GetUserProfile/`
 *   - `GET /staffservice/StaffService.svc/GetGPSVehicleList/` (when `allowFleet` is `true`)
 *   - Returned `getPositions` calls `POST https://live.nextmyles.com/api/session` & `GET https://live.nextmyles.com/api/positions`
 * - **Auth & Roles:** WCF query-param identity + NextMyles session/Basic Auth; Student/Parent (`allowFleet = false`), Teacher/Staff/Admin (`allowFleet = true`)
 * - **Params:** `user: User` (required), `allowFleet: boolean` (required), `signal: AbortSignal` (required)
 * - **Success Response:** `Promise<{ buses: Bus[], fleetUnavailable: boolean, trackingConfigured: boolean, getPositions: (deviceId, from, to, signal) => Promise<BusPosition[]> }>`
 * - **Errors:** Propagates profile/401/403/abort errors; fleet list non-auth errors set `fleetUnavailable: true`
 * - **Used In:** `BusMapScreen.tsx`
 *
 * @example
 * const transport = await loadTransport(user, false, controller.signal);
 */
export async function loadTransport(user: User, allowFleet: boolean, signal: AbortSignal) {
  const partnerId = user.partner_id || user.school_id;
  const academicId = user.academic_year_id || '0';
  const { data } = await apiClient.get(campusService + '/GetUserProfile/', {
    params: { UserId: user.user_id, partnerId, acdemicId: academicId },
    signal,
  });
  const profileResponse = parseWcfResponse<{ Table1?: Row[]; Table?: Row[] }>(data);
  const row = profileResponse?.Table1?.[0] ?? profileResponse?.Table?.[0];
  const email = field(row?.NxtEmail);
  const password = field(row?.NxtPassword);

  const assigned = row && [row.VehicleDeviceId, row.RouteID, row.RouteId, row.VehicleNo, row.StartPointName].some(field)
    ? [normalizeBus(row)]
    : [];
  let buses = assigned;
  let fleetUnavailable = false;
  if (allowFleet) {
    try {
      const list = await apiClient.get('/staffservice/StaffService.svc/GetGPSVehicleList/', {
        params: { partnerId, academicyearid: academicId, strEmpID: '' },
        signal,
      });
      const result = parseWcfResponse<{ Table?: Row[] }>(list.data);
      if (Array.isArray(result?.Table)) {
        buses = deduplicateBuses(result.Table.filter(Boolean).map(normalizeBus).filter(bus => bus.id));
      } else {
        fleetUnavailable = true;
      }
    } catch (error) {
      if (signal.aborted || !axios.isAxiosError(error) || [401, 403].includes(error.response?.status ?? 0)) throw error;
      fleetUnavailable = true;
    }
  }

  return {
    buses,
    fleetUnavailable,
    trackingConfigured: Boolean(email && password),
    getPositions: createPositionLoader(email, password),
  };
}

function readPositions(payload: unknown, deviceId: string): BusPosition[] {
  const wrapped = payload as Record<string, unknown> | undefined;
  const rows = [payload, wrapped?.data, wrapped?.positions, wrapped?.result, wrapped?.items]
    .find(Array.isArray) as Row[] | undefined;
  if (!rows) throw new Error('The tracking provider returned an unreadable response.');

  const positions: BusPosition[] = [];
  for (const row of rows) {
    if (!row || field(row.deviceId) !== deviceId) continue;
    if (row.valid === false) continue;
    const point = coordinates(row.latitude ?? row.lat, row.longitude ?? row.lng ?? row.lon);
    const time = [row.fixTime, row.deviceTime, row.serverTime].map(value => Date.parse(field(value))).find(Number.isFinite);
    if (!point || time === undefined) continue;
    const speed = number(row.speed);
    const attrs = (row.attributes && typeof row.attributes === 'object' ? row.attributes : null) as Row | null;
    const rawMotion = attrs?.motion ?? row.motion;
    const motion = typeof rawMotion === 'boolean' ? rawMotion : null;
    const rawDist = attrs?.distance ?? row.distance;
    const distanceMeters = number(rawDist);
    positions.push({
      ...point,
      time,
      speedKmh: speed === null || speed < 0 ? null : speed * 1.852,
      motion,
      distanceMeters: distanceMeters !== null && distanceMeters >= 0 ? distanceMeters : null,
    });
  }
  return positions.sort((left, right) => left.time - right.time);
}

function createPositionLoader(email: string, password: string) {
  let signedIn = false;
  let useBasicAuth = false;
  return async (deviceId: string, from: Date, to: Date, signal: AbortSignal) => {
    if (!email || !password || !deviceId) return [];

    async function signIn() {
      const response = await axios.post(
        tracker + '/session',
        'email=' + encodeURIComponent(email) + '&password=' + encodeURIComponent(password),
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          withCredentials: true,
          timeout,
          signal,
        },
      );
      useBasicAuth = !response.headers?.['set-cookie'];
      signedIn = true;
    }

    async function requestPositions() {
      const { data } = await axios.get(tracker + '/positions', {
        params: { deviceId, from: from.toISOString(), to: to.toISOString() },
        headers: { Accept: 'application/json' },
        auth: useBasicAuth ? { username: email, password } : undefined,
        withCredentials: true,
        timeout,
        signal,
      });
      return readPositions(data, deviceId);
    }

    if (!signedIn) await signIn();
    try {
      return await requestPositions();
    } catch (error) {
      if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error;
      signedIn = false;
      await signIn();
      return requestPositions();
    }
  };
}

/**
 * Computes the great-circle distance in meters between two geographic coordinates (Haversine formula).
 *
 * - **Method & Endpoint:** N/A (pure utility)
 * - **Auth & Roles:** Any
 * - **Params:** `a: Coordinates` (required), `b: Coordinates` (required)
 * - **Success Response:** `number` (distance in meters)
 * - **Errors:** None
 * - **Used In:** `BusMapScreen.tsx`, `transport.ts` (`findBusTrips`)
 *
 * @example
 * const meters = metersBetween(busPos, stopPos);
 */
export function metersBetween(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinLon * sinLon;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Determines whether a GPS position fix represents a moving bus.
 *
 * - **Method & Endpoint:** N/A (pure utility)
 * - **Auth & Roles:** Any
 * - **Params:** `fix: BusPosition` (required)
 * - **Success Response:** `boolean` (`fix.motion` if non-null, else `speedKmh >= MOVING_SPEED_KMH`)
 * - **Errors:** None
 * - **Used In:** `transport.ts` (`findBusTrips`) — unused outside `src/api/`
 *
 * @example
 * if (isMoving(fix)) { ... }
 */
export function isMoving(fix: BusPosition): boolean {
  return fix.motion !== null ? fix.motion : (fix.speedKmh ?? 0) >= MOVING_SPEED_KMH;
}

// Exact port of BusTrips.find() from Alphores APK
/**
 * Segments chronological GPS fixes into discrete bus trips with distance, duration, and speed stats.
 *
 * - **Method & Endpoint:** N/A (pure utility)
 * - **Auth & Roles:** Any
 * - **Params:** `fixes: BusPosition[]` (required), `nowMs?: number` (optional, defaults to `Date.now()`)
 * - **Success Response:** `BusTrip[]`
 * - **Errors:** None
 * - **Used In:** `BusMapScreen.tsx`
 *
 * @example
 * const trips = findBusTrips(positions);
 */
export function findBusTrips(fixes: BusPosition[], nowMs = Date.now()): BusTrip[] {
  const trips: BusTrip[] = [];
  if (!fixes.length) return trips;

  const pushTrip = (startIdx: number, endIdx: number, inProgress: boolean) => {
    if (endIdx < startIdx) return;
    const start = fixes[startIdx];
    const end = fixes[endIdx];
    let meters = 0;
    let maxSpeedKmh = start.speedKmh ?? 0;
    for (let i = startIdx + 1; i <= endIdx; i++) {
      const prev = fixes[i - 1];
      const curr = fixes[i];
      meters += curr.distanceMeters !== null ? curr.distanceMeters : metersBetween(prev, curr);
      maxSpeedKmh = Math.max(maxSpeedKmh, curr.speedKmh ?? 0);
    }
    const durationMs = Math.max(0, end.time - start.time);
    if (inProgress || (meters >= MIN_TRIP_METERS && durationMs >= MIN_TRIP_MS)) {
      const averageSpeedKmh = durationMs > 0 ? (meters / 1000) / (durationMs / 3600000) : 0;
      trips.push({ trail: fixes.slice(startIdx, endIdx + 1), start, end, inProgress, meters, maxSpeedKmh, averageSpeedKmh, durationMs });
    }
  };

  let startIdx = -1;
  let stopIdx = -1;
  let lastIdx = -1;

  for (let i = 0; i < fixes.length; i++) {
    const fix = fixes[i];
    if (startIdx >= 0 && lastIdx >= 0 && fix.time - fixes[lastIdx].time >= GAP_ENDS_TRIP_MS) {
      pushTrip(startIdx, stopIdx >= 0 ? stopIdx : lastIdx, false);
      startIdx = -1;
      stopIdx = -1;
    }
    if (startIdx >= 0) {
      lastIdx = i;
      if (isMoving(fix)) {
        stopIdx = -1;
      } else {
        if (stopIdx < 0) stopIdx = i;
        if (fix.time - fixes[stopIdx].time >= STOP_ENDS_TRIP_MS) {
          pushTrip(startIdx, stopIdx, false);
          startIdx = -1;
          stopIdx = -1;
        }
      }
    } else if (isMoving(fix)) {
      startIdx = i;
      stopIdx = -1;
      lastIdx = i;
    }
  }

  if (startIdx >= 0) {
    pushTrip(startIdx, stopIdx >= 0 ? stopIdx : lastIdx, nowMs - fixes[lastIdx].time < IN_PROGRESS_MS);
  }
  return trips;
}

/**
 * Formats a trip duration in milliseconds into a human-readable string (e.g., `'12 min'` or `'1 h 05 min'`).
 *
 * - **Method & Endpoint:** N/A (pure utility)
 * - **Auth & Roles:** Any
 * - **Params:** `durationMs: number` (required)
 * - **Success Response:** `string`
 * - **Errors:** None
 * - **Used In:** `BusMapScreen.tsx`
 *
 * @example
 * const label = formatTripDuration(trip.durationMs);
 */
export function formatTripDuration(durationMs: number): string {
  const mins = Math.round(durationMs / 60000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

export interface DriverRoute {
  id: string;
  name: string;
  vehicle: string;
}

export interface DriverStop {
  id: string;
  name: string;
  pickup: string;
  drop: string;
}

async function driverRows(user: User, operation: string, params: Record<string, string>, signal: AbortSignal) {
  if (user.account_type !== 'DRIVER') throw new Error('This action requires a driver account.');
  const response = await apiClient.get(campusService + '/' + operation + '/', {
    params: { ...params, PartnerID: user.partner_id || user.school_id, AcademicYearID: user.academic_year_id || '0' },
    signal,
  });
  const result = parseWcfResponse<{ Table?: Row[] }>(response.data);
  if (!Array.isArray(result?.Table)) throw new Error('The school transport response could not be read.');
  return result.Table.filter(Boolean);
}

/**
 * Fetches all bus routes available to a signed-in driver account.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetRoutesList/`
 * - **Auth & Roles:** Requires `user.account_type === 'DRIVER'` + WCF query-param identity
 * - **Params:** `user: User` (required), `signal: AbortSignal` (required)
 * - **Success Response:** `Promise<DriverRoute[]>` (`Array<{ id, name, vehicle }>`)
 * - **Errors:** Throws `Error` if not a driver account, response table is invalid, or request fails; handled in `DriverTransportScreen.tsx`
 * - **Used In:** `DriverTransportScreen.tsx`
 *
 * @example
 * const routes = await loadDriverRoutes(user, controller.signal);
 */
export async function loadDriverRoutes(user: User, signal: AbortSignal): Promise<DriverRoute[]> {
  const rows = await driverRows(user, 'GetRoutesList', {}, signal);
  return rows.map(row => ({
    id: field(row.RouteId),
    name: field(row.RName) || field(row.RouteName),
    vehicle: [field(row.VehicleType), field(row.VehicleName)].filter(Boolean).join(' · '),
  })).filter(row => row.id && row.name);
}

/**
 * Fetches ordered pickup/drop stops for a specific bus route.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetLocationsByRouteId/`
 * - **Auth & Roles:** Requires `user.account_type === 'DRIVER'` + WCF query-param identity
 * - **Params:** `user: User` (required), `routeId: string` (required), `signal: AbortSignal` (required)
 * - **Success Response:** `Promise<DriverStop[]>` (`Array<{ id, name, pickup, drop }>`, sorted by `locationOrder`)
 * - **Errors:** Throws `Error` if not a driver account, response table is invalid, or request fails; handled in `DriverTransportScreen.tsx`
 * - **Used In:** `DriverTransportScreen.tsx`
 *
 * @example
 * const stops = await loadDriverStops(user, route.id, controller.signal);
 */
export async function loadDriverStops(user: User, routeId: string, signal: AbortSignal): Promise<DriverStop[]> {
  const rows = await driverRows(user, 'GetLocationsByRouteId', { RouteId: routeId }, signal);
  return rows.sort((a, b) => (number(a.locationOrder) ?? Infinity) - (number(b.locationOrder) ?? Infinity))
    .map(row => ({
      id: field(row.LocationId),
      name: field(row.Locations),
      pickup: field(row.PickupTime),
      drop: field(row.DropTime),
    })).filter(row => row.id && row.name);
}

/**
 * Fetches the list of student names assigned to a specific stop on a route.
 *
 * - **Method & Endpoint:** `GET /campusservice/campusservice.svc/GetStudentsDetails/`
 * - **Auth & Roles:** Requires `user.account_type === 'DRIVER'` + WCF query-param identity
 * - **Params:** `user: User` (required), `routeId: string` (required), `locationId: string` (required), `signal: AbortSignal` (required)
 * - **Success Response:** `Promise<string[]>` (student names)
 * - **Errors:** Throws `Error` if not a driver account, response table is invalid, or request fails; handled in `DriverTransportScreen.tsx`
 * - **Used In:** `DriverTransportScreen.tsx`
 *
 * @example
 * const students = await loadStopRoster(user, route.id, stop.id, controller.signal);
 */
export async function loadStopRoster(user: User, routeId: string, locationId: string, signal: AbortSignal): Promise<string[]> {
  const rows = await driverRows(user, 'GetStudentsDetails', { RouteId: routeId, LocationId: locationId }, signal);
  return rows.map(row => field(row.Name)).filter(Boolean);
}
