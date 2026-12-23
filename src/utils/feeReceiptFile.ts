import { Linking } from 'react-native';

/** Only a file link supplied with a payment record can be treated as a PDF receipt. */
export function getFeeReceiptUrl(record: Record<string, unknown> | null | undefined): string | null {
  if (!record) return null;
  for (const key of ['ReceiptUrl', 'ReceiptURL', 'ReceiptLink', 'ReceiptPdfUrl', 'ReceiptPDF', 'PDFUrl', 'PdfUrl', 'ReceiptFilePath']) {
    const value = record[key];
    if (typeof value === 'string' && /^https:\/\//i.test(value.trim())) return value.trim();
  }
  return null;
}

export async function viewFeeReceipt(url: string): Promise<void> {
  await Linking.openURL(url);
}

export async function saveFeeReceipt(url: string, receiptNo: string): Promise<void> {
  const FileSystem = await import('expo-file-system/legacy');
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) return;
  const temporary = `${FileSystem.cacheDirectory}fee-receipt-${Date.now()}.pdf`;
  try {
    const result = await FileSystem.downloadAsync(url, temporary);
    if (result.status !== 200) throw new Error('The receipt file could not be downloaded.');
    const content = await FileSystem.readAsStringAsync(temporary, { encoding: FileSystem.EncodingType.Base64 });
    const name = `Receipt-${receiptNo.replace(/[^a-zA-Z0-9_-]/g, '_') || 'payment'}.pdf`;
    const destination = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, name, 'application/pdf');
    await FileSystem.writeAsStringAsync(destination, content, { encoding: FileSystem.EncodingType.Base64 });
  } finally {
    await FileSystem.deleteAsync(temporary, { idempotent: true }).catch(() => undefined);
  }
}
