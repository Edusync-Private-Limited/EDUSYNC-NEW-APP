import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useAuthStore } from '../state/authStore';
import { setLogoutCallback } from '../api/client';
import { AuthNavigator } from './AuthNavigator';
import { TeacherNavigator } from './TeacherNavigator';
import { StudentNavigator } from './StudentNavigator';
import { DriverTransportScreen } from '../screens/Transport/DriverTransportScreen';
import { Colors } from '../theme';
import type { RootStackParamList } from './types';

const Stack = createStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { isAuthenticated, isLoading, initializeAuth, clearSession, user } = useAuthStore();

  useEffect(() => {
    // Initialize auth state from SecureStore on app launch
    initializeAuth();
    // Wire up logout callback for 401 responses
    setLogoutCallback(() => clearSession());
  }, []);

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const isStudent = user?.role === 'student';

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated ? (
          user?.account_type === 'DRIVER' ? (
            <Stack.Screen name="DriverApp" component={DriverTransportScreen} />
          ) : isStudent ? (
            <Stack.Screen name="StudentApp" component={StudentNavigator} />
          ) : (
            <Stack.Screen name="TeacherApp" component={TeacherNavigator} />
          )
        ) : (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
});
