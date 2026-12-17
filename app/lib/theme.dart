import 'package:flutter/material.dart';

const Color brandGreen = Color(0xFF0E7C5A);
const Color brandGreenDark = Color(0xFF0A5C43);
const Color brandSand = Color(0xFFF6F4EF);

/// Gut lesbare Textfarbe auf einer Fläche in [background] (WCAG-Kontrast).
Color readableOn(Color background) {
  final l = background.computeLuminance();
  final onWhite = (1.05) / (l + 0.05);
  final onBlack = (l + 0.05) / 0.05;
  return onWhite >= onBlack ? Colors.white : const Color(0xFF111814);
}

/// Hebt eine Farbe an, damit sie auf dunklem Grund sichtbar bleibt.
Color liftForDark(Color color) {
  if (color.computeLuminance() >= 0.18) return color;
  return Color.lerp(color, Colors.white, 0.4) ?? color;
}

ThemeData buildTheme(Brightness brightness, {Color brandColor = brandGreen}) {
  final isDark = brightness == Brightness.dark;
  final primary = isDark ? liftForDark(brandColor) : brandColor;
  final scheme = ColorScheme.fromSeed(
    seedColor: brandColor,
    brightness: brightness,
    primary: primary,
    onPrimary: readableOn(primary),
    surface: isDark ? const Color(0xFF121916) : Colors.white,
  );
  final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: brightness);
  return base.copyWith(
    scaffoldBackgroundColor: isDark ? const Color(0xFF0C1210) : brandSand,
    appBarTheme: AppBarTheme(
      backgroundColor: isDark ? const Color(0xFF0C1210) : brandSand,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: scheme.onSurface,
        fontSize: 22,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.3,
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      color: scheme.surface,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    ),
    chipTheme: base.chipTheme.copyWith(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      side: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.6)),
      backgroundColor: scheme.surface,
      labelStyle: TextStyle(fontSize: 13, color: scheme.onSurface),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surface,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: scheme.outlineVariant)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: scheme.outlineVariant)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide(color: scheme.primary, width: 1.6)),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        textStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surface,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      showDragHandle: true,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: scheme.surface,
      indicatorColor: scheme.primaryContainer,
      labelTextStyle: WidgetThemeData(brightness).label,
      elevation: 0,
      height: 68,
    ),
    textTheme: base.textTheme.copyWith(
      headlineSmall: base.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.4),
      titleLarge: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.2),
      titleMedium: base.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
    ),
  );
}

class WidgetThemeData {
  final Brightness brightness;
  WidgetThemeData(this.brightness);
  WidgetStateProperty<TextStyle?> get label => WidgetStateProperty.resolveWith((states) => TextStyle(
        fontSize: 12,
        fontWeight: states.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500,
      ));
}
