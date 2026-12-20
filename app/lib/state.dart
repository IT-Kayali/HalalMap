import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'push_service.dart';
import 'l10n.dart';
import 'models.dart';
import 'util.dart';

class AppStateScope extends InheritedNotifier<AppState> {
  const AppStateScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppStateScope>();
    assert(scope != null, 'AppStateScope fehlt im Widget-Baum');
    return scope!.notifier!;
  }
}

class AppState extends ChangeNotifier {
  SharedPreferences? _prefs;

  /// Nur wenn der Build ausdrücklich mit --dart-define=DEV_SERVER_OVERRIDE=true
  /// gebaut wurde, ist die Server-Adresse sichtbar und wirksam. Standard: aus,
  /// auch in Debug-Builds.
  static const bool devServerOverrideEnabled = bool.fromEnvironment('DEV_SERVER_OVERRIDE');

  /// Server-Adresse des Builds: --dart-define=API_BASE_URL=https://api.example.de
  /// Ohne diesen Wert arbeitet die App mit den mitgelieferten Demo-Daten.
  static const String defaultServerUrl = String.fromEnvironment('API_BASE_URL');

  /// Normale Builds nutzen immer die Adresse aus dem Build. Nur ein Entwickler-Build
  /// (DEV_SERVER_OVERRIDE) darf eine gespeicherte Adresse verwenden; leer heißt dort Demo-Daten.
  static String resolveServerUrl(String? stored, {bool overrideEnabled = devServerOverrideEnabled, String buildUrl = defaultServerUrl}) {
    if (!overrideEnabled) return buildUrl.trim();
    return (stored ?? buildUrl).trim();
  }

  String localeSetting = 'system';
  String themeSetting = 'system';
  String serverUrl = '';
  double? radiusKm;
  String? selectedCity;
  Set<int> favoriteIds = {};
  final Map<int, AppLocation> favoriteSnapshots = {};

  List<AppLocation> all = [];
  Map<String, dynamic> config = {};

  /// Farbe der App aus der Server-Konfiguration (Admin: Einstellungen → Farben).
  /// Ohne Angabe bleibt das Standard-Grün.
  Color get brandColor {
    final branding = config['branding'];
    if (branding is Map<String, dynamic>) {
      final raw = branding['brandColor'];
      if (raw is String && RegExp(r'^#[0-9a-fA-F]{6}$').hasMatch(raw)) return colorFromHex(raw);
    }
    return const Color(0xFF0E7C5A);
  }
  List<Category> categories = [];
  List<CityInfo> cities = [];
  bool loading = true;
  bool usingDemo = true;
  String? loadError;

  String sessionId = '';
  bool pushEnabled = false;
  bool pushReady = false;
  String? pushError;
  double pushRadiusKm = 10;
  String? pushToken;
  List<Map<String, dynamic>> ads = [];
  int adRotationSeconds = 8;
  double? userLat;
  double? userLng;
  bool locationDenied = false;

  /// Einführung beim ersten Start abgeschlossen
  bool onboarded = false;

  /// Optionale, anonyme Nutzungszahlen (Standard: aus, bis zugestimmt wurde)
  bool analyticsAllowed = false;

  /// Wie oft die App gestartet wurde (nur lokal, für die Popup-Häufigkeit)
  int startCount = 0;

  DateTime? adPopupLastShown;

  // Filter
  final Set<String> categoryFilter = {};
  bool openNowOnly = false;
  bool certifiedOnly = false;
  bool noAlcoholOnly = false;
  bool noPorkOnly = false;
  bool unstunnedOnly = false;
  String? issuerFilter;
  String query = '';
  String sort = 'distance';

  L get l => L(localeSetting == 'system' ? _systemLang : localeSetting);

  String get _systemLang {
    final code = WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    return L.supported.contains(code) ? code : 'de';
  }

  String get languageCode => localeSetting == 'system' ? _systemLang : localeSetting;

  ThemeMode get themeMode => switch (themeSetting) {
        'light' => ThemeMode.light,
        'dark' => ThemeMode.dark,
        _ => ThemeMode.system,
      };

  bool get hasPosition => userLat != null && userLng != null;

  /// Öffentlicher Auslöser für Neuzeichnen (z. B. nach Filteränderung aus einem Bottom-Sheet).
  void refresh() => notifyListeners();

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    onboarded = _prefs!.getBool('onboarded') ?? false;
    analyticsAllowed = _prefs!.getBool('analytics') ?? false;
    final lastPopup = _prefs!.getString('adPopupLastShown');
    if (lastPopup != null) adPopupLastShown = DateTime.tryParse(lastPopup);
    startCount = (_prefs!.getInt('startCount') ?? 0) + 1;
    await _prefs!.setInt('startCount', startCount);
    // Erster Start: Arabisch als Ausgangssprache, danach Englisch, Deutsch, Französisch.
    localeSetting = _prefs!.getString('locale') ?? 'ar';
    themeSetting = _prefs!.getString('theme') ?? 'system';
    serverUrl = resolveServerUrl(_prefs!.getString('serverUrl'));
    radiusKm = _prefs!.getDouble('radius');
    selectedCity = _prefs!.getString('city');
    favoriteIds = (_prefs!.getStringList('favorites') ?? []).map(int.tryParse).whereType<int>().toSet();
    pushEnabled = _prefs!.getBool('pushEnabled') ?? false;
    pushRadiusKm = _prefs!.getDouble('pushRadiusKm') ?? 10;
    sessionId = _prefs!.getString('sessionId') ?? '';
    if (sessionId.isEmpty) {
      sessionId = 'app-${DateTime.now().microsecondsSinceEpoch.toRadixString(36)}-${(1000 + DateTime.now().millisecond).toRadixString(36)}';
      await _prefs!.setString('sessionId', sessionId);
    }
    final snapshots = _prefs!.getString('favoriteSnapshots');
    if (snapshots != null) {
      try {
        final decoded = jsonDecode(snapshots) as Map<String, dynamic>;
        decoded.forEach((key, value) {
          final id = int.tryParse(key);
          if (id != null && value is Map<String, dynamic>) favoriteSnapshots[id] = AppLocation.fromJson(value);
        });
      } catch (_) {}
    }
    await load();
    unawaited(initPush());
    // Aktive Nutzung nur mit Zustimmung: eine Zeile pro Tag, ohne Standort.
    if (analyticsAllowed) unawaited(ApiClient(serverUrl).ping(sessionId, languageCode));
    // Nur wenn der Standort bereits erlaubt ist: leise zentrieren, kein Systemdialog.
    if (onboarded) unawaited(autoLocate());
  }

  /// Beim Start ohne Systemdialog prüfen, ob der Standort schon erlaubt ist.
  /// Ohne Freigabe bleibt der bisherige Ausschnitt bzw. die Stadtwahl.
  Future<bool> autoLocate() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return false;
      final permission = await Geolocator.checkPermission();
      if (permission != LocationPermission.whileInUse && permission != LocationPermission.always) return false;
      Position? pos = await Geolocator.getLastKnownPosition();
      pos ??= await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 10)),
      );
      userLat = pos.latitude;
      userLng = pos.longitude;
      locationDenied = false;
      _recompute();
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> completeOnboarding() async {
    onboarded = true;
    await _prefs?.setBool('onboarded', true);
    notifyListeners();
  }

  Future<void> replayOnboarding() async {
    onboarded = false;
    await _prefs?.setBool('onboarded', false);
    notifyListeners();
  }

  // ---- Werbe-Popup (Admin steuert, App entscheidet lokal über Häufigkeit) ----

  Map<String, dynamic> get _popupConfig {
    final raw = config['adsPopup'];
    return raw is Map<String, dynamic> ? raw : const {};
  }

  bool get adPopupEnabled => _popupConfig['enabled'] == true;
  int get adPopupEveryNStarts => ((_popupConfig['everyNStarts'] as num?)?.toInt() ?? 3).clamp(1, 50);
  int get adPopupCooldownHours => ((_popupConfig['cooldownHours'] as num?)?.toInt() ?? 24).clamp(0, 720);

  /// Nimmt eine Anzeige für das Popup, wenn alle Bedingungen erfüllt sind.
  /// Sonst null. Wird nur einmal pro Start aufgerufen.
  Map<String, dynamic>? takeAdPopup() {
    if (!adPopupEnabled || ads.isEmpty) return null;
    if (startCount % adPopupEveryNStarts != 0) return null;
    final last = adPopupLastShown;
    if (last != null && DateTime.now().difference(last).inHours < adPopupCooldownHours) return null;
    return ads.first;
  }

  Future<void> markAdPopupShown() async {
    adPopupLastShown = DateTime.now();
    await _prefs?.setString('adPopupLastShown', adPopupLastShown!.toIso8601String());
  }

  Future<void> setAnalytics(bool allowed) async {
    analyticsAllowed = allowed;
    await _prefs?.setBool('analytics', allowed);
    notifyListeners();
  }

  /// Push vorbereiten: Firebase initialisieren (nur wenn beim Build Werte übergeben wurden)
  /// und ein bereits erlaubtes Gerät beim Server anmelden.
  Future<void> initPush() async {
    pushReady = await PushService.init(onTokenRefresh: _onTokenRefresh);
    if (!pushReady) {
      notifyListeners();
      return;
    }
    if (pushEnabled) {
      await _registerDevice();
    }
    notifyListeners();
  }

  Future<bool> enablePush() async {
    final allowed = await PushService.requestPermission();
    if (!allowed) {
      pushError = PushService.lastError ?? 'permission_denied';
      notifyListeners();
      return false;
    }
    pushEnabled = true;
    await _prefs?.setBool('pushEnabled', true);
    final ok = await _registerDevice();
    notifyListeners();
    return ok;
  }

  Future<void> disablePush() async {
    pushEnabled = false;
    await _prefs?.setBool('pushEnabled', false);
    if (pushToken != null) {
      try {
        await ApiClient(serverUrl).deletePushDevice(pushToken!);
      } catch (_) {}
    }
    await PushService.deleteToken();
    pushToken = null;
    notifyListeners();
  }

  Future<bool> _registerDevice({String? token}) async {
    token ??= await PushService.token();
    if (token == null) {
      pushError = PushService.lastError ?? 'no_token';
      return false;
    }
    pushToken = token;
    try {
      await ApiClient(serverUrl).registerPushDevice(
        token: token,
        language: languageCode,
        radiusKm: pushRadiusKm,
        city: selectedCity,
        lat: coarse(userLat),
        lng: coarse(userLng),
      );
      pushError = null;
      return true;
    } catch (e) {
      pushError = e.toString();
      return false;
    }
  }

  Future<void> updatePushRadius(double km) async {
    pushRadiusKm = km;
    await _prefs?.setDouble('pushRadiusKm', km);
    if (pushEnabled && pushToken != null) {
      try {
        await ApiClient(serverUrl).updatePushPreferences(token: pushToken!, radiusKm: km);
      } catch (_) {
        // Server kennt das Gerät nicht (mehr) oder war nicht erreichbar: neu anmelden.
        await _registerDevice(token: pushToken);
      }
    }
    notifyListeners();
  }

  Future<void> syncPushPreferences() async {
    if (!pushEnabled || pushToken == null) return;
    try {
      await ApiClient(serverUrl).updatePushPreferences(
        token: pushToken!,
        radiusKm: pushRadiusKm,
        city: selectedCity,
        language: languageCode,
        lat: coarse(userLat),
        lng: coarse(userLng),
      );
    } catch (_) {
      await _registerDevice(token: pushToken);
    }
  }

  /// Für Push genügt ein ungefährer Standort: auf zwei Nachkommastellen (etwa 1 km) gerundet.
  @visibleForTesting
  static double? coarse(double? v) => v == null ? null : (v * 100).roundToDouble() / 100;

  /// Neuen FCM-Token beim Server anmelden, den alten abmelden.
  Future<void> _onTokenRefresh(String token) async {
    if (!pushEnabled || token == pushToken) return;
    final old = pushToken;
    await _registerDevice(token: token);
    if (old != null) {
      try {
        await ApiClient(serverUrl).deletePushDevice(old);
      } catch (_) {}
    }
    notifyListeners();
  }

  Future<void> load() async {
    loading = true;
    loadError = null;
    notifyListeners();
    final api = ApiClient(serverUrl);
    try {
      if (api.hasServer) {
        final cfg = await api.config();
        final locations = await api.locations();
        config = cfg;
        all = _withDistances(locations);
        usingDemo = false;
      } else {
        throw ApiException('demo');
      }
    } catch (e) {
      final demo = await ApiClient.demoData();
      config = demo.config;
      all = _withDistances(demo.locations);
      usingDemo = true;
      loadError = serverUrl.trim().isEmpty ? null : e.toString();
    }
    final rawCategories = (config['categories'] as List?) ?? const [];
    categories = rawCategories.whereType<Map<String, dynamic>>().map(Category.fromJson).toList();
    final rawCities = (config['cities'] as List?) ?? const [];
    cities = rawCities.whereType<Map<String, dynamic>>().map(CityInfo.fromJson).toList();
    loading = false;
    notifyListeners();
    unawaited(loadAds());
  }

  /// Werbung passend zu Stadt oder Position laden. Ohne passende Kampagne bleibt die Liste leer
  /// und die App blendet den Werbebereich vollständig aus.
  /// Nächste Stadt aus der Konfiguration (bis 40 km), rein auf dem Gerät berechnet.
  String? _nearestCityName() {
    if (!hasPosition || cities.isEmpty) return null;
    CityInfo? best;
    double bestKm = 41;
    for (final c in cities) {
      final km = distanceKm(userLat!, userLng!, c.lat, c.lng);
      if (km <= 40 && km < bestKm) {
        bestKm = km;
        best = c;
      }
    }
    return best?.name;
  }

  Future<void> loadAds() async {
    try {
      // Werbung wird nur nach Stadt, Region und Land ausgeliefert. Die Stadt wird
      // bei Bedarf hier auf dem Gerät aus der Position bestimmt, damit keine
      // Koordinaten für Werbung an den Server gehen.
      final result = await ApiClient(serverUrl).ads(city: selectedCity ?? _nearestCityName());
      ads = result.ads;
      adRotationSeconds = result.rotationSeconds;
    } catch (_) {
      ads = [];
    }
    notifyListeners();
  }

  /// Ereignis erfassen (Werbe-Anzeige, Klick, Aufruf). Fehler dürfen die App nie stören.
  void track(String type, {int? locationId, int? campaignId}) {
    // Ohne Zustimmung zu anonymen Nutzungszahlen wird nichts gesendet.
    if (!analyticsAllowed) return;
    final event = <String, dynamic>{'type': type};
    if (locationId != null) event['locationId'] = locationId;
    if (campaignId != null) event['campaignId'] = campaignId;
    unawaited(ApiClient(serverUrl).sendEvents(sessionId, [event], city: selectedCity));
  }

  List<AppLocation> _withDistances(List<AppLocation> source) {
    return source.map((loc) {
      if (!hasPosition) return loc.copyWith(openNow: isOpenAt(loc.openingHours, DateTime.now()));
      return loc.copyWith(
        distanceKm: distanceKm(userLat!, userLng!, loc.lat, loc.lng),
        openNow: isOpenAt(loc.openingHours, DateTime.now()),
      );
    }).toList();
  }

  void _recompute() {
    all = _withDistances(all);
    notifyListeners();
  }

  Future<bool> requestLocation() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        locationDenied = true;
        notifyListeners();
        return false;
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
        locationDenied = true;
        notifyListeners();
        return false;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 12)),
      );
      userLat = pos.latitude;
      userLng = pos.longitude;
      locationDenied = false;
      selectedCity = null;
      _prefs?.remove('city');
      _recompute();
      return true;
    } catch (_) {
      locationDenied = true;
      notifyListeners();
      return false;
    }
  }

  void setCity(String? city) {
    selectedCity = city;
    if (city == null) {
      _prefs?.remove('city');
    } else {
      _prefs?.setString('city', city);
    }
    notifyListeners();
  }

  Future<void> setLocale(String value) async {
    localeSetting = value;
    await _prefs?.setString('locale', value);
    notifyListeners();
  }

  Future<void> setTheme(String value) async {
    themeSetting = value;
    await _prefs?.setString('theme', value);
    notifyListeners();
  }

  Future<void> setServerUrl(String value) async {
    if (!devServerOverrideEnabled) return;
    serverUrl = value.trim();
    await _prefs?.setString('serverUrl', serverUrl);
    await load();
    unawaited(initPush());
  }

  Future<void> setRadius(double? value) async {
    radiusKm = value;
    if (value == null) {
      await _prefs?.remove('radius');
    } else {
      await _prefs?.setDouble('radius', value);
    }
    notifyListeners();
  }

  void setQuery(String value) {
    query = value;
    notifyListeners();
  }

  void setSort(String value) {
    sort = value;
    notifyListeners();
  }

  void toggleCategory(String key) {
    if (categoryFilter.contains(key)) {
      categoryFilter.remove(key);
    } else {
      categoryFilter.add(key);
    }
    notifyListeners();
  }

  void toggleFlag(String name) {
    switch (name) {
      case 'openNow':
        openNowOnly = !openNowOnly;
      case 'certified':
        certifiedOnly = !certifiedOnly;
      case 'noAlcohol':
        noAlcoholOnly = !noAlcoholOnly;
      case 'noPork':
        noPorkOnly = !noPorkOnly;
      case 'unstunned':
        unstunnedOnly = !unstunnedOnly;
    }
    notifyListeners();
  }

  void resetFilters() {
    categoryFilter.clear();
    openNowOnly = false;
    certifiedOnly = false;
    noAlcoholOnly = false;
    noPorkOnly = false;
    unstunnedOnly = false;
    issuerFilter = null;
    radiusKm = null;
    query = '';
    _prefs?.remove('radius');
    notifyListeners();
  }

  bool get hasActiveFilters =>
      categoryFilter.isNotEmpty ||
      openNowOnly ||
      certifiedOnly ||
      noAlcoholOnly ||
      noPorkOnly ||
      unstunnedOnly ||
      issuerFilter != null ||
      radiusKm != null ||
      query.isNotEmpty;

  /// Zertifizierungsstellen der geladenen Standorte, alphabetisch, für den Filter.
  List<String> get issuers {
    final set = <String>{};
    for (final loc in all) {
      final issuer = loc.halal.issuer;
      if (issuer != null) set.add(issuer);
    }
    return set.toList()..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
  }

  void setIssuerFilter(String? issuer) {
    issuerFilter = issuer;
    notifyListeners();
  }

  List<AppLocation> get visible {
    final q = query.trim().toLowerCase();
    var list = all.where((loc) {
      if (categoryFilter.isNotEmpty && !categoryFilter.contains(loc.category)) return false;
      if (openNowOnly && loc.openNow != true) return false;
      if (certifiedOnly && (loc.halal.certificate == null || loc.halal.certificate!.isEmpty)) return false;
      if (noAlcoholOnly && loc.halal.servesAlcohol != false) return false;
      if (noPorkOnly && loc.halal.servesPork != false) return false;
      if (unstunnedOnly && loc.halal.slaughterMethod != 'unstunned') return false;
      if (issuerFilter != null && loc.halal.issuer != issuerFilter) return false;
      if (radiusKm != null && loc.distanceKm != null && loc.distanceKm! > radiusKm!) return false;
      if (selectedCity != null && loc.city != selectedCity) return false;
      if (q.isNotEmpty) {
        final haystack = [
          loc.name,
          loc.city,
          loc.postalCode ?? '',
          loc.street ?? '',
          loc.cuisine ?? '',
          loc.categoryName(languageCode),
          loc.description ?? '',
        ].join(' ').toLowerCase();
        if (!haystack.contains(q)) return false;
      }
      return true;
    }).toList();
    switch (sort) {
      case 'name':
        list.sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
      case 'city':
        list.sort((a, b) => a.city.compareTo(b.city));
      default:
        if (hasPosition) {
          list.sort((a, b) => (a.distanceKm ?? 1e9).compareTo(b.distanceKm ?? 1e9));
        } else {
          list.sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
        }
    }
    return list;
  }

  bool isFavorite(int id) => favoriteIds.contains(id);

  Future<void> toggleFavorite(AppLocation loc) async {
    if (favoriteIds.contains(loc.id)) {
      favoriteIds.remove(loc.id);
      favoriteSnapshots.remove(loc.id);
    } else {
      favoriteIds.add(loc.id);
      favoriteSnapshots[loc.id] = loc;
      track('favorite_add', locationId: loc.id);
    }
    await _prefs?.setStringList('favorites', favoriteIds.map((e) => e.toString()).toList());
    await _prefs?.setString('favoriteSnapshots', jsonEncode(favoriteSnapshots.map((k, v) => MapEntry(k.toString(), v.toJson()))));
    notifyListeners();
  }

  List<AppLocation> get favorites {
    final list = <AppLocation>[];
    for (final id in favoriteIds) {
      final live = all.where((l) => l.id == id).toList();
      if (live.isNotEmpty) {
        list.add(live.first);
      } else if (favoriteSnapshots[id] != null) {
        list.add(favoriteSnapshots[id]!);
      }
    }
    return list;
  }

  AppLocation? byId(int id) {
    for (final loc in all) {
      if (loc.id == id) return loc;
    }
    return favoriteSnapshots[id];
  }

  Future<AppLocation?> refreshLocation(int id) async {
    final api = ApiClient(serverUrl);
    if (!api.hasServer) return byId(id);
    try {
      final loc = await api.location(id, lat: userLat, lng: userLng);
      return loc.copyWith(openNow: isOpenAt(loc.openingHours, DateTime.now()));
    } catch (_) {
      return byId(id);
    }
  }

  Future<void> report(int id, String message) async {
    await ApiClient(serverUrl).reportError(id, message);
  }

  /// Schickt eine Meldung als Ticket an den Server (geschlossen, Änderung, neu, hinzufügen).
  Future<void> sendTicket({
    required String kind,
    required String message,
    int? locationId,
    String? name,
    String? address,
    String? city,
    String? contact,
  }) async {
    await ApiClient(serverUrl).createTicket(
      kind: kind,
      message: message,
      locationId: locationId,
      name: name,
      address: address,
      city: city,
      contact: contact,
    );
  }
}
