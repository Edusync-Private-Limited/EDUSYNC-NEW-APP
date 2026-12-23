export interface ParsedAttachment {
  url: string;
  name: string;
  type: 'pdf' | 'image' | 'doc';
}

/**
 * Normalizes legacy Unicampus file URLs:
 * - Upgrades unencrypted http:// to https:// to prevent Android Cleartext traffic blocking.
 * - Rewrites deprecated hostnames (mservice.unicampus.in, ccmlivemservice.unicampus.in)
 *   which return 403 Forbidden to the live production server (appservlive.unicampus.in).
 * - Properly handles relative paths and URL-encodes special characters/spaces.
 */
export function normalizeAttachmentUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let url = rawUrl.trim();

  // Strip wrapping quotes or brackets
  url = url.replace(/^["'\[]+|["'\]]+$/g, '').trim();
  if (!url) return '';

  // 1. Rewrite deprecated/offline legacy hosts to the active production host
  url = url
    .replace(/^http:\/\/(www\.)?mservice\.unicampus\.in/i, 'https://appservlive.unicampus.in')
    .replace(/^https:\/\/(www\.)?mservice\.unicampus\.in/i, 'https://appservlive.unicampus.in')
    .replace(/^http:\/\/(www\.)?ccmlivemservice\.unicampus\.in/i, 'https://appservlive.unicampus.in')
    .replace(/^https:\/\/(www\.)?ccmlivemservice\.unicampus\.in/i, 'https://appservlive.unicampus.in')
    .replace(/^http:\/\/appservlive\.unicampus\.in/i, 'https://appservlive.unicampus.in');

  // 2. Upgrade any other http:// to https:// to prevent Android Cleartext HTTP blocks
  if (url.startsWith('http://')) {
    url = 'https://' + url.slice(7);
  }

  // 3. If relative path or bare filename, prefix with live base URL
  if (!url.startsWith('https://') && !url.startsWith('http://')) {
    url = `https://appservlive.unicampus.in${url.startsWith('/') ? '' : '/'}${url}`;
  }

  // 4. Encode spaces in path if not already encoded
  try {
    const parsed = new URL(url);
    // Keep pathname properly formatted
    url = parsed.toString();
  } catch (_) {
    url = url.replace(/ /g, '%20');
  }

  return url;
}

export function parseAttachments(fileUrlStr: string, namesStr?: string): ParsedAttachment[] {
  if (!fileUrlStr || typeof fileUrlStr !== 'string' || fileUrlStr.trim() === '') {
    return [];
  }

  // Split by comma, semicolon, pipe (|), or newline (\r, \n)
  const rawUrls = fileUrlStr
    .split(/[,;|\r\n]+/)
    .map(s => s.trim())
    .filter(s => s.length > 0 && s !== 'null' && s !== 'undefined');

  const rawNames = namesStr
    ? namesStr.split(/[,;|\r\n]+/).map(s => s.trim()).filter(Boolean)
    : [];

  return rawUrls.map((rawUrl, idx) => {
    const finalUrl = normalizeAttachmentUrl(rawUrl);

    // Determine Name
    let finalName = rawNames[idx] || '';
    if (!finalName) {
      try {
        const decoded = decodeURIComponent(rawUrl.split('/').pop()?.split('?')[0] || '');
        finalName = decoded || `Attachment_${idx + 1}`;
      } catch {
        finalName = rawUrl.split('/').pop()?.split('?')[0] || `Attachment_${idx + 1}`;
      }
    }

    // Determine Type
    const ext = (
      finalName.split('.').pop()?.toLowerCase() ||
      finalUrl.split('.').pop()?.split('?')[0]?.toLowerCase() ||
      ''
    ).trim();

    let fileType: 'pdf' | 'image' | 'doc' = 'doc';
    if (ext === 'pdf') {
      fileType = 'pdf';
    } else if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
      fileType = 'image';
    }

    return {
      url: finalUrl,
      name: finalName,
      type: fileType,
    };
  });
}
