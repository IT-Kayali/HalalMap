import 'package:flutter/material.dart';

import '../push_service.dart';
import '../sheets.dart';
import '../report.dart';
import '../state.dart';
import '../theme.dart';
import '../util.dart';

class SettingsScreen extends StatelessWidget {
  final AppState state;
  const SettingsScreen({super.key, required this.state});

  @override
  Widget build(BuildContext context) {
    final l = state.l;
    final theme = Theme.of(context);
    final contact = (state.config['contact'] as Map<String, dynamic>?) ?? const {};
    final legal = (state.config['legal'] as Map<String, dynamic>?) ?? const {};

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
      children: [
        _SectionTitle(text: l.t('language')),
        Card(
          child: Column(children: [
            RadioListTile<String>(
              value: 'system', groupValue: state.localeSetting,
              title: Text(l.t('languageSystem')), dense: true,
              onChanged: (v) => state.setLocale(v!),
            ),
            RadioListTile<String>(value: 'de', groupValue: state.localeSetting, title: Text(l.t('german')), dense: true, onChanged: (v) => state.setLocale(v!)),
            RadioListTile<String>(value: 'en', groupValue: state.localeSetting, title: Text(l.t('english')), dense: true, onChanged: (v) => state.setLocale(v!)),
            RadioListTile<String>(value: 'ar', groupValue: state.localeSetting, title: Text(l.t('arabic')), dense: true, onChanged: (v) => state.setLocale(v!)),
            RadioListTile<String>(value: 'fr', groupValue: state.localeSetting, title: Text(l.t('french')), dense: true, onChanged: (v) => state.setLocale(v!)),
          ]),
        ),
        const SizedBox(height: 16),
        _SectionTitle(text: l.t('theme')),
        Card(
          child: Column(children: [
            RadioListTile<String>(value: 'system', groupValue: state.themeSetting, title: Text(l.t('themeSystem')), dense: true, onChanged: (v) => state.setTheme(v!)),
            RadioListTile<String>(value: 'light', groupValue: state.themeSetting, title: Text(l.t('light')), dense: true, onChanged: (v) => state.setTheme(v!)),
            RadioListTile<String>(value: 'dark', groupValue: state.themeSetting, title: Text(l.t('dark')), dense: true, onChanged: (v) => state.setTheme(v!)),
          ]),
        ),
        const SizedBox(height: 16),
        _SectionTitle(text: l.t('notifications')),
        Card(
          child: Column(children: [
            SwitchListTile(
              title: Text(l.t('notifications')),
              subtitle: Text(state.pushEnabled ? l.t('notificationsOn') : l.t('notificationsOff')),
              value: state.pushEnabled,
              onChanged: PushService.configured
                  ? (value) async {
                      if (!value) {
                        await state.disablePush();
                        return;
                      }
                      final ok = await showDialog<bool>(
                        context: context,
                        builder: (ctx) => AlertDialog(
                          title: Text(l.t('consentTitle')),
                          content: Text(l.t('consentText')),
                          actions: [
                            TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.t('cancel'))),
                            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(l.t('enable'))),
                          ],
                        ),
                      );
                      if (ok == true) {
                        final success = await state.enablePush();
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                            content: Text(success ? l.t('deviceRegistered') : '${l.t('deviceRegisterFailed')}: ${state.pushError ?? ''}'),
                          ));
                        }
                      }
                    }
                  : null,
            ),
            if (!PushService.configured)
              ListTile(
                leading: const Icon(Icons.info_outline),
                title: Text(l.t('notificationsSetup'), style: const TextStyle(fontSize: 13)),
              ),
            ...[
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.tune),
                title: Text(l.t('radiusLabel')),
                subtitle: Text('${state.pushRadiusKm.round()} ${l.t('km')}'),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Slider(
                  value: state.pushRadiusKm.clamp(1, 50),
                  min: 1,
                  max: 50,
                  divisions: 49,
                  label: '${state.pushRadiusKm.round()} ${l.t('km')}',
                  onChanged: state.pushEnabled ? (v) => state.updatePushRadius(v) : null,
                ),
              ),
              ListTile(
                leading: const Icon(Icons.location_city),
                title: Text(l.t('notificationCity')),
                subtitle: Text(state.selectedCity ?? l.t('nearby')),
                trailing: const Icon(Icons.chevron_right),
                onTap: () async {
                  await showCityPicker(context, state);
                  await state.syncPushPreferences();
                },
              ),
              if (state.pushToken != null)
                ListTile(
                  leading: const Icon(Icons.check_circle_outline, color: brandGreen),
                  title: Text(l.t('deviceRegistered'), style: const TextStyle(fontSize: 13)),
                  subtitle: Text('${state.pushToken!.substring(0, state.pushToken!.length.clamp(0, 12))}…', style: const TextStyle(fontSize: 11)),
                  trailing: TextButton(
                    onPressed: () => state.disablePush(),
                    child: Text(l.t('disconnectDevice')),
                  ),
                ),
            ],
          ]),
        ),
        const SizedBox(height: 16),
        _SectionTitle(text: l.t('citySelect')),
        Card(
          child: ListTile(
            leading: const Icon(Icons.location_city),
            title: Text(state.selectedCity ?? l.t('all')),
            subtitle: Text(state.hasPosition ? l.t('nearby') : l.t('citySelectHint')),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => showCityPicker(context, state),
          ),
        ),
        Card(
          child: ListTile(
            leading: const Icon(Icons.my_location),
            title: Text(l.t('useMyLocation')),
            subtitle: state.locationDenied ? Text(l.t('locationDeniedHint')) : null,
            onTap: () async {
              final ok = await state.requestLocation();
              if (!ok && context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.t('locationDeniedHint'))));
              }
            },
          ),
        ),
        const SizedBox(height: 16),
        _SectionTitle(text: l.t('dataSource')),
        Card(
          child: Column(children: [
            ListTile(
              leading: Icon(state.usingDemo ? Icons.science_outlined : Icons.cloud_done_outlined,
                  color: state.usingDemo ? const Color(0xFF8A5A00) : brandGreen),
              title: Text(state.usingDemo ? l.t('demoData') : state.serverUrl),
              subtitle: Text(state.usingDemo ? l.t('demoBanner') : l.t('saved')),
            ),
            // Server-Adresse nur in Entwicklungs-Builds sichtbar, nicht für Endnutzer.
            if (AppState.devServerOverrideEnabled) ...[
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.dns_outlined),
                title: Text(l.t('serverUrl')),
                subtitle: Text(state.serverUrl.isEmpty ? l.t('serverUrlHint') : state.serverUrl),
                trailing: const Icon(Icons.edit_outlined),
                onTap: () => _editServer(context),
              ),
            ],
          ]),
        ),
        const SizedBox(height: 16),
        _SectionTitle(text: l.t('reportMissingPlace')),
        Card(
          child: ListTile(
            leading: const Icon(Icons.add_business_outlined),
            title: Text(l.t('reportKindAdd')),
            subtitle: Text(l.t('reportHint2')),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => showReportSheet(context, state),
          ),
        ),
        const SizedBox(height: 16),
        _SectionTitle(text: l.t('about')),
        Card(
          child: Column(children: [
            ListTile(
              leading: const Icon(Icons.privacy_tip_outlined),
              title: Text(l.t('privacy')),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _showText(context, l.t('privacy'), (legal['privacy'] as String?) ?? ''),
            ),
            ListTile(
              leading: const Icon(Icons.gavel_outlined),
              title: Text(l.t('imprint')),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _showText(context, l.t('imprint'), (legal['imprint'] as String?) ?? ''),
            ),
            ListTile(
              leading: const Icon(Icons.cookie_outlined),
              title: Text(l.t('cookies')),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _showText(context, l.t('cookies'), l.t('cookiesText')),
            ),
            SwitchListTile(
              secondary: const Icon(Icons.insights_rounded),
              title: Text(l.t('analytics')),
              subtitle: Text(l.t('onboardingAnalyticsBody'), style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              value: state.analyticsAllowed,
              onChanged: (v) => state.setAnalytics(v),
            ),
            ListTile(
              leading: const Icon(Icons.slideshow_outlined),
              title: Text(l.t('onboardingAgain')),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => state.replayOnboarding(),
            ),
            if (contact['email'] != null)
              ListTile(
                leading: const Icon(Icons.mail_outline),
                title: Text(l.t('contactUs')),
                subtitle: Text(contact['email'] as String),
                trailing: const Icon(Icons.open_in_new),
                onTap: () => openEmail(contact['email'] as String),
              ),
            ListTile(
              leading: const Icon(Icons.info_outline),
              title: Text(l.t('version')),
              subtitle: Text('1.4.0 (5)'),
            ),
          ]),
        ),
        const SizedBox(height: 20),
        Center(
          child: Text('HalalMap · ${l.t('appName')}',
              style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
        ),
      ],
    );
  }

  void _editServer(BuildContext context) {
    final controller = TextEditingController(text: state.serverUrl);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(state.l.t('serverUrl')),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(state.l.t('serverUrlHint')),
          const SizedBox(height: 12),
          TextField(controller: controller, decoration: const InputDecoration(hintText: 'https://api.example.com')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text(state.l.t('cancel'))),
          FilledButton(
            onPressed: () {
              Navigator.pop(ctx);
              state.setServerUrl(controller.text);
            },
            child: Text(state.l.t('save')),
          ),
        ],
      ),
    );
  }

  void _showText(BuildContext context, String title, String body) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(child: Text(body.isEmpty ? '–' : body)),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: Text(state.l.t('cancel')))],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  const _SectionTitle({required this.text});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 6, 4, 8),
      child: Text(text, style: Theme.of(context).textTheme.titleSmall?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant)),
    );
  }
}
