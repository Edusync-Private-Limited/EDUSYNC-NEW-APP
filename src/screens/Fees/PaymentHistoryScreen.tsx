import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { useAuthStore } from '../../state/authStore';
import { fetchDailyFeeExpenses, DailyFeeCollectionRecord } from '../../api/teacherPortal';
import { getFeeReceiptUrl, saveFeeReceipt, viewFeeReceipt } from '../../utils/feeReceiptFile';

export type PaymentReceipt = DailyFeeCollectionRecord;

export function PaymentHistoryScreen({ navigation }: AppScreenProps<'PaymentHistory'>) {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [receipts, setReceipts] = useState<PaymentReceipt[]>([]);

  const loadReceipts = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const data = await fetchDailyFeeExpenses(user.user_id);
      setReceipts(data);
    } catch (e) {
      console.warn('[PaymentHistoryScreen] Failed to load fee expenses/receipts:', e);
      setReceipts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReceipts();
  }, [user?.user_id]);

  const downloadReceipt = async (rec: PaymentReceipt) => {
    const url = getFeeReceiptUrl(rec.raw);
    if (!url) return;
    try {
      await saveFeeReceipt(url, rec.receiptNo);
      Alert.alert('Receipt saved', 'The PDF was saved to your selected folder.');
    } catch {
      Alert.alert('Download failed', 'Could not save the receipt from the server.');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Payment Receipts"
        onBackPress={() => navigation?.goBack()}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionHeading}>Recent Transactions ({receipts.length})</Text>

        {loading ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={{ marginTop: 12, color: Colors.textSecondary, fontSize: 13 }}>
              Loading fee collection records...
            </Text>
          </View>
        ) : receipts.length === 0 ? (
          <View style={{ padding: 40, alignItems: 'center' }}>
            <Ionicons name="receipt-outline" size={44} color={Colors.textMuted} />
            <Text style={{ marginTop: 12, color: Colors.textSecondary, fontSize: 15, fontWeight: '600' }}>
              No Fee Transactions Found
            </Text>
            <Text style={{ marginTop: 4, color: Colors.textMuted, fontSize: 12, textAlign: 'center' }}>
              No recent collection expenses or payment receipts recorded on the server for this user.
            </Text>
          </View>
        ) : (
          receipts.map((item) => (
          <View key={item.id} style={styles.receiptCard}>
            <View style={styles.cardTop}>
              <View style={styles.iconCircle}>
                <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
              </View>
              <View style={styles.receiptInfo}>
                <Text style={styles.receiptNo}>{item.receiptNo}</Text>
                <Text style={styles.studentName}>{item.studentName} · Roll #{item.rollNo}</Text>
              </View>
              <View style={styles.amountCol}>
                <Text style={styles.amountText}>₹{item.amount.toLocaleString()}</Text>
                <Text style={styles.modeText}>{item.paymentMode}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.cardBottom}>
              <View>
                <Text style={styles.termText}>{item.term}</Text>
                <Text style={styles.dateText}>{item.date}</Text>
              </View>

              {getFeeReceiptUrl(item.raw) && <TouchableOpacity style={styles.downloadBtn} onPress={() => viewFeeReceipt(getFeeReceiptUrl(item.raw)!).catch(() => Alert.alert('Unable to open receipt'))}>
                <Ionicons name="eye-outline" size={14} color={Colors.primary} />
                <Text style={styles.downloadBtnText}>View</Text>
              </TouchableOpacity>}
              {getFeeReceiptUrl(item.raw) && <TouchableOpacity
                style={styles.downloadBtn}
                onPress={() => downloadReceipt(item)}
              >
                <Ionicons name="download-outline" size={14} color={Colors.primary} />
                <Text style={styles.downloadBtnText}>PDF</Text>
              </TouchableOpacity>}
            </View>
          </View>
        )))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.md,
  },
  sectionHeading: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontFamily: Fonts.bold,
  },
  receiptCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptInfo: {
    flex: 1,
  },
  receiptNo: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  studentName: {
    fontSize: Typography.size.xs,
    color: Colors.textSecondary,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  amountCol: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: Typography.size.base,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  modeText: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.sm,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  termText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  dateText: {
    fontSize: Typography.size.xs,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  downloadBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
});
