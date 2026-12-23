import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  ActivityIndicator,
  RefreshControl,
  Linking,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import { recentFirst } from '../../utils/recentFirst';
import {
  fetchStudentFeeDues,
  fetchStudentFeePayments,
  fetchBusinessRules,
  initiateGatewayPayment,
  FeeDueRecord,
  FeePaymentRecord,
  GatewayInitiateResponse,
} from '../../api/studentPortal';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { getFeeReceiptUrl, saveFeeReceipt, viewFeeReceipt } from '../../utils/feeReceiptFile';

interface ExtendedFeeDueItem extends FeeDueRecord {
  dueAmount: number;
  isSelected: boolean;
  payingAmount: number;
}

export function StudentFeesScreen(props: AppScreenProps<'StudentFees'>) {
  const { user } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'dues' | 'payments'>('dues');

  // Fee Dues State
  const [duesList, setDuesList] = useState<ExtendedFeeDueItem[]>([]);
  const [paymentsList, setPaymentsList] = useState<FeePaymentRecord[]>([]);

  // Payment Options Modal
  const [payOptionsVisible, setPayOptionsVisible] = useState(false);
  const [isInitiatingPayment, setIsInitiatingPayment] = useState(false);

  // WebView Checkout State (1Pay, Easebuzz, Paytm)
  const [checkoutConfig, setCheckoutConfig] = useState<{
    url: string;
    method: 'GET' | 'POST';
    body?: string;
    gatewayData?: GatewayInitiateResponse;
  } | null>(null);

  // Success / Alert Dialog
  const [successDialog, setSuccessDialog] = useState<{
    visible: boolean;
    title: string;
    message: string;
    refNo?: string;
    amount?: string;
  }>({ visible: false, title: '', message: '' });

  // Receipt Viewer Modal
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<FeePaymentRecord | null>(null);
  const [downloadSuccessMsg, setDownloadSuccessMsg] = useState<string | null>(null);

  // Load Fee Data from Server with resilient fallbacks
  const loadFeeData = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const admNo = user.admission_no || user.enrollment_no || user.user_id;
      const partnerId = user.school_id || user.partner_id || '0';
      const academicYearId = user.academic_year_id ?? '0';

      const [duesResult, paymentsResult] = await Promise.allSettled([
        fetchStudentFeeDues(admNo, partnerId, academicYearId, user.user_id),
        fetchStudentFeePayments(user.user_id, partnerId, academicYearId, admNo),
      ]);
      const rawDues: FeeDueRecord[] = duesResult.status === 'fulfilled' ? duesResult.value : [];
      const rawPayments: FeePaymentRecord[] = paymentsResult.status === 'fulfilled' ? paymentsResult.value : [];
      if (duesResult.status === 'rejected') console.warn('[StudentFeesScreen] Error fetching dues:', duesResult.reason);
      if (paymentsResult.status === 'rejected') console.warn('[StudentFeesScreen] Error fetching payments:', paymentsResult.reason);

      // Map raw dues to selectable table items
      const mappedDues: ExtendedFeeDueItem[] = (rawDues || []).map((item, idx) => {
        const headAmount = Number(item.HeadAmount ?? item.TotalAmount ?? item.Amount ?? 0);
        const amountPaid = Number(item.AmountPaid ?? item.Paid ?? 0);
        const due = item.Balance !== undefined
          ? Number(item.Balance)
          : Math.max(0, headAmount - amountPaid);

        return {
          ...item,
          dueAmount: due,
          payingAmount: due,
          // Select by default if has pending balance
          isSelected: due > 0 && idx === 0,
        };
      });

      setDuesList(mappedDues);
      setPaymentsList(rawPayments || []);
    } catch (err: any) {
      console.error('[StudentFeesScreen] Failed to load fee data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFeeData();
  }, [user?.user_id, user?.school_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadFeeData();
  };

  // Toggle Select All
  const selectableItems = duesList.filter((d) => d.dueAmount > 0);
  const areAllSelected = selectableItems.length > 0 && selectableItems.every((d) => d.isSelected);
  const toggleSelectAll = () => {
    const nextState = !areAllSelected;
    setDuesList((prev) =>
      prev.map((item) => (item.dueAmount > 0 ? { ...item, isSelected: nextState } : item))
    );
  };

  // Selected Total & Items
  const selectedItems = useMemo(() => duesList.filter((d) => d.isSelected && d.dueAmount > 0), [duesList]);
  const totalSelectedAmount = useMemo(
    () => selectedItems.reduce((acc, curr) => acc + (curr.payingAmount || 0), 0),
    [selectedItems]
  );
  const totalDueAll = useMemo(
    () => duesList.reduce((acc, curr) => acc + curr.dueAmount, 0),
    [duesList]
  );
  const totalPaidAll = useMemo(
    () => paymentsList.reduce((acc, curr) => acc + (Number(curr.PaidAmount) || 0), 0),
    [paymentsList]
  );
  const totalAnnualFee = totalDueAll + totalPaidAll;

  // Execute Payment Gateway Checkout
  const handleProceedToPayment = async () => {
    if (!user) return;
    if (selectedItems.length === 0 || totalSelectedAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please select a fee due to proceed.');
      return;
    }

    try {
      setIsInitiatingPayment(true);
      const partnerId = user.school_id || user.partner_id || '0';
      const academicYearId = user.academic_year_id ?? '0';
      const studentName = user.name || 'Student';

      // 1. Resolve institution gateway rules
      const firstItem = selectedItems[0] as any;
      let pgmId = firstItem?.PGMId || firstItem?.pgmID || firstItem?.PGMID || '';
      let pgType = firstItem?.pgtype || firstItem?.pgTypes || firstItem?.PGType || firstItem?.PGTypes || '';

      if (!pgmId || !pgType) {
        try {
          const rules = await fetchBusinessRules(partnerId);
          if (!pgmId && rules.pgmID) {
            pgmId = rules.pgmID.toString();
          }
          if (!pgType && rules.pgTypes) {
            pgType = rules.pgTypes.toString();
          }
        } catch (_) {}
      }

      const feeItemsEncoded = selectedItems
        .map((item) => {
          const headId = (item as any).HeadID || item.FeeDueID || item.id || '0';
          const dueId = item.FeeDueID || item.id || '0';
          return `${headId}-${dueId}-${item.payingAmount}-0-0.0-0.0`;
        })
        .join('#');

      // 2. Initiate Payment Details via backend WCF service
      const res = await initiateGatewayPayment({
        partnerId,
        academicYearId,
        studentName,
        amount: totalSelectedAmount.toString(),
        feeHeadIdDueIdPayingAmount: feeItemsEncoded,
        studentId: user.user_id,
        mobile: (user as any).mobile || (user as any).mobile_no || (user as any).phone || '9999999999',
        email: (user as any).email || (user as any).email_id || 'student@unicampus.in',
        admissionNo: user.admission_no || user.enrollment_no || user.user_id,
        pgmId,
        pgTypes: pgType,
      });

      if (!res.PaymentTransactionID && !res.paytmChecksum && !res.accessToken) {
        Alert.alert('Payment Initiation Failed', 'Unable to retrieve payment transaction from gateway.');
        return;
      }

      // 3. Prepare WebView checkout configuration
      const detectedPg = (res.pgtype || pgType || '').toUpperCase();
      setPayOptionsVisible(false);

      if (detectedPg.includes('1PAY') || detectedPg.includes('ONEPAY')) {
        const postBody = `merchantId=${encodeURIComponent(res.MerchantID || '')}&reqData=${encodeURIComponent(res.paytmChecksum || '')}`;
        setCheckoutConfig({
          url: 'https://pay.1pay.in/payment/payprocessorV2',
          method: 'POST',
          body: postBody,
          gatewayData: res,
        });
      } else if (detectedPg.includes('EASEBUZZ') || detectedPg.includes('EASE')) {
        const token = res.accessToken || res.paytmChecksum || '';
        if (token) {
          setCheckoutConfig({
            url: `https://pay.easebuzz.in/pay/${token}`,
            method: 'GET',
            gatewayData: res,
          });
        } else {
          Alert.alert('Payment Error', 'Easebuzz payment token was not returned by server.');
        }
      } else {
        // Paytm / Generic Gateway Checkout
        const postBody = `MID=${encodeURIComponent(res.MerchantID || '')}&CHECKSUMHASH=${encodeURIComponent(res.paytmChecksum || '')}&TXN_AMOUNT=${encodeURIComponent(totalSelectedAmount.toString())}&ORDER_ID=${encodeURIComponent(res.PaymentTransactionID || '')}`;
        setCheckoutConfig({
          url: 'https://securegw.paytm.in/theia/processTransaction',
          method: 'POST',
          body: postBody,
          gatewayData: res,
        });
      }
    } catch (err: any) {
      console.error('Payment checkout exception:', err);
      Alert.alert('Payment Failed', err.message || 'Unable to initiate payment gateway checkout.');
    } finally {
      setIsInitiatingPayment(false);
    }
  };

  // Handle WebView Navigation and UPI Intent links
  const handleWebViewNavStateChange = async (navState: WebViewNavigation) => {
    const url = navState.url || '';

    // 1. Check for native UPI Intent links
    if (
      url.startsWith('upi://') ||
      url.startsWith('tez://') ||
      url.startsWith('phonepe://') ||
      url.startsWith('paytmmp://') ||
      url.startsWith('bhim://')
    ) {
      try {
        const supported = await Linking.canOpenURL(url);
        if (supported) {
          await Linking.openURL(url);
        } else {
          Alert.alert('UPI App Not Found', 'Please install Google Pay, PhonePe, or Paytm to complete UPI payment.');
        }
      } catch (e) {
        console.warn('Failed to open native UPI URL:', e);
      }
      return false;
    }

    // 2. Check for Gateway Failure / Cancel / Pending Callbacks FIRST
    const lowerUrl = url.toLowerCase();
    if (
      lowerUrl.includes('status=fail') ||
      lowerUrl.includes('status=cancel') ||
      lowerUrl.includes('status=pending') ||
      lowerUrl.includes('easebuzz/fail') ||
      lowerUrl.includes('easebuzz/cancel') ||
      lowerUrl.includes('txn_cancel') ||
      lowerUrl.includes('txn_failure') ||
      lowerUrl.includes('cancelled')
    ) {
      setCheckoutConfig(null);
      Alert.alert('Transaction Cancelled', 'Your payment was cancelled, declined, or is pending.');
      return;
    }

    // 3. Check for Gateway Success / Return Callbacks
    if (
      lowerUrl.includes('response') ||
      lowerUrl.includes('status=success') ||
      lowerUrl.includes('txnid') ||
      lowerUrl.includes('paymentstatus') ||
      lowerUrl.includes('easebuzz/success') ||
      lowerUrl.includes('payprocessorv2/return')
    ) {
      // Complete transaction attempt
      const currentConfig = checkoutConfig;
      setCheckoutConfig(null);

      // Verify payment by fetching the latest fee dues
      if (user) {
        Alert.alert(
          'Verifying Payment',
          'Please wait while we confirm the transaction with the school server...',
          [],
          { cancelable: false }
        );

        try {
          const admNo = user.admission_no || user.enrollment_no || user.user_id;
          const partnerId = user.school_id || user.partner_id || '0';
          const academicYearId = user.academic_year_id ?? '0';

          const freshDues = await fetchStudentFeeDues(admNo, partnerId, academicYearId, user.user_id);

          // Check if the previously selected fees are now paid (removed from dues or balance is 0)
          let isFullyPaid = true;
          for (const fee of selectedItems) {
            const freshFee = freshDues.find(f => f.FeeDueID === fee.FeeDueID);
            if (freshFee && Number(freshFee.Balance ?? freshFee.Amount ?? 0) > 0) {
              isFullyPaid = false;
              break;
            }
          }

          if (isFullyPaid) {
            setSuccessDialog({
              visible: true,
              title: 'Payment Successful!',
              message: 'Your fee payment has been confirmed by the school billing server.',
              refNo: currentConfig?.gatewayData?.generatedReceiptNo || currentConfig?.gatewayData?.PaymentTransactionID,
              amount: `₹${totalSelectedAmount.toLocaleString()}`,
            });
          } else {
            Alert.alert('Payment Pending / Failed', 'The payment is currently pending or failed. Please check your transaction history later.');
          }
        } catch (err) {
          Alert.alert('Verification Delayed', 'Payment may have succeeded but we could not verify it immediately. Please check your receipts later.');
        }
      }

      // Reload real fee dues & payment receipts
      loadFeeData();
    }
  };

  // View Receipt
  const handleViewReceipt = (receipt: FeePaymentRecord) => {
    setActiveReceipt(receipt);
    setDownloadSuccessMsg(null);
    setReceiptModalVisible(true);
  };

  const handleDownloadReceipt = async () => {
    const url = getFeeReceiptUrl(activeReceipt as Record<string, unknown> | null);
    if (!url) return;
    try {
      await saveFeeReceipt(url, activeReceipt?.ReceiptNo || 'payment');
      setDownloadSuccessMsg('Receipt saved to the selected folder.');
    } catch {
      Alert.alert('Download failed', 'Could not save the receipt from the server.');
    }
  };

  const studentNameDisplay = user?.name || 'Student';
  const studentMetaDisplay = `Class: ${user?.class_name || 'N/A'} · Adm: ${user?.admission_no || user?.enrollment_no || user?.user_id || 'N/A'}`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader title="School Fees" onBackPress={() => props.navigation?.goBack()} />
      {/* ── 1. Top Student Overview Card ── */}
      <View style={styles.overviewCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.studentAvatar}>
            <Ionicons name="person" size={20} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.studentLabel} numberOfLines={1}>
              {studentNameDisplay}
            </Text>
            <Text style={styles.sessionLabel} numberOfLines={1}>
              {studentMetaDisplay}
            </Text>
          </View>
          <View style={[styles.statusTag, totalDueAll === 0 ? styles.tagPaid : styles.tagDue]}>
            <Ionicons
              name={totalDueAll === 0 ? 'checkmark-circle' : 'alert-circle'}
              size={14}
              color={totalDueAll === 0 ? '#16A34A' : '#D97706'}
            />
            <Text style={[styles.statusTagText, totalDueAll === 0 ? styles.textPaid : styles.textDue]}>
              {totalDueAll === 0 ? 'ALL PAID' : 'PENDING'}
            </Text>
          </View>
        </View>

        {/* 3 Metrics Row */}
        <View style={styles.numbersRow}>
          <View style={styles.numCol}>
            <Text style={styles.numLabel}>Total Fees</Text>
            <Text style={styles.numVal}>₹{totalAnnualFee.toLocaleString()}</Text>
          </View>
          <View style={styles.numCol}>
            <Text style={styles.numLabel}>Paid</Text>
            <Text style={[styles.numVal, { color: '#16A34A' }]}>
              ₹{totalPaidAll.toLocaleString()}
            </Text>
          </View>
          <View style={styles.numCol}>
            <Text style={styles.numLabel}>Balance Due</Text>
            <Text
              style={[
                styles.numVal,
                { color: totalDueAll > 0 ? '#DC2626' : '#16A34A', fontWeight: '800' },
              ]}
            >
              ₹{totalDueAll.toLocaleString()}
            </Text>
          </View>
        </View>

        {totalDueAll === 0 && !loading && (
          <View style={styles.allPaidBanner}>
            <Ionicons name="checkmark-done-circle" size={18} color="#16A34A" />
            <Text style={styles.allPaidText}>All fee dues for this session are settled.</Text>
          </View>
        )}
      </View>

      {/* ── 2. Segmented Tabs ── */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'dues' && styles.tabButtonActive]}
          onPress={() => setActiveTab('dues')}
        >
          <Ionicons
            name="wallet-outline"
            size={16}
            color={activeTab === 'dues' ? Colors.primary : Colors.textMuted}
          />
          <Text style={[styles.tabText, activeTab === 'dues' && styles.tabTextActive]}>
            Pending Dues
          </Text>
          {selectableItems.length > 0 && (
            <View style={styles.tabCountBadge}>
              <Text style={styles.tabCountText}>{selectableItems.length}</Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'payments' && styles.tabButtonActive]}
          onPress={() => setActiveTab('payments')}
        >
          <Ionicons
            name="receipt-outline"
            size={16}
            color={activeTab === 'payments' ? Colors.primary : Colors.textMuted}
          />
          <Text style={[styles.tabText, activeTab === 'payments' && styles.tabTextActive]}>
            Payment History
          </Text>
          {paymentsList.length > 0 && (
            <View style={[styles.tabCountBadge, { backgroundColor: '#E1E9FF' }]}>
              <Text style={[styles.tabCountText, { color: Colors.primary }]}>
                {paymentsList.length}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── 3. Main Content Area ── */}
      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching fee records from school server...</Text>
        </View>
      ) : activeTab === 'dues' ? (
        <View style={{ flex: 1 }}>
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          >
            {duesList.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="checkmark-done" size={32} color="#16A34A" />
                </View>
                <Text style={styles.emptyTitle}>No Pending Fee Dues</Text>
                <Text style={styles.emptySub}>
                  You have cleared all fee dues for the current academic session. Any new term dues will appear here automatically.
                </Text>
                <TouchableOpacity style={styles.refreshEmptyBtn} onPress={loadFeeData}>
                  <Ionicons name="refresh" size={16} color={Colors.primary} />
                  <Text style={styles.refreshEmptyBtnText}>Refresh Data</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                {/* Select All Row */}
                {selectableItems.length > 0 && (
                  <View style={styles.selectAllBar}>
                    <TouchableOpacity
                      style={styles.selectAllToggle}
                      onPress={toggleSelectAll}
                    >
                      <View style={[styles.checkboxCircle, areAllSelected && styles.checkboxCircleActive]}>
                        {areAllSelected && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                      </View>
                      <Text style={styles.selectAllText}>Select All Dues</Text>
                    </TouchableOpacity>
                    <Text style={styles.selectedCountText}>
                      {selectedItems.length} of {selectableItems.length} selected
                    </Text>
                  </View>
                )}

                {/* Fee Due Cards */}
                {duesList.map((item, idx) => {
                  const isPaid = item.dueAmount === 0;

                  return (
                    <View
                      key={item.id || idx}
                      style={[
                        styles.feeItemCard,
                        isPaid && styles.feeItemCardPaid,
                        { borderColor: isPaid ? '#E3E8F0' : '#E0E7FF', borderWidth: 1 }
                      ]}
                    >
                      <View style={styles.feeCardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.feeHeadTitle} numberOfLines={1}>
                            {item.SubHead || item.HeadName || item.TermName || 'Tuition Fee'}
                          </Text>
                          <Text style={{ fontSize: 13, color: Colors.textMuted, marginTop: 4 }}>
                            Academic Year: {(user as any)?.academic_year || user?.academic_year_id || 'Current Session'}
                          </Text>
                          <View style={styles.dueDateBadge}>
                            <Ionicons name="calendar-outline" size={12} color="#526078" />
                            <Text style={styles.dueDateText}>
                              Due: {item.DueDate || 'N/A'}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.feeCardAmountCol}>
                          <Text style={[styles.dueBalanceText, { fontSize: 20 }]}>
                            ₹{item.dueAmount.toLocaleString()}
                          </Text>
                          <View
                            style={[
                              styles.dueStatusPill,
                              isPaid ? styles.dueStatusPillPaid : styles.dueStatusPillPending,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dueStatusText,
                                isPaid ? styles.dueStatusTextPaid : styles.dueStatusTextPending,
                              ]}
                            >
                              {isPaid ? 'PAID' : 'PENDING'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Fee Breakdown Footer */}
                      <View style={styles.feeCardDivider} />
                      <View style={[styles.feeCardBottom, { justifyContent: 'space-between' }]}>
                        <View style={{ flex: 1, flexDirection: 'row', gap: 12 }}>
                          <View>
                            <Text style={{ fontSize: 11, color: Colors.textMuted }}>Total</Text>
                            <Text style={styles.feeBreakdownText}>
                              ₹{Number(item.TotalAmount || item.Amount || 0).toLocaleString()}
                            </Text>
                          </View>
                          <View>
                            <Text style={{ fontSize: 11, color: Colors.textMuted }}>Paid</Text>
                            <Text style={styles.feeBreakdownText}>
                              ₹{Number(item.AmountPaid || item.Paid || 0).toLocaleString()}
                            </Text>
                          </View>
                        </View>
                        
                        {!isPaid && (
                          <TouchableOpacity
                            style={{
                              backgroundColor: Colors.primary,
                              paddingHorizontal: 20,
                              paddingVertical: 8,
                              borderRadius: 6,
                            }}
                            activeOpacity={0.8}
                            onPress={() => {
                              // Select only this item
                              setDuesList((prev) =>
                                prev.map((d, i) => ({ ...d, isSelected: i === idx }))
                              );
                              setPayOptionsVisible(true);
                            }}
                          >
                            <Text style={{ color: '#FFF', fontSize: 14, fontWeight: '600' }}>Pay Now</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })}
              </>
            )}
          </ScrollView>
        </View>
      ) : (
        /* ── Payments History Tab ── */
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {paymentsList.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={[styles.emptyIconCircle, { backgroundColor: '#F0F4FF' }]}>
                <Ionicons name="receipt" size={32} color={Colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No Payment Receipts</Text>
              <Text style={styles.emptySub}>
                When fee payments are made online or via the school counter, official receipts will be listed here.
              </Text>
              <TouchableOpacity style={styles.refreshEmptyBtn} onPress={loadFeeData}>
                <Ionicons name="refresh" size={16} color={Colors.primary} />
                <Text style={styles.refreshEmptyBtnText}>Refresh</Text>
              </TouchableOpacity>
            </View>
          ) : (
            recentFirst(paymentsList, (rec) => rec.ReceiptDate || rec.PaymentDate || rec.Date).map((rec, idx) => (
              <View key={rec.TransactionID || rec.ReceiptNo || idx} style={styles.historyCard}>
                <View style={styles.historyCardHeader}>
                  <View style={styles.receiptPill}>
                    <Ionicons name="receipt-outline" size={12} color={Colors.primary} />
                    <Text style={styles.receiptPillText}>
                      {rec.ReceiptNo || `REC-${idx + 1001}`}
                    </Text>
                  </View>
                  <View style={styles.historyDateRow}>
                    <Ionicons name="calendar-outline" size={12} color="#526078" />
                    <Text style={styles.historyDateText}>
                      {rec.ReceiptDate || rec.Date || 'Recent'}
                    </Text>
                  </View>
                </View>

                <View style={styles.historyCardBody}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyFeeHeadText}>
                      {rec.TermName || rec.FeeHeadName || 'Fee Installment'}
                    </Text>
                    <View style={styles.historyModeTag}>
                      <Ionicons name="checkmark-circle" size={12} color="#16A34A" />
                      <Text style={styles.historyModeText}>
                        {rec.PaymentMode || 'Online Payment'}
                      </Text>
                    </View>
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.historyPaidAmount}>
                      ₹{Number(rec.PaidAmount || 0).toLocaleString()}
                    </Text>
                    <Text style={styles.historyPaidLabel}>Paid Amount</Text>
                  </View>
                </View>

                <View style={styles.historyCardFooter}>
                  <TouchableOpacity
                    style={styles.viewReceiptBtn}
                    onPress={() => handleViewReceipt(rec)}
                  >
                    <Ionicons name="document-text-outline" size={14} color={Colors.primary} />
                    <Text style={styles.viewReceiptBtnText}>View Receipt</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* ── Payment Options Modal ── */}
      <Modal
        visible={payOptionsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPayOptionsVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.paymentOptionsCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Fee Checkout</Text>
                <Text style={styles.modalSub}>Secure payment gateway</Text>
              </View>
              <TouchableOpacity
                onPress={() => setPayOptionsVisible(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#526078" />
              </TouchableOpacity>
            </View>

            {/* Breakdown box */}
            <View style={styles.modalBreakdownBox}>
              <View style={styles.modalBreakdownRow}>
                <Text style={styles.breakdownLabel}>Student</Text>
                <Text style={styles.breakdownValue}>{studentNameDisplay}</Text>
              </View>
              
              <View style={[styles.modalBreakdownRow, { borderBottomWidth: 0, paddingBottom: 4 }]}>
                <Text style={styles.breakdownLabel}>Fee Heads (Edit to pay partially)</Text>
              </View>
              {selectedItems.map((s, idx) => (
                <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingHorizontal: 16 }}>
                  <Text style={{ flex: 1, fontSize: 13, color: '#334155' }}>{s.SubHead || s.HeadName}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ fontSize: 13, color: '#526078', marginRight: 4 }}>₹</Text>
                    <TextInput
                      style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 4, paddingVertical: 4, paddingHorizontal: 8, width: 80, textAlign: 'right', fontSize: 13, color: '#17243A' }}
                      keyboardType="numeric"
                      value={s.payingAmount.toString()}
                      onChangeText={(val) => {
                        const num = parseFloat(val);
                        const validNum = isNaN(num) ? 0 : (num > s.dueAmount ? s.dueAmount : num);
                        
                        setDuesList(prev => prev.map(item => 
                          (item === s) 
                            ? { ...item, payingAmount: validNum } 
                            : item
                        ));
                      }}
                    />
                  </View>
                </View>
              ))}

              <View style={styles.breakdownDivider} />
              <View style={styles.modalBreakdownRow}>
                <Text style={styles.breakdownTotalLabel}>Total Payable</Text>
                <Text style={styles.breakdownTotalValue}>
                  ₹{totalSelectedAmount.toLocaleString()}
                </Text>
              </View>
            </View>

            {/* Gateway Security Badge */}
            <View style={styles.gatewaySecurityBadge}>
              <Ionicons name="shield-checkmark" size={18} color="#16A34A" />
              <Text style={styles.gatewaySecurityText}>
                256-Bit Bank-Grade SSL Encryption · Verified Gateway
              </Text>
            </View>

            {/* Action Buttons */}
            {(() => {
              const isProceedDisabled = isInitiatingPayment || totalSelectedAmount <= 0;
              return (
                <TouchableOpacity
                  style={[styles.proceedBtn, isProceedDisabled && styles.proceedBtnDisabled]}
                  disabled={isProceedDisabled}
                  onPress={handleProceedToPayment}
                  activeOpacity={isProceedDisabled ? 1 : 0.8}
                >
                  {isInitiatingPayment ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
                      <Text style={styles.proceedBtnText}>
                        {`Proceed to Pay ₹${totalSelectedAmount.toLocaleString()}`}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* ── In-App WebView Gateway Modal ── */}
      <Modal
        visible={!!checkoutConfig}
        animationType="slide"
        onRequestClose={() => setCheckoutConfig(null)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: Colors.surface }} edges={['top', 'bottom']}>
          <View style={styles.webViewHeader}>
            <TouchableOpacity
              style={styles.webViewCloseBtn}
              onPress={() => {
                Alert.alert(
                  'Cancel Payment',
                  'Are you sure you want to exit the payment gateway? Any pending transaction will be cancelled.',
                  [
                    { text: 'Stay', style: 'cancel' },
                    { text: 'Cancel Payment', style: 'destructive', onPress: () => setCheckoutConfig(null) },
                  ]
                );
              }}
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.webViewTitle} numberOfLines={1}>
                {user?.school_name || 'School Fee Gateway'}
              </Text>
              <Text style={styles.webViewSub}>Secure Checkout · 256-Bit SSL</Text>
            </View>
            <Ionicons name="shield-checkmark" size={18} color="#22C55E" />
          </View>

          {checkoutConfig && (
            <WebView
              source={
                checkoutConfig.method === 'POST'
                  ? {
                      uri: checkoutConfig.url,
                      method: 'POST',
                      body: checkoutConfig.body || '',
                      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    }
                  : { uri: checkoutConfig.url }
              }
              onNavigationStateChange={handleWebViewNavStateChange}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.webViewLoader}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                  <Text style={styles.webViewLoaderText}>Connecting to Payment Gateway...</Text>
                </View>
              )}
            />
          )}
        </SafeAreaView>
      </Modal>

      {/* ── Custom Success Dialog ── */}
      <Modal
        visible={successDialog.visible}
        transparent
        animationType="fade"
        onRequestClose={() => setSuccessDialog({ visible: false, title: '', message: '' })}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.successDialogCard}>
            <View style={styles.successIconCircle}>
              <Ionicons name="checkmark-circle" size={54} color="#16A34A" />
            </View>
            <Text style={styles.successTitle}>{successDialog.title}</Text>
            <Text style={styles.successMsg}>{successDialog.message}</Text>

            <View style={styles.successMetaBox}>
              {successDialog.refNo ? (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Receipt / Ref No:</Text>
                  <Text style={styles.metaVal}>{successDialog.refNo}</Text>
                </View>
              ) : null}
              {successDialog.amount ? (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Paid Amount:</Text>
                  <Text style={[styles.metaVal, { color: '#16A34A', fontWeight: '800' }]}>
                    {successDialog.amount}
                  </Text>
                </View>
              ) : null}
            </View>

            <TouchableOpacity
              style={styles.successOkBtn}
              onPress={() => {
                setSuccessDialog({ visible: false, title: '', message: '' });
                setActiveTab('payments');
              }}
            >
              <Text style={styles.successOkBtnText}>View Receipts</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Receipt Viewer Modal ── */}
      <Modal
        visible={receiptModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReceiptModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.receiptModalCard}>
            <View style={styles.receiptSchoolHeader}>
              <Ionicons name="school" size={28} color={Colors.primary} />
              <Text style={styles.receiptSchoolName}>
                {user?.school_name || 'UniCampus School'}
              </Text>
              <Text style={styles.receiptSub}>Payment Receipt</Text>
            </View>

            <View style={styles.receiptDivider} />

            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Student Name:</Text>
              <Text style={styles.recValBold}>{studentNameDisplay}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Admission / Roll No:</Text>
              <Text style={styles.recVal}>{user?.admission_no || user?.enrollment_no || user?.user_id}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Receipt No:</Text>
              <Text style={styles.recValBold}>{activeReceipt?.ReceiptNo || 'N/A'}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Last Paid Date:</Text>
              <Text style={styles.recVal}>{activeReceipt?.ReceiptDate || activeReceipt?.PaymentDate || activeReceipt?.Date || 'N/A'}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Mode Of Payment:</Text>
              <Text style={styles.recVal}>{activeReceipt?.PaymentMode || 'Online Payment'}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Paid Amount:</Text>
              <Text style={styles.recValBold}>₹{Number(activeReceipt?.PaidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Fine Amount:</Text>
              <Text style={styles.recVal}>₹{Number(activeReceipt?.FineAmount || activeReceipt?.FinePaid || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Fee HeadName:</Text>
              <Text style={styles.recVal}>{activeReceipt?.FeeHeadName || activeReceipt?.TermName || activeReceipt?.FEEHEADNAME || 'N/A'}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>Transaction Status:</Text>
              <Text style={[styles.recVal, { color: activeReceipt?.Status?.toLowerCase() === 'success' ? '#16A34A' : '#DC2626', fontWeight: 'bold' }]}>
                {activeReceipt?.Status || 'Success'}
              </Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>ClientTransaction ID:</Text>
              <Text style={styles.recVal}>{activeReceipt?.ClientTransactionID || 'N/A'}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.recLabel}>PGTransaction ID:</Text>
              <Text style={styles.recVal}>{activeReceipt?.PGTransactionID || activeReceipt?.TransactionID || 'N/A'}</Text>
            </View>

            {downloadSuccessMsg && (
              <View style={styles.downloadSuccessBox}>
                <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
                <Text style={styles.downloadSuccessText}>{downloadSuccessMsg}</Text>
              </View>
            )}

            <View style={styles.receiptActionRow}>
              {getFeeReceiptUrl(activeReceipt as Record<string, unknown> | null) && (
                <TouchableOpacity style={styles.closeBtn} onPress={() => viewFeeReceipt(getFeeReceiptUrl(activeReceipt as unknown as Record<string, unknown>)!).catch(() => Alert.alert('Unable to open receipt'))}>
                  <Text style={styles.closeBtnText}>View PDF</Text>
                </TouchableOpacity>
              )}
              {getFeeReceiptUrl(activeReceipt as Record<string, unknown> | null) && (
              <TouchableOpacity
                style={styles.downloadBtn}
                onPress={handleDownloadReceipt}
              >
                <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                <Text style={styles.downloadBtnText}>Save PDF</Text>
              </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setReceiptModalVisible(false)}
              >
                <Text style={styles.closeBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  // Overview Card
  overviewCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  studentAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primaryUltraLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  studentLabel: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  sessionLabel: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  tagPaid: {
    backgroundColor: '#DCFCE7',
  },
  tagDue: {
    backgroundColor: '#FEF3C7',
  },
  statusTagText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
  },
  textPaid: {
    color: '#16A34A',
  },
  textDue: {
    color: '#D97706',
  },
  numbersRow: {
    flexDirection: 'row',
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    justifyContent: 'space-between',
  },
  numCol: {
    flex: 1,
    alignItems: 'center',
  },
  numLabel: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 4,
  },
  numVal: {
    fontFamily: Fonts.bold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  allPaidBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderRadius: Radius.sm,
    padding: 8,
    marginTop: Spacing.sm,
    justifyContent: 'center',
  },
  allPaidText: {
    fontFamily: Fonts.semiBold,
    fontSize: 12,
    color: '#16A34A',
  },
  // Tab Bar
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    marginHorizontal: Spacing.md,
    borderRadius: Radius.md,
    padding: 4,
    marginBottom: Spacing.sm,
    ...Shadow.sm,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: Radius.sm,
    gap: 6,
  },
  tabButtonActive: {
    backgroundColor: Colors.primaryUltraLight,
  },
  tabText: {
    fontFamily: Fonts.medium,
    fontSize: 13,
    color: Colors.textMuted,
  },
  tabTextActive: {
    fontFamily: Fonts.bold,
    color: Colors.primary,
  },
  tabCountBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  tabCountText: {
    fontFamily: Fonts.bold,
    fontSize: 11,
    color: '#DC2626',
  },
  // Scroll Area
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: 90,
  },
  centerLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  // Empty State
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    ...Shadow.sm,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  emptySub: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Spacing.md,
  },
  refreshEmptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    backgroundColor: Colors.primaryUltraLight,
  },
  refreshEmptyBtnText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.primary,
  },
  // Select All Bar
  selectAllBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  selectAllToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectAllText: {
    fontFamily: Fonts.semiBold,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  selectedCountText: {
    fontFamily: Fonts.regular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  // Checkbox Circle
  checkboxCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxCircleActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  paidCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Fee Item Card
  feeItemCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  feeItemCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: '#F8FAFF',
  },
  feeItemCardPaid: {
    opacity: 0.85,
  },
  feeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  feeHeadTitle: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  dueDateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  dueDateText: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  feeCardAmountCol: {
    alignItems: 'flex-end',
  },
  dueBalanceText: {
    fontFamily: Fonts.bold,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  dueStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radius.full,
    marginTop: 4,
  },
  dueStatusPillPending: {
    backgroundColor: '#FEE2E2',
  },
  dueStatusPillPaid: {
    backgroundColor: '#DCFCE7',
  },
  dueStatusText: {
    fontFamily: Fonts.semiBold,
    fontSize: 10,
  },
  dueStatusTextPending: {
    color: '#DC2626',
  },
  dueStatusTextPaid: {
    color: '#16A34A',
  },
  feeCardDivider: {
    height: 1,
    backgroundColor: '#F0F3F9',
    marginVertical: 10,
  },
  feeCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  feeBreakdownText: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  // Floating Bottom Checkout Bar
  bottomCheckoutBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadow.modal,
  },
  checkoutAmountCol: {
    flex: 1,
  },
  checkoutSelectedCount: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: Colors.textMuted,
  },
  checkoutTotalText: {
    fontFamily: Fonts.bold,
    fontSize: 20,
    color: Colors.textPrimary,
  },
  payNowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
    borderRadius: Radius.md,
    ...Shadow.sm,
  },
  payNowButtonText: {
    fontFamily: Fonts.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  // History Card
  historyCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  receiptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  receiptPillText: {
    fontFamily: Fonts.semiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  historyDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  historyDateText: {
    fontFamily: Fonts.regular,
    fontSize: 11,
    color: Colors.textMuted,
  },
  historyCardBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyFeeHeadText: {
    fontFamily: Fonts.semiBold,
    fontSize: 14,
    color: Colors.textPrimary,
  },
  historyModeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  historyModeText: {
    fontFamily: Fonts.medium,
    fontSize: 11,
    color: '#16A34A',
  },
  historyPaidAmount: {
    fontFamily: Fonts.bold,
    fontSize: 17,
    color: '#16A34A',
  },
  historyPaidLabel: {
    fontFamily: Fonts.regular,
    fontSize: 10,
    color: Colors.textMuted,
    marginTop: 1,
  },
  historyCardFooter: {
    borderTopWidth: 1,
    borderTopColor: '#F0F3F9',
    marginTop: Spacing.sm,
    paddingTop: Spacing.xs,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  viewReceiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  viewReceiptBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  // Modal Common
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  paymentOptionsCard: {
    backgroundColor: Colors.surface,
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    ...Shadow.modal,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  modalSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBreakdownBox: {
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  modalBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 3,
  },
  breakdownLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  breakdownValue: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textPrimary,
    maxWidth: '60%',
    textAlign: 'right',
    fontFamily: Fonts.semiBold,
  },
  breakdownDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 8,
  },
  breakdownTotalLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: Fonts.extraBold,
  },
  breakdownTotalValue: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.primary,
    fontFamily: Fonts.extraBold,
  },
  gatewaySecurityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderRadius: Radius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    marginBottom: Spacing.md,
  },
  gatewaySecurityText: {
    flex: 1,
    fontSize: 11,
    color: '#166534',
    fontWeight: '600',
    lineHeight: 15,
    fontFamily: Fonts.semiBold,
  },
  methodSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 8,
    fontFamily: Fonts.bold,
  },
  paymentMethodsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.lg,
  },
  methodChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F0F3F9',
    paddingVertical: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  methodChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  proceedBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: Radius.md,
  },
  proceedBtnDisabled: {
    backgroundColor: '#94A3B8',
    opacity: 0.7,
  },
  proceedBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    fontFamily: Fonts.extraBold,
  },
  // WebView Header
  webViewHeader: {
    height: 54,
    backgroundColor: Colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
  },
  webViewCloseBtn: {
    padding: 4,
  },
  webViewTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    fontFamily: Fonts.extraBold,
  },
  webViewSub: {
    fontSize: 10,
    color: '#AEC5FF',
    fontFamily: Fonts.regular,
  },
  webViewLoader: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  webViewLoaderText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  // Custom Success Dialog
  successDialogCard: {
    backgroundColor: Colors.surface,
    width: '100%',
    maxWidth: 360,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    ...Shadow.modal,
  },
  successIconCircle: {
    marginBottom: Spacing.md,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 6,
    fontFamily: Fonts.extraBold,
  },
  successMsg: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Spacing.md,
    fontFamily: Fonts.regular,
  },
  successMetaBox: {
    width: '100%',
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.sm,
    padding: Spacing.md,
    gap: 6,
    marginBottom: Spacing.lg,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  metaVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  successOkBtn: {
    backgroundColor: Colors.primary,
    width: '100%',
    paddingVertical: 12,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  successOkBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    fontFamily: Fonts.extraBold,
  },
  // Receipt Modal
  receiptModalCard: {
    backgroundColor: Colors.surface,
    width: '100%',
    maxWidth: 380,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    ...Shadow.modal,
  },
  receiptSchoolHeader: {
    alignItems: 'center',
    gap: 4,
    marginBottom: Spacing.xs,
  },
  receiptSchoolName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
    fontFamily: Fonts.extraBold,
  },
  receiptSub: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  receiptDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 10,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 3,
  },
  recLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  recVal: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  recValBold: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  receiptTotalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.primaryUltraLight,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: Radius.md,
    padding: 10,
    marginTop: 12,
  },
  recTotalLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primaryDark,
    fontFamily: Fonts.extraBold,
  },
  recTotalVal: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.primaryDark,
    fontFamily: Fonts.extraBold,
  },
  downloadSuccessBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    padding: 8,
    borderRadius: Radius.sm,
    marginTop: 10,
  },
  downloadSuccessText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#16A34A',
    fontFamily: Fonts.bold,
  },
  receiptActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: Spacing.lg,
  },
  downloadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    borderRadius: Radius.md,
    gap: 6,
  },
  downloadBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  closeBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    borderColor: '#E3E8F0',
    borderRadius: Radius.md,
    marginBottom: 8,
    backgroundColor: '#F6F8FC',
  },
  methodRowActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryUltraLight,
  },
  methodIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  methodRowText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
});
