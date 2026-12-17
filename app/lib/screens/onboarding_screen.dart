import 'package:flutter/material.dart';

import '../l10n.dart';
import '../push_service.dart';
import '../state.dart';

/// Einführung beim ersten Start: Vorstellung, Sprache, Darstellung,
/// Standort und Meldungen (getrennt, jeweils freiwillig) und die Wahl,
/// ob anonyme Nutzungszahlen gesendet werden dürfen.
class OnboardingScreen extends StatefulWidget {
  final AppState state;
  const OnboardingScreen({super.key, required this.state});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _controller = PageController();
  int _page = 0;
  static const int _pages = 4;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _next() {
    if (_page < _pages - 1) {
      _controller.nextPage(duration: const Duration(milliseconds: 260), curve: Curves.easeOut);
    } else {
      _finish();
    }
  }

  void _finish() {
    widget.state.completeOnboarding();
  }

  @override
  Widget build(BuildContext context) {
    final state = widget.state;
    final theme = Theme.of(context);
    return AnimatedBuilder(
      animation: state,
      builder: (context, _) {
        final l = state.l;
        final isLast = _page == _pages - 1;
        return Scaffold(
          body: SafeArea(
            child: Column(
              children: [
                Align(
                  alignment: AlignmentDirectional.centerEnd,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 8, 8, 0),
                    child: TextButton(
                      onPressed: _finish,
                      child: Text(l.t('onboardingSkip')),
                    ),
                  ),
                ),
                Expanded(
                  child: PageView(
                    controller: _controller,
                    onPageChanged: (i) => setState(() => _page = i),
                    children: [
                      _welcome(l, theme),
                      _language(state, l, theme),
                      _theme(state, l, theme),
                      _permissions(state, l, theme),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: List.generate(_pages, (i) {
                          final active = i == _page;
                          return AnimatedContainer(
                            duration: const Duration(milliseconds: 200),
                            margin: const EdgeInsets.symmetric(horizontal: 3),
                            height: 6,
                            width: active ? 22 : 6,
                            decoration: BoxDecoration(
                              color: active ? theme.colorScheme.primary : theme.colorScheme.outlineVariant,
                              borderRadius: BorderRadius.circular(3),
                            ),
                          );
                        }),
                      ),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _next,
                          child: Text(isLast ? l.t('onboardingStart') : l.t('onboardingNext')),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _pageShell({required Widget child, required ThemeData theme}) {
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(24, 8, 24, 8),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [child]),
    );
  }

  Widget _welcome(L l, ThemeData theme) {
    return _pageShell(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: 8),
          Center(
            child: Builder(builder: (ctx) {
              final scheme = Theme.of(ctx).colorScheme;
              return Container(
                width: 96,
                height: 96,
                decoration: BoxDecoration(
                  color: scheme.primary,
                  borderRadius: BorderRadius.circular(28),
                ),
                child: Icon(Icons.map_rounded, size: 52, color: scheme.onPrimary),
              );
            }),
          ),
          const SizedBox(height: 28),
          Text(l.t('onboardingWelcomeTitle'), style: theme.textTheme.headlineSmall),
          const SizedBox(height: 12),
          Text(l.t('onboardingWelcomeBody'), style: theme.textTheme.bodyLarge?.copyWith(height: 1.45)),
          const SizedBox(height: 24),
          _bullet(l.t('onboardingWelcomeBullet1'), theme),
          _bullet(l.t('onboardingWelcomeBullet2'), theme),
          _bullet(l.t('onboardingWelcomeBullet3'), theme),
        ],
      ),
    );
  }

  Widget _bullet(String text, ThemeData theme) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.check_circle_rounded, size: 20, color: theme.colorScheme.primary),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: theme.textTheme.bodyMedium?.copyWith(height: 1.4))),
        ],
      ),
    );
  }

  Widget _language(AppState state, L l, ThemeData theme) {
    return _pageShell(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: 8),
          Text(l.t('onboardingLanguageTitle'), style: theme.textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text(l.t('onboardingLanguageBody'), style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          const SizedBox(height: 20),
          Card(
            child: Column(
              children: [
                _langTile(state, 'ar', 'العربية', 'العربية', theme),
                _langTile(state, 'en', 'English', 'English', theme),
                _langTile(state, 'de', 'Deutsch', 'Deutsch', theme),
                _langTile(state, 'fr', 'Français', 'Français', theme),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _langTile(AppState state, String code, String label, String native, ThemeData theme) {
    final selected = state.languageCode == code;
    return ListTile(
      onTap: () => state.setLocale(code),
      title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: native == label ? null : Text(native),
      trailing: Icon(
        selected ? Icons.radio_button_checked : Icons.radio_button_unchecked,
        color: selected ? theme.colorScheme.primary : theme.colorScheme.outline,
      ),
    );
  }

  Widget _theme(AppState state, L l, ThemeData theme) {
    return _pageShell(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: 8),
          Text(l.t('onboardingThemeTitle'), style: theme.textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text(l.t('onboardingThemeBody'), style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
          const SizedBox(height: 20),
          Card(
            child: Column(
              children: [
                _themeTile(state, 'system', Icons.brightness_auto_rounded, l.t('themeSystem'), theme),
                _themeTile(state, 'light', Icons.light_mode_rounded, l.t('light'), theme),
                _themeTile(state, 'dark', Icons.dark_mode_rounded, l.t('dark'), theme),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _themeTile(AppState state, String value, IconData icon, String label, ThemeData theme) {
    final selected = state.themeSetting == value;
    return ListTile(
      onTap: () => state.setTheme(value),
      leading: Icon(icon),
      title: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
      trailing: Icon(
        selected ? Icons.radio_button_checked : Icons.radio_button_unchecked,
        color: selected ? theme.colorScheme.primary : theme.colorScheme.outline,
      ),
    );
  }

  Widget _permissions(AppState state, L l, ThemeData theme) {
    final hasPosition = state.hasPosition;
    return _pageShell(
      theme: theme,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: 8),
          Text(l.t('onboardingPermTitle'), style: theme.textTheme.headlineSmall),
          const SizedBox(height: 20),
          Card(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Icon(Icons.my_location_rounded, color: theme.colorScheme.primary),
                    const SizedBox(width: 10),
                    Expanded(child: Text(l.t('useMyLocation'), style: theme.textTheme.titleMedium)),
                  ]),
                  const SizedBox(height: 8),
                  Text(l.t('onboardingLocationBody'), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4)),
                  const SizedBox(height: 12),
                  if (hasPosition)
                    Row(children: [
                      Icon(Icons.check_circle_rounded, size: 18, color: theme.colorScheme.primary),
                      const SizedBox(width: 8),
                      Text(l.t('onboardingLocationDone'), style: theme.textTheme.bodyMedium),
                    ])
                  else
                    OutlinedButton.icon(
                      onPressed: () => state.requestLocation(),
                      icon: const Icon(Icons.place_outlined),
                      label: Text(l.t('onboardingAllowLocation')),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Icon(Icons.notifications_active_outlined, color: theme.colorScheme.primary),
                    const SizedBox(width: 10),
                    Expanded(child: Text(l.t('notifications'), style: theme.textTheme.titleMedium)),
                  ]),
                  const SizedBox(height: 8),
                  Text(
                    PushService.configured ? l.t('onboardingNotificationsBody') : l.t('notificationsSetup'),
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4),
                  ),
                  const SizedBox(height: 12),
                  if (state.pushEnabled)
                    Row(children: [
                      Icon(Icons.check_circle_rounded, size: 18, color: theme.colorScheme.primary),
                      const SizedBox(width: 8),
                      Text(l.t('notificationsOn'), style: theme.textTheme.bodyMedium),
                    ])
                  else if (PushService.configured)
                    OutlinedButton.icon(
                      onPressed: () => state.enablePush(),
                      icon: const Icon(Icons.notifications_none_rounded),
                      label: Text(l.t('onboardingAllowNotifications')),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: SwitchListTile(
              value: state.analyticsAllowed,
              onChanged: (v) => state.setAnalytics(v),
              title: Text(l.t('onboardingAnalyticsTitle'), style: theme.textTheme.titleMedium),
              subtitle: Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text(l.t('onboardingAnalyticsBody'), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant, height: 1.4)),
              ),
              secondary: Icon(Icons.insights_rounded, color: theme.colorScheme.primary),
            ),
          ),
        ],
      ),
    );
  }
}
