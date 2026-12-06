/**
 * Horizon's tokens for the few native screens (lock, offline). They follow
 * Allot's DESIGN.md, the same system the web app uses: dark, monochrome, Inter.
 */
export const colors = {
  bg: '#000000',
  card: '#161617',
  raised: '#232325',
  line: '#3A3A3D',
  ink: '#F5F5F7',
  ink2: '#C7C7CC',
  muted: '#8E8E93',
} as const;

/** Android picks the face by family, not by weight. */
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

export const type = {
  heading: { fontFamily: font.semibold, fontSize: 22, letterSpacing: -0.6, lineHeight: 28 },
  body: { fontFamily: font.regular, fontSize: 16, letterSpacing: -0.2, lineHeight: 22 },
  strong: { fontFamily: font.semibold, fontSize: 16, letterSpacing: -0.3, lineHeight: 22 },
  label: { fontFamily: font.medium, fontSize: 13, letterSpacing: -0.1, lineHeight: 18 },
} as const;
