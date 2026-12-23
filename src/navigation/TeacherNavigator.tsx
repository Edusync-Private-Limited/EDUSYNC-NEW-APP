import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import type { TeacherStackParamList } from './types';
import { Colors, Fonts } from '../theme';

import { TeacherDashboardScreen } from '../screens/Dashboard/TeacherDashboardScreen';
import { AttendanceHomeScreen } from '../screens/Attendance/AttendanceHomeScreen';
import { AttendanceMarkScreen } from '../screens/Attendance/AttendanceMarkScreen';
import { AttendanceReviewScreen } from '../screens/Attendance/AttendanceReviewScreen';
import { StudentListScreen } from '../screens/Students/StudentListScreen';
import { StudentProfileScreen } from '../screens/Students/StudentProfileScreen';
import { TimetableScreen } from '../screens/Timetable/TimetableScreen';
import { ExaminationsScreen } from '../screens/Examinations/ExaminationsScreen';
import { MarksUpdateScreen } from '../screens/Examinations/MarksUpdateScreen';
import { FeesScreen } from '../screens/Fees/FeesScreen';
import { PaymentHistoryScreen } from '../screens/Fees/PaymentHistoryScreen';
import { MessagesScreen } from '../screens/Communications/MessagesScreen';
import { NotificationsScreen } from '../screens/Communications/NotificationsScreen';
import { BusMapScreen } from '../screens/Transport/BusMapScreen';
import { ApplyLeaveScreen } from '../screens/Leave/ApplyLeaveScreen';
import { AnalyticsScreen } from '../screens/Analytics/AnalyticsScreen';
import { ChangePasswordScreen } from '../screens/Auth/ChangePasswordScreen';
import { ProfileScreen } from '../screens/Profile/ProfileScreen';
import { TeacherHomeworkScreen } from '../screens/TeacherPortal/TeacherHomeworkScreen';
import { SiblingsScreen } from '../screens/StudentPortal/SiblingsScreen';

const Stack = createStackNavigator<TeacherStackParamList>();

export function TeacherNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="TeacherDashboard"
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
        name="TeacherDashboard"
        component={TeacherDashboardScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AttendanceHome"
        component={AttendanceHomeScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AttendanceMark"
        component={AttendanceMarkScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="AttendanceReview"
        component={AttendanceReviewScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Students"
        component={StudentListScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="StudentProfile"
        component={StudentProfileScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Timetable"
        component={TimetableScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Examinations"
        component={ExaminationsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MarksUpdate"
        component={MarksUpdateScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="TeacherHomework"
        component={TeacherHomeworkScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Fees"
        component={FeesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PaymentHistory"
        component={PaymentHistoryScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Messages"
        component={MessagesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="BusMap"
        component={BusMapScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ApplyLeave"
        component={ApplyLeaveScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Analytics"
        component={AnalyticsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Siblings"
        component={SiblingsScreen as any}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
    </Stack.Navigator>
  );
}
