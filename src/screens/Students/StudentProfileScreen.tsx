import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import type { AppScreenProps } from '../../navigation/types';
import { ModuleHeader } from '../../components/ModuleHeader';
import { useAuthStore } from '../../state/authStore';

type Props = AppScreenProps<'StudentProfile'>;

export function StudentProfileScreen({ route, navigation }: Props) {
  const { user } = useAuthStore();
  const studentData = (route.params as any)?.studentData;
  const studentId = (route.params as any)?.studentId || studentData?.UserID || '';

  const studentName = studentData?.StudentName || 'Student';
  const rollNo = studentData?.RollNo || '-';
  const admissionNo = studentData?.AdmissionNo || studentData?.EnrollNo || studentId || 'N/A';
  const className = studentData?.className || 'Class';
  const section = studentData?.section || '';
  const schoolName = user?.school_name || 'Edusync School';
  const primaryPhone = studentData?.Mobile || studentData?.Phone || '';
  const parentName = studentData?.ParentName || studentData?.FatherName || '';

  const initials = studentName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0])
    .join('')
    .toUpperCase() || 'ST';

  const handleCall = (phone: string) => {
    if (phone) {
      Linking.openURL(`tel:${phone}`);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader
        title="Student Details"
        onBackPress={() => navigation.goBack()}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Profile Hero */}
        <View style={styles.heroSection}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeText}>{initials}</Text>
          </View>
          <Text style={styles.heroName}>{studentName}</Text>
          <Text style={styles.heroSub}>
            {className}
            {section ? ` - Section ${section}` : ''}
            {rollNo !== '-' ? ` · Roll #${rollNo}` : ''}
          </Text>
          <View style={styles.admTag}>
            <Text style={styles.admTagText}>Admission No: {admissionNo}</Text>
          </View>

          {/* Quick Contact Buttons */}
          <View style={styles.quickActionsRow}>
            {primaryPhone ? (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => handleCall(primaryPhone)}
                activeOpacity={0.8}
              >
                <Ionicons name="call" size={16} color={Colors.primary} />
                <Text style={styles.actionBtnText}>Call Parent</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => navigation.navigate('Messages')}
              activeOpacity={0.8}
            >
              <Ionicons name="chatbubble-ellipses" size={16} color={Colors.primary} />
              <Text style={styles.actionBtnText}>Send Message</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Card 1: Academic Profile */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="school-outline" size={18} color="#0284C7" />
            <Text style={styles.cardHeaderTitle}>Academic Information</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Current Class</Text>
            <Text style={styles.infoValue}>{className}</Text>
          </View>
          {section ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Section</Text>
              <Text style={styles.infoValue}>{section}</Text>
            </View>
          ) : null}
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Roll Number</Text>
            <Text style={styles.infoValue}>Roll #{rollNo}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Admission / User ID</Text>
            <Text style={styles.infoValue}>{admissionNo}</Text>
          </View>
        </View>

        {/* Card 2: Parent Information (if available) */}
        {parentName || primaryPhone ? (
          <View style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <Ionicons name="people-outline" size={18} color="#8B5CF6" />
              <Text style={styles.cardHeaderTitle}>Parent & Contact Details</Text>
            </View>

            {parentName ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Parent / Guardian</Text>
                <Text style={styles.infoValue}>{parentName}</Text>
              </View>
            ) : null}
            {primaryPhone ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Contact Number</Text>
                <TouchableOpacity onPress={() => handleCall(primaryPhone)}>
                  <Text style={[styles.infoValue, { color: Colors.primary, fontWeight: '700' }]}>
                    {primaryPhone} 📞
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Card 3: Institute Info */}
        <View style={styles.sectionCard}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="business-outline" size={18} color="#F59E0B" />
            <Text style={styles.cardHeaderTitle}>Institute Details</Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>School Name</Text>
            <Text style={[styles.infoValue, { fontWeight: '700' }]}>{schoolName}</Text>
          </View>
          {user?.academic_year_id ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Academic Year ID</Text>
              <Text style={styles.infoValue}>{user.academic_year_id}</Text>
            </View>
          ) : null}
        </View>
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
    paddingBottom: Spacing.xxl,
  },
  heroSection: {
    backgroundColor: Colors.surface,
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  avatarLarge: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#F0F4FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    borderWidth: 2,
    borderColor: '#BFDBFE',
  },
  avatarLargeText: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.primary,
    fontFamily: Fonts.extraBold,
  },
  heroName: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 4,
    textAlign: 'center',
    fontFamily: Fonts.extraBold,
  },
  heroSub: {
    fontSize: Typography.size.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
    fontFamily: Fonts.regular,
  },
  admTag: {
    backgroundColor: Colors.primaryUltraLight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginTop: 4,
  },
  admTagText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.lg,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Shadow.sm,
  },
  actionBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    marginHorizontal: Spacing.base,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingBottom: Spacing.xs,
  },
  cardHeaderTitle: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  infoLabel: {
    fontSize: Typography.size.sm,
    color: Colors.textSecondary,
    fontFamily: Fonts.regular,
  },
  infoValue: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
});
