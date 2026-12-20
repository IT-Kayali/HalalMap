import 'dart:convert';
import 'package:flutter/foundation.dart' show visibleForTesting;
import 'package:flutter/services.dart' show rootBundle;
import 'package:http/http.dart' as http;

import 'push_service.dart';

import 'models.dart';

class ApiException implements Exception {
  final String message;
  ApiException(this.message);
  @override
  String toString() => message;
}

class ApiClient {
  String baseUrl;
  final http.Client _client;
  ApiClient(this.baseUrl) : _client = testClient ?? http.Client();

  /// Nur für Tests: ersetzt die Netzwerkverbindung durch einen Nachbau.
  @visibleForTesting
  static http.Client? testClient;

  bool get hasServer => baseUrl.trim().isNotEmpty;

  Uri _uri(String path, [Map<String, String>? query]) {
    var base = baseUrl.trim();
    if (base.endsWith('/')) base = base.substring(0, base.length - 1);
    final uri = Uri.parse('$base$path');
    return query == null ? uri : uri.replace(queryParameters: {...uri.queryParameters, ...query});
  }

  Future<Map<String, dynamic>> _get(String path, [Map<String, String>? query]) async {
    if (!hasServer) throw ApiException('kein Server konfiguriert');
    final res = await _client.get(_uri(path, query)).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
    return jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> config() => _get('/api/v1/config');

  /// Bedingte Abfrage: Mit dem ETag der gespeicherten Daten antwortet der Server
  /// mit 304 ohne Inhalt, wenn sich nichts geändert hat. Das spart Datenvolumen
  /// auf dem Gerät und Arbeit auf dem Server.
  Future<({Map<String, dynamic>? data, String? etag, bool notModified})> getConditional(
    String path, {
    Map<String, String>? query,
    String? etag,
  }) async {
    if (!hasServer) throw ApiException('kein Server konfiguriert');
    final res = await _client
        .get(_uri(path, query), headers: {if (etag != null && etag.isNotEmpty) 'if-none-match': etag})
        .timeout(const Duration(seconds: 12));
    if (res.statusCode == 304) return (data: null, etag: etag, notModified: true);
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
    final data = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    return (data: data, etag: res.headers['etag'], notModified: false);
  }

  /// Straßenroute über den eigenen Server. Der Server spricht mit dem Anbieter,
  /// damit kein Anbieter-Schlüssel in die App muss.
  Future<Map<String, dynamic>> route(double fromLat, double fromLng, double toLat, double toLng) => _get('/api/v1/route', {
        'from': '$fromLat,$fromLng',
        'to': '$toLat,$toLng',
      });

  Future<List<AppLocation>> locations({
    Map<String, String>? filters,
    double? lat,
    double? lng,
    double? radiusKm,
    String? bbox,
  }) async {
    final query = <String, String>{
      'limit': '500',
      ...?filters,
      if (lat != null && lng != null) 'lat': lat.toStringAsFixed(6),
      if (lat != null && lng != null) 'lng': lng.toStringAsFixed(6),
      if (radiusKm != null) 'radius': radiusKm.toStringAsFixed(1),
      if (bbox != null) 'bbox': bbox,
    };
    final data = await _get('/api/v1/locations', query);
    return AppLocation.listFromJson(data);
  }

  Future<AppLocation> location(int id, {double? lat, double? lng}) async {
    final data = await _get('/api/v1/locations/$id', {
      if (lat != null) 'lat': lat.toStringAsFixed(6),
      if (lng != null) 'lng': lng.toStringAsFixed(6),
    });
    return AppLocation.fromJson(data['location'] as Map<String, dynamic>);
  }

  Future<({List<Map<String, dynamic>> ads, int rotationSeconds})> ads({String? city, double? lat, double? lng, String country = 'DE'}) async {
    if (!hasServer) return (ads: const <Map<String, dynamic>>[], rotationSeconds: 8);
    final data = await _get('/api/v1/ads', {
      if (city != null && city.isNotEmpty) 'city': city,
      if (lat != null) 'lat': lat.toStringAsFixed(6),
      if (lng != null) 'lng': lng.toStringAsFixed(6),
      'country': country,
    });
    final list = ((data['ads'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
    return (ads: list, rotationSeconds: (data['rotationSeconds'] as num?)?.toInt() ?? 8);
  }

  /// Meldet eine aktive Nutzung: eine Zeile pro App-Kennung und Tag, ohne Koordinaten.
  /// Wird nur aufgerufen, wenn die Zustimmung zu Nutzungszahlen vorliegt.
  Future<void> ping(String sessionId, String language) async {
    if (!hasServer) return;
    try {
      await _client.post(
        _uri('/api/v1/app/ping'),
        headers: {'content-type': 'application/json'},
        body: jsonEncode({'sessionId': sessionId, 'language': language}),
      ).timeout(const Duration(seconds: 8));
    } catch (_) {}
  }

  /// Schickt Ereignisse (Werbe-Anzeigen, Klicks, Aufrufe) an den Server. Fehler werden bewusst
  /// verschluckt: die App darf dadurch nie blockieren.
  /// Liefert true, wenn der Server die Ereignisse angenommen hat.
  Future<bool> sendEvents(String sessionId, List<Map<String, dynamic>> events, {String? city, String? country}) async {
    if (!hasServer || events.isEmpty) return true;
    try {
      final res = await _client.post(
        _uri('/api/v1/events'),
        headers: {'content-type': 'application/json'},
        body: jsonEncode({'sessionId': sessionId, 'events': events, 'city': city, 'country': country ?? 'DE'}),
      ).timeout(const Duration(seconds: 8));
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<void> registerPushDevice({
    required String token,
    required String language,
    double? radiusKm,
    String? city,
    double? lat,
    double? lng,
  }) async {
    if (!hasServer) throw ApiException('Kein Server eingetragen.');
    final res = await _client.post(
      _uri('/api/v1/push/devices'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({
        'token': token,
        'platform': PushService.platform,
        'language': language,
        if (radiusKm != null) 'radiusKm': radiusKm,
        if (city != null) 'city': city,
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
        'country': 'DE',
      }),
    ).timeout(const Duration(seconds: 10));
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
  }

  Future<void> updatePushPreferences({
    required String token,
    bool? enabled,
    double? radiusKm,
    String? city,
    String? language,
    double? lat,
    double? lng,
  }) async {
    if (!hasServer) return;
    final res = await _client.put(
      _uri('/api/v1/push/devices/preferences'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({
        'token': token,
        if (enabled != null) 'enabled': enabled,
        if (radiusKm != null) 'radiusKm': radiusKm,
        if (city != null) 'city': city,
        if (language != null) 'language': language,
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
      }),
    ).timeout(const Duration(seconds: 10));
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
  }

  Future<void> deletePushDevice(String token) async {
    if (!hasServer) return;
    final res = await _client.delete(
      _uri('/api/v1/push/devices'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({'token': token}),
    ).timeout(const Duration(seconds: 10));
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
  }

  /// Meldung aus der App als Ticket: geschlossen, Änderung, neu eröffnet oder hinzufügen.
  Future<void> createTicket({
    required String kind,
    required String message,
    int? locationId,
    String? name,
    String? address,
    String? city,
    String? contact,
  }) async {
    if (!hasServer) throw ApiException('kein Server konfiguriert');
    final res = await _client.post(
      _uri('/api/v1/tickets'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({
        'kind': kind,
        'message': message,
        if (locationId != null) 'locationId': locationId,
        if (name != null && name.isNotEmpty) 'name': name,
        if (address != null && address.isNotEmpty) 'address': address,
        if (city != null && city.isNotEmpty) 'city': city,
        if (contact != null && contact.isNotEmpty) 'contact': contact,
      }),
    ).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
  }

  Future<void> reportError(int locationId, String message) async {
    if (!hasServer) throw ApiException('kein Server konfiguriert');
    final res = await _client.post(
      _uri('/api/v1/reports'),
      headers: {'content-type': 'application/json'},
      body: jsonEncode({'locationId': locationId, 'message': message}),
    ).timeout(const Duration(seconds: 12));
    if (res.statusCode != 200) throw ApiException('HTTP ${res.statusCode}');
  }

  /// Lädt die gebündelten Demo-Daten, damit die App ohne Server bedienbar bleibt.
  static Future<({List<AppLocation> locations, Map<String, dynamic> config})> demoData() async {
    final rawLocations = await rootBundle.loadString('assets/demo_locations.json');
    final rawConfig = await rootBundle.loadString('assets/demo_config.json');
    return (
      locations: AppLocation.fromRaw(rawLocations),
      config: jsonDecode(rawConfig) as Map<String, dynamic>,
    );
  }
}
