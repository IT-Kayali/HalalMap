import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:halalmap_app/api.dart';
import 'package:halalmap_app/data_cache.dart';
import 'package:halalmap_app/state.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Nachgebauter Server: zählt Anfragen und beantwortet ETags mit 304.
class FakeServer {
  int requests = 0;
  int notModified = 0;
  int eventRequests = 0;
  int dataRequests = 0;
  bool offline = false;
  String version = 'v1';
  final List<Map<String, dynamic>> receivedEvents = [];

  Map<String, dynamic> get config => {
        'categories': [
          {'key': 'restaurant', 'name': {'de': 'Restaurant'}, 'color': '#0E7C5A'},
        ],
        'cities': <dynamic>[],
      };

  List<Map<String, dynamic>> get locations => [
        {
          'id': 1,
          'name': 'Server Grill $version',
          'category': 'restaurant',
          'categoryName': {'de': 'Restaurant'},
          'address': {'city': 'Bonn', 'country': 'DE'},
          'lat': 50.7,
          'lng': 7.1,
          'openingHours': <String, dynamic>{},
          'hasOpeningHours': false,
          'halal': {'status': 'verified'},
          'images': <String>[],
          'isDemo': false,
        },
      ];

  MockClient client() => MockClient((req) async {
        if (offline) throw http.ClientException('offline');
        requests += 1;
        if (req.url.path == '/api/v1/events') {
          eventRequests += 1;
          receivedEvents.addAll((jsonDecode(req.body)['events'] as List).cast<Map<String, dynamic>>());
          return http.Response('{"ok":true}', 200);
        }
        if (req.url.path == '/api/v1/ads') return http.Response('{"ads":[],"rotationSeconds":8}', 200);
        dataRequests += 1;
        final body = req.url.path == '/api/v1/config' ? config : {'locations': locations};
        final etag = '"${req.url.path}-$version"';
        if (req.headers['if-none-match'] == etag) {
          notModified += 1;
          return http.Response('', 304, headers: {'etag': etag});
        }
        return http.Response(jsonEncode(body), 200, headers: {'etag': etag, 'content-type': 'application/json'});
      });
}

Future<AppState> startApp(FakeServer server) async {
  ApiClient.testClient = server.client();
  final state = AppState();
  await state.init(); // ohne Server-Adresse im Test: lädt erst die Demo
  state.serverUrl = 'https://api.test';
  state.usingDemo = true;
  await state.load();
  return state;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  tearDown(() => ApiClient.testClient = null);

  group('Gespeicherte Daten', () {
    test('werden gespeichert und nur für denselben Server gelesen', () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final cache = DataCache(prefs);
      final now = DateTime(2026, 12, 20, 18, 0);
      await cache.write(CachedData(server: 'https://a', savedAt: now, config: const {'x': 1}, locations: const [], configEtag: '"c"'));
      expect(cache.read('https://a')?.configEtag, '"c"');
      expect(cache.read('https://b'), isNull);
      final data = cache.read('https://a')!;
      expect(data.isFresh(now.add(const Duration(minutes: 14))), isTrue);
      expect(data.isFresh(now.add(const Duration(minutes: 16))), isFalse);
    });

    test('kaputter Speicherinhalt wird ignoriert', () async {
      SharedPreferences.setMockInitialValues({'dataCache.v1': '{kaputt'});
      final prefs = await SharedPreferences.getInstance();
      expect(DataCache(prefs).read('https://a'), isNull);
    });
  });

  group('Laden mit wenig Serverlast', () {
    test('erster Start lädt, zweiter Start innerhalb von 15 Minuten fragt den Server nicht', () async {
      SharedPreferences.setMockInitialValues({});
      final server = FakeServer();
      final first = await startApp(server);
      expect(first.usingDemo, isFalse);
      expect(first.all.single.name, 'Server Grill v1');
      expect(server.dataRequests, 2);

      final second = await startApp(server);
      expect(second.all.single.name, 'Server Grill v1');
      // keine weitere Abfrage von Konfiguration oder Standorten
      expect(server.dataRequests, 2);
    });

    test('nach Ablauf fragt die App mit ETag; ohne Änderung kommt 304 ohne Inhalt', () async {
      SharedPreferences.setMockInitialValues({});
      final server = FakeServer();
      final state = await startApp(server);
      await state.load(force: true);
      expect(server.notModified, 2);
      expect(state.all.single.name, 'Server Grill v1');

      server.version = 'v2';
      await state.load(force: true);
      expect(state.all.single.name, 'Server Grill v2');
    });

    test('ohne Netz bleiben die gespeicherten Daten mit Stand sichtbar', () async {
      SharedPreferences.setMockInitialValues({});
      final server = FakeServer();
      final online = await startApp(server);
      expect(online.dataSavedAt, isNotNull);

      server.offline = true;
      await online.load(force: true);
      expect(online.usingDemo, isFalse);
      expect(online.loadError, isNotNull);
      expect(online.all.single.name, 'Server Grill v1');

      // Neuer Start ohne Netz: gespeicherte Daten statt Demo
      final offlineStart = await startApp(server);
      expect(offlineStart.usingDemo, isFalse);
      expect(offlineStart.all.single.name, 'Server Grill v1');
      await offlineStart.load(force: true);
      expect(offlineStart.loadError, isNotNull);
      expect(offlineStart.dataSavedAt, isNotNull);
    });

    test('ohne Netz und ohne gespeicherte Daten bleibt die Demo', () async {
      SharedPreferences.setMockInitialValues({});
      final server = FakeServer()..offline = true;
      final state = await startApp(server);
      expect(state.usingDemo, isTrue);
      expect(state.loadError, isNotNull);
    });
  });

  group('Statistik-Ereignisse', () {
    test('werden gesammelt und in einer Anfrage gesendet', () async {
      SharedPreferences.setMockInitialValues({'analytics': true});
      final server = FakeServer();
      final state = await startApp(server);
      state.track('detail_view', locationId: 1);
      state.track('phone_click', locationId: 1);
      state.track('route_click', locationId: 1);
      expect(state.pendingEventCount, 3);
      expect(server.eventRequests, 0);
      await state.flushEvents();
      expect(server.eventRequests, 1);
      expect(server.receivedEvents.length, 3);
      expect(state.pendingEventCount, 0);
    });

    test('bei Fehler bleiben die Ereignisse für den nächsten Versuch liegen', () async {
      SharedPreferences.setMockInitialValues({'analytics': true});
      final server = FakeServer();
      final state = await startApp(server);
      server.offline = true;
      state.track('detail_view', locationId: 1);
      await state.flushEvents();
      expect(state.pendingEventCount, 1);
      server.offline = false;
      await state.flushEvents();
      expect(state.pendingEventCount, 0);
      expect(server.receivedEvents.length, 1);
    });
  });
}
