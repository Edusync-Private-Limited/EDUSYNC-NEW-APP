/**
 * Helper to dynamically check user and institution module access
 * matching the legacy UniCampus Dashboard.java AccessModules implementation.
 *
 * Example backend AccessModules:
 * " Analytics : Attendance : Communication : Events : Examination : Fee Details : Fee Management : Feed Back : Home Work : Time Table : Transport : Siblings"
 */

export function parseAccessModules(accessModulesString?: string | null): string[] {
  if (!accessModulesString || typeof accessModulesString !== 'string') return [];
  return accessModulesString
    .split(/[:;,]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function hasModuleAccess(
  userAccessModules: string[] | undefined | null,
  moduleKeywords: string[]
): boolean {
  if (!userAccessModules || userAccessModules.length === 0) {
    return false;
  }

  return moduleKeywords.some((keyword) => {
    const k = keyword.toLowerCase().trim();
    return userAccessModules.some((mod) => {
      const m = mod.toLowerCase().trim();
      return m === k || m.includes(k) || k.includes(m);
    });
  });
}

export function getTransportAccess(accessModules?: string | null, schoolName?: string) {
  // The Alphores dashboard includes both Bus Tracking and Bus History in every signed-in portal.
  if (schoolName && /\balphores\b/i.test(schoolName)) return { live: true, history: true };
  const modules = parseAccessModules(accessModules).map(name => name.replace(/[^a-z]/g, ''));
  const hasAnyTransport = modules.some(name =>
    ['transport', 'bus', 'bustracking', 'trackbus', 'allbuses', 'livetracking', 'bushistory', 'transporthistory'].includes(name),
  );
  return {
    live: hasAnyTransport,
    history: hasAnyTransport,
  };
}
