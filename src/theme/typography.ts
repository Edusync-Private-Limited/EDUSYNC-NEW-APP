export const Fonts = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semiBold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  light: 'Inter-Regular',
  extraBold: 'Inter-ExtraBold',
} as const;

export const Typography = {
  // Font families
  fontFamily: Fonts,

  // Font sizes
  size: {
    xs: 11,
    sm: 13,
    base: 15,
    md: 17,
    lg: 20,
    xl: 24,
    '2xl': 28,
    '3xl': 32,
    '4xl': 38,
  },

  // Line heights
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.75,
  },

  // Semantic styles for convenient spreading in StyleSheet
  titleLarge: {
    fontFamily: Fonts.bold,
    fontSize: 22,
  },
  titleMedium: {
    fontFamily: Fonts.semiBold,
    fontSize: 18,
  },
  titleSmall: {
    fontFamily: Fonts.semiBold,
    fontSize: 16,
  },
  bodyLarge: {
    fontFamily: Fonts.regular,
    fontSize: 16,
  },
  bodyMedium: {
    fontFamily: Fonts.regular,
    fontSize: 14,
  },
  bodySmall: {
    fontFamily: Fonts.regular,
    fontSize: 12,
  },
  labelLarge: {
    fontFamily: Fonts.semiBold,
    fontSize: 15,
  },
  labelMedium: {
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
  labelSmall: {
    fontFamily: Fonts.medium,
    fontSize: 12,
  },
  caption: {
    fontFamily: Fonts.regular,
    fontSize: 11,
  },
};
