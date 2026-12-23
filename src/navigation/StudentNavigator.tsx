import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import type { StudentStackParamList } from './types';
import { Colors, Fonts } from '../theme';

import { StudentDashboardScreen } from '../screens/Dashboard/StudentDashboardScreen';
import { StudentAttendanceScreen } from '../screens/StudentPortal/StudentAttendanceScreen';
import { StudentHomeworkScreen } from '../screens/StudentPortal/StudentHomeworkScreen';
import { TimetableScreen } from '../screens/Timetable/TimetableScreen';
import { StudentMarksScreen } from '../screens/StudentPortal/StudentMarksScreen';
import { StudentFeesScreen } from '../screens/StudentPortal/StudentFeesScreen';
import { StudentMessagesScreen } from '../screens/StudentPortal/StudentMessagesScreen';
import { NotificationsScreen } from '../screens/Communications/NotificationsScreen';
import { TermReportScreen } from '../screens/StudentPortal/TermReportScreen';
import { BusMapScreen } from '../screens/Transport/BusMapScreen';
import { StudentLeaveScreen } from '../screens/StudentPortal/StudentLeaveScreen';
import { ChangePasswordScreen } from '../screens/Auth/ChangePasswordScreen';
import { ProfileScreen } from '../screens/Profile/ProfileScreen';
import { SiblingsScreen } from '../screens/StudentPortal/SiblingsScreen';
import { AnalyticsScreen } from '../screens/Analytics/AnalyticsScreen';
import { StudentNoticesScreen } from '../screens/StudentPortal/StudentNoticesScreen';
import { StudentEventsScreen } from '../screens/StudentPortal/StudentEventsScreen';

const Stack = createStackNavigator<StudentStackParamList>();

export function StudentNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="StudentDashboard"
      screenOptions={{
        headerStyle: {
          backgroundColor: Colors.surface,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: Colors.border,
        } as any,
        headerTintColor: Colors.textPrimary,
        headerTitleStyle: {
          fontFamily: Fonts.bold,
          fontSize: 17,
          color: Colors.textPrimary,
        },
        cardStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen
        name="StudentDashboard"
        component={StudentDashboardScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentAttendance"
        component={StudentAttendanceScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentHomework"
        component={StudentHomeworkScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Timetable"
        component={TimetableScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentMarks"
        component={StudentMarksScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentFees"
        component={StudentFeesScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentMessages"
        component={StudentMessagesScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Siblings"
        component={SiblingsScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Analytics"
        component={AnalyticsScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentNotices"
        component={StudentNoticesScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentEvents"
        component={StudentEventsScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="TermReport" component={TermReportScreen} />
      <Stack.Screen
        name="BusMap"
        component={BusMapScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentLeave"
        component={StudentLeaveScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentProfile"
        component={ProfileScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
    </Stack.Navigator>
  );
}
