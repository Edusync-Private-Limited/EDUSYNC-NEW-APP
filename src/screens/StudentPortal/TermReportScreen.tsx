import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchCCETermReport, fetchCCETerms } from '../../api/studentPortal';
import type { CCETermItem, CCETermReportResult } from '../../api/studentPortal';
import { ModuleHeader } from '../../components/ModuleHeader';
import type { StudentScreenProps } from '../../navigation/types';
import { useAuthStore } from '../../state/authStore';
import { Colors, Fonts } from '../../theme';

export function TermReportScreen({ navigation }: StudentScreenProps<'TermReport'>) {
  const user = useAuthStore(state => state.user);
  const partnerId = user?.partner_id || user?.school_id;
  const academicId = user?.academic_year_id;
  const userId = user?.user_id;
  const classId = user?.class_id;
  const sectionId = user?.section_id;
  const [terms, setTerms] = useState<CCETermItem[]>([]);
  const [termId, setTermId] = useState('');
  const [report, setReport] = useState<CCETermReportResult>();
  const [loadingTerms, setLoadingTerms] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [termError, setTermError] = useState('');
  const [reportError, setReportError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setTerms([]);
    setTermId('');
    setTermError('');
    if (!partnerId || !academicId) {
      setLoadingTerms(false);
      return;
    }
    setLoadingTerms(true);
    fetchCCETerms(partnerId, academicId).then(result => {
      if (!active) return;
      const available = result.filter(term => term.TermMasterId && term.TermName);
      setTerms(available);
      setTermId(available[0]?.TermMasterId ?? '');
    }).catch(() => {
      if (active) setTermError('Could not load school terms.');
    }).finally(() => {
      if (active) setLoadingTerms(false);
    });
    return () => { active = false; };
  }, [partnerId, academicId, revision]);

  useEffect(() => {
    let active = true;
    setReport(undefined);
    setReportError('');
    if (!partnerId || !academicId || !userId || !classId || !sectionId || !termId) {
      setLoadingReport(false);
      return;
    }
    setLoadingReport(true);
    fetchCCETermReport(userId, classId, sectionId, partnerId, termId, academicId).then(result => {
      if (active) setReport(result);
    }).catch(() => {
      if (active) setReportError('Could not load the term report.');
    }).finally(() => {
      if (active) setLoadingReport(false);
    });
    return () => { active = false; };
  }, [partnerId, academicId, userId, classId, sectionId, termId, revision]);

  const error = termError || reportError;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <ModuleHeader title="Term reports" onBackPress={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        {loadingTerms ? <ActivityIndicator color={Colors.primary} accessibilityLabel="Loading school terms" /> : (
          <View style={styles.terms}>
            {terms.map(term => (
              <Pressable key={term.TermMasterId} accessibilityRole="button"
                accessibilityState={{ selected: term.TermMasterId === termId }}
                style={[styles.chip, term.TermMasterId === termId && styles.selected]}
                onPress={() => setTermId(term.TermMasterId)}>
                <Text style={styles.label}>{term.TermName}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {loadingReport && <ActivityIndicator color={Colors.primary} accessibilityLabel="Loading term report" />}
        {error ? (
          <View style={styles.card}>
            <Text style={styles.body} accessibilityLiveRegion="polite">{error}</Text>
            <Pressable style={styles.chip} accessibilityRole="button" onPress={() => setRevision(value => value + 1)}>
              <Text style={styles.label}>Try again</Text>
            </Pressable>
          </View>
        ) : !loadingTerms && !loadingReport && !report ? (
          <Text style={styles.body}>{!classId || !sectionId ? 'No class or section is assigned to this account.' : 'No term reports are available yet.'}</Text>
        ) : null}
        {report?.attendance && (
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.title}>Attendance</Text>
            <Text style={styles.body}>{report.attendance.NoDaysPresent} days present of {report.attendance.NoOfDaysWorking} working days</Text>
            <Text style={styles.body}>{report.attendance.AbsentDays} days absent</Text>
          </View>
        )}
        {report?.subjects.map((row, index) => {
          const subject = String(row.Subject || row.SubjectName || 'Result ' + (index + 1));
          return (
            <View key={subject + index} style={styles.card}>
              <Text accessibilityRole="header" style={styles.title}>{subject}</Text>
              {report.columns.filter(column => !/^(subject(?:name)?|.*id)$/i.test(column)).map(column => {
                const value = row[column];
                if (value === null || value === undefined || String(value).trim() === '') return null;
                const label = column.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
                return (
                  <View style={styles.result} key={column}>
                    <Text style={[styles.body, styles.cell]}>{label}</Text>
                    <Text style={[styles.label, styles.cell]}>{String(value)}</Text>
                  </View>
                );
              })}
            </View>
          );
        })}
        {report && !report.subjects.length && !report.attendance && <Text style={styles.body}>No results have been published for this term.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 12 },
  terms: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { alignSelf: 'flex-start', minHeight: 48, borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14, justifyContent: 'center' },
  selected: { backgroundColor: Colors.primaryLight, borderColor: Colors.primary },
  card: { backgroundColor: Colors.surface, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, padding: 16, gap: 8 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: Colors.textPrimary, fontFamily: Fonts.bold },
  body: { fontSize: 16, lineHeight: 23, color: Colors.textSecondary, fontFamily: Fonts.regular },
  label: { fontSize: 16, lineHeight: 23, fontWeight: '600', color: Colors.textPrimary, fontFamily: Fonts.semiBold },
  result: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 6, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  cell: { minWidth: 100, flex: 1 },
});
