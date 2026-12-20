import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Zuletzt vom Server geladene Daten (Konfiguration und Standorte).
///
/// Damit startet die App sofort mit echten Daten, funktioniert ohne Netz und
/// fragt den Server nur, wenn die Daten älter als [DataCache.maxAge] sind. Dann
/// schickt sie die ETags mit; hat sich nichts geändert, antwortet der Server mit
/// 304 ohne Inhalt.
class CachedData {
  final String server;
  final DateTime savedAt;
  final Map<String, dynamic> config;
  final List<Map<String, dynamic>> locations;
  final String? configEtag;
  final String? locationsEtag;

  const CachedData({
    required this.server,
    required this.savedAt,
    required this.config,
    required this.locations,
    this.configEtag,
    this.locationsEtag,
  });

  bool isFresh(DateTime now, {Duration maxAge = DataCache.maxAge}) {
    final age = now.difference(savedAt);
    return !age.isNegative && age < maxAge;
  }

  CachedData copyWith({DateTime? savedAt}) => CachedData(
        server: server,
        savedAt: savedAt ?? this.savedAt,
        config: config,
        locations: locations,
        configEtag: configEtag,
        locationsEtag: locationsEtag,
      );

  Map<String, dynamic> toJson() => {
        'server': server,
        'savedAt': savedAt.toIso8601String(),
        'config': config,
        'locations': locations,
        'configEtag': configEtag,
        'locationsEtag': locationsEtag,
      };

  static CachedData? fromJson(Map<String, dynamic> j) {
    final savedAt = DateTime.tryParse(j['savedAt'] as String? ?? '');
    final config = j['config'];
    final locations = j['locations'];
    if (savedAt == null || config is! Map<String, dynamic> || locations is! List) return null;
    return CachedData(
      server: j['server'] as String? ?? '',
      savedAt: savedAt,
      config: config,
      locations: locations.whereType<Map<String, dynamic>>().toList(),
      configEtag: j['configEtag'] as String?,
      locationsEtag: j['locationsEtag'] as String?,
    );
  }
}

class DataCache {
  static const String _key = 'dataCache.v1';

  /// So lange gelten gespeicherte Daten als aktuell; erst danach fragt die App den Server.
  static const Duration maxAge = Duration(minutes: 15);

  final SharedPreferences? prefs;
  const DataCache(this.prefs);

  /// Gespeicherte Daten, aber nur, wenn sie vom selben Server stammen.
  CachedData? read(String server) {
    final raw = prefs?.getString(_key);
    if (raw == null) return null;
    try {
      final data = CachedData.fromJson(jsonDecode(raw) as Map<String, dynamic>);
      if (data == null || data.server != server) return null;
      return data;
    } catch (_) {
      return null;
    }
  }

  Future<void> write(CachedData data) async {
    try {
      await prefs?.setString(_key, jsonEncode(data.toJson()));
    } catch (_) {
      // Speicher voll oder nicht verfügbar: die App läuft ohne Zwischenspeicher weiter.
    }
  }

  Future<void> clear() async => prefs?.remove(_key);
}
