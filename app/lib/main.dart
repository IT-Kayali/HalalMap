import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'ad_banner.dart';
import 'ad_popup.dart';
import 'push_service.dart';
import 'screens/detail_screen.dart';
import 'screens/discover_screen.dart';
import 'screens/favorites_screen.dart';
import 'screens/map_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/settings_screen.dart';
import 'state.dart';
import 'theme.dart';
import 'util.dart';
import 'widgets.dart';

void main() {
  runApp(const HalalMapApp());
}

class HalalMapApp extends StatefulWidget {
  const HalalMapApp({super.key});

  @override
  State<HalalMapApp> createState() => _HalalMapAppState();
}

class _HalalMapAppState extends State<HalalMapApp> {
  final AppState _state = AppState();
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();

  @override
  void initState() {
    super.initState();
    PushService.onNotificationTap = (locationId) {
      final id = int.tryParse(locationId ?? '');
      if (id == null) return;
      _navigatorKey.currentState?.push(MaterialPageRoute(builder: (_) => DetailScreen(locationId: id)));
    };
    _state.init();
  }

  @override
  void dispose() {
    _state.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppStateScope(
      state: _state,
      child: AnimatedBuilder(
        animation: _state,
        builder: (context, _) {
          final lang = _state.languageCode;
          return MaterialApp(
            navigatorKey: _navigatorKey,
            title: 'HalalMap',
            debugShowCheckedModeBanner: false,
            locale: Locale(lang),
            supportedLocales: const [Locale('ar'), Locale('de'), Locale('en'), Locale('fr')],
            localizationsDelegates: const [
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            theme: buildTheme(Brightness.light, brandColor: _state.brandColor),
            darkTheme: buildTheme(Brightness.dark, brandColor: _state.brandColor),
            themeMode: _state.themeMode,
            home: _state.loading
                ? const _SplashScreen()
                : (_state.onboarded ? HomeShell(state: _state) : OnboardingScreen(state: _state)),
          );
        },
      ),
    );
  }
}

class HomeShell extends StatefulWidget {
  final AppState state;
  const HomeShell({super.key, required this.state});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _index = 0;
  bool _popupChecked = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted || _popupChecked) return;
      _popupChecked = true;
      await maybeShowAdPopup(context, widget.state);
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = widget.state;
    final l = state.l;
    final titles = [l.t('appName'), l.t('tabDiscover'), l.t('tabFavorites'), l.t('tabSettings')];

    return Scaffold(
      appBar: AppBar(
        title: Text(titles[_index]),
        actions: [
          if (_index == 0)
            IconButton(
              icon: const Icon(Icons.view_list_rounded),
              tooltip: l.t('listView'),
              onPressed: () => setState(() => _index = 1),
            ),
          if (_index == 1)
            IconButton(
              icon: const Icon(Icons.map_outlined),
              tooltip: l.t('mapView'),
              onPressed: () => setState(() => _index = 0),
            ),
        ],
      ),
      body: Column(children: [
        if (state.loading || state.refreshing)
          const LinearProgressIndicator(minHeight: 2)
        else if (state.usingDemo)
          StatusBanner(
            text: l.t('demoBanner'),
            color: const Color(0xFF8A5A00),
            icon: Icons.science_outlined,
            trailing: state.loadError != null
                ? TextButton(onPressed: () => state.load(force: true), child: Text(l.t('retry')))
                : null,
          )
        else if (state.loadError != null)
          StatusBanner(
            text: state.dataSavedAt != null
                ? l.t('offlineCachedBanner').replaceAll('{date}', formatDateTimeShort(state.dataSavedAt!))
                : l.t('offlineBanner'),
            color: const Color(0xFFB42318),
            icon: Icons.cloud_off,
            trailing: TextButton(onPressed: () => state.load(force: true), child: Text(l.t('retry'))),
          ),
        Expanded(
          child: IndexedStack(
            index: _index,
            children: [
              MapScreen(state: state, onSwitchToList: () => setState(() => _index = 1)),
              DiscoverScreen(state: state),
              FavoritesScreen(state: state),
              SettingsScreen(state: state),
            ],
          ),
        ),
      ]),
      bottomNavigationBar: Column(mainAxisSize: MainAxisSize.min, children: [
        AdBanner(state: state),
        NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.map_outlined), selectedIcon: const Icon(Icons.map), label: l.t('tabMap')),
          NavigationDestination(icon: const Icon(Icons.explore_outlined), selectedIcon: const Icon(Icons.explore), label: l.t('tabDiscover')),
          NavigationDestination(icon: const Icon(Icons.favorite_border), selectedIcon: const Icon(Icons.favorite), label: l.t('tabFavorites')),
          NavigationDestination(icon: const Icon(Icons.settings_outlined), selectedIcon: const Icon(Icons.settings), label: l.t('tabSettings')),
        ],
      ),
      ]),
    );
  }
}

/// Kurzer Ladebildschirm, bis Einstellungen und Daten bereit sind.
class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(
        child: SizedBox(
          width: 34,
          height: 34,
          child: CircularProgressIndicator(strokeWidth: 3),
        ),
      ),
    );
  }
}
