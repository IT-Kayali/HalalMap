import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:halalmap_app/ad_popup.dart';
import 'package:halalmap_app/l10n.dart';
import 'package:halalmap_app/report.dart';
import 'package:halalmap_app/sheets.dart';
import 'dart:math' as math;

import 'package:halalmap_app/state.dart';
import 'package:halalmap_app/theme.dart';
import 'package:halalmap_app/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:halalmap_app/models.dart';
import 'package:halalmap_app/util.dart';

void main() {
  group('Öffnungszeiten', () {
    final hours = {
      1: [const OpeningRange(660, 1320)],
      5: [const OpeningRange(1080, 1560)], // 18:00 bis 02:00
    };

    test('erkennt geöffnet innerhalb der Zeiten', () {
      final monday = DateTime(2026, 12, 14, 12, 0); // Montag
      expect(isOpenAt(hours, monday), isTrue);
    });

    test('erkennt geschlossen außerhalb der Zeiten', () {
      final monday = DateTime(2026, 12, 14, 8, 0);
      expect(isOpenAt(hours, monday), isFalse);
    });

    test('erkennt Zeiten über Mitternacht am Folgetag', () {
      final saturday = DateTime(2026, 12, 19, 1, 0); // nach Freitag 18:00–02:00
      expect(isOpenAt(hours, saturday), isTrue);
    });

    test('ohne Öffnungszeiten gilt geschlossen', () {
      expect(isOpenAt({}, DateTime(2026, 12, 14, 12, 0)), isFalse);
    });
  });

  group('Entfernung', () {
    test('Berlin–Hamburg liegt bei rund 255 km', () {
      final km = distanceKm(52.52, 13.405, 53.5511, 9.9937);
      expect(km, greaterThan(250));
      expect(km, lessThan(260));
    });

    test('gleicher Punkt ergibt 0', () {
      expect(distanceKm(52.52, 13.405, 52.52, 13.405), 0);
    });
  });

  group('Modelle', () {
    test('parst einen Standort inklusive Öffnungszeiten', () {
      final location = AppLocation.fromJson({
        'id': 7,
        'name': 'Test Grill',
        'category': 'restaurant',
        'categoryName': {'de': 'Restaurant', 'en': 'Restaurant', 'ar': 'مطعم'},
        'categoryColor': '#0E7C5A',
        'address': {'street': 'Teststr. 1', 'postalCode': '10115', 'city': 'Berlin', 'country': 'DE'},
        'lat': 52.5,
        'lng': 13.4,
        'openingHours': {
          '1': [
            {'open': 660, 'close': 1320},
          ],
        },
        'hasOpeningHours': true,
        'openNow': true,
        'halal': {'status': 'verified', 'lastCheck': '2026-11-15', 'servesAlcohol': false, 'servesPork': false},
        'images': <String>[],
        'isDemo': true,
      });
      expect(location.name, 'Test Grill');
      expect(location.addressLine, 'Teststr. 1, 10115, Berlin');
      expect(location.openingHours[1]!.first.openLabel, '11:00');
      expect(location.openingHours[1]!.first.closeLabel, '22:00');
      expect(location.halal.servesAlcohol, isFalse);
      expect(location.categoryName('ar'), 'مطعم');
    });
  });

  group('Übersetzungen', () {
    test('alle Sprachen liefern Text', () {
      for (final lang in L.supported) {
        final l = L(lang);
        expect(l.t('tabMap'), isNotEmpty);
        expect(l.t('halalVerified'), isNotEmpty);
        expect(l.weekday(1), isNotEmpty);
      }
      expect(L('ar').isRtl, isTrue);
      expect(L('de').isRtl, isFalse);
      expect(L('fr').isRtl, isFalse);
    });

    test('Französisch ist vollständig vorhanden', () {
      expect(L('fr').t('tabMap'), 'Carte');
      expect(L('fr').t('french'), 'Français');
      expect(L('fr').weekday(1), 'lundi');
    });

    test('neue Schlüssel sind in allen vier Sprachen gefüllt', () {
      const keys = [
        'onboardingWelcomeTitle',
        'onboardingAnalyticsBody',
        'routeTitle',
        'routeNoService',
        'cookiesText',
        'analytics',
        'source',
        'certCheckedBy',
        'reportKindClosed',
        'reportKindChange',
        'reportKindNew',
        'reportKindAdd',
        'reportSend',
        'reportThanks',
        'reportNeedsName',
        'reportMissingPlace',
      ];
      for (final lang in L.supported) {
        final l = L(lang);
        for (final k in keys) {
          final v = l.t(k);
          expect(v, isNotEmpty, reason: '$lang/$k ist leer');
          expect(v, isNot(k), reason: '$lang/$k fehlt');
        }
      }
    });
  });

  group('Werbe-Popup', () {
    testWidgets('zeigt Anzeige-Kennzeichnung, ist schließbar und hat keinen Dauer-Aus-Schalter', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      await state.setLocale('de');
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: AdPopupDialog(state: state, ad: {
            'campaignId': 1,
            'title': 'Testkampagne',
            'sponsor': 'Testsupport',
            'imageUrl': '',
            'targetUrl': 'https://example.org',
          }),
        ),
      ));
      await tester.pump();
      expect(find.text('Anzeige'), findsOneWidget);
      expect(find.text('Testkampagne'), findsOneWidget);
      expect(find.text('Mehr erfahren'), findsOneWidget);
      // Pflicht-Popup: kein dauerhaftes Abschalten für Endnutzer
      expect(find.text('Keine Werbe-Popups mehr'), findsNothing);
      expect(find.byIcon(Icons.close), findsOneWidget);
    });

    test('Popup ist ohne Freigabe im Admin aus', () {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      expect(state.adPopupEnabled, isFalse);
      expect(state.takeAdPopup(), isNull);
    });
  });

  group('Kompass', () {
    testWidgets('Nadel dreht gegenläufig zur Karte und Tippen setzt zurück', (tester) async {
      var taps = 0;
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: Center(child: MapCompass(rotation: 45, onTap: () => taps++)),
        ),
      ));
      expect(find.text('N'), findsOneWidget);
      final transform = tester.widget<Transform>(find.byType(Transform).first);
      final m = transform.transform;
      final angle = math.atan2(m.storage[1], m.storage[0]) * 180 / math.pi;
      expect(angle, closeTo(-45, 0.6));
      await tester.tap(find.byType(MapCompass));
      expect(taps, 1);
    });

    testWidgets('ohne Drehung zeigt die Nadel nach oben', (tester) async {
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(body: Center(child: MapCompass(rotation: 0, onTap: () {}))),
      ));
      final transform = tester.widget<Transform>(find.byType(Transform).first);
      final m = transform.transform;
      final angle = math.atan2(m.storage[1], m.storage[0]) * 180 / math.pi;
      expect(angle, closeTo(0, 0.6));
    });
  });

  group('Server-Adresse', () {
    test('ohne Entwickler-Flag werden gespeicherte Werte ignoriert', () {
      expect(AppState.devServerOverrideEnabled, isFalse);
      expect(AppState.resolveServerUrl('https://alt.example.org'), AppState.defaultServerUrl);
      expect(AppState.resolveServerUrl(null), AppState.defaultServerUrl);
    });

    test('normale Builds nutzen die Adresse aus API_BASE_URL', () {
      expect(AppState.resolveServerUrl('https://alt.example.org', overrideEnabled: false, buildUrl: 'https://api.halalmap.de'), 'https://api.halalmap.de');
      expect(AppState.resolveServerUrl(null, overrideEnabled: false, buildUrl: ' https://api.halalmap.de '), 'https://api.halalmap.de');
    });

    test('Entwickler-Build: gespeicherte Adresse gilt, leer heißt Demo-Daten', () {
      expect(AppState.resolveServerUrl('https://test.example.org', overrideEnabled: true, buildUrl: 'https://api.halalmap.de'), 'https://test.example.org');
      expect(AppState.resolveServerUrl(null, overrideEnabled: true, buildUrl: 'https://api.halalmap.de'), 'https://api.halalmap.de');
      expect(AppState.resolveServerUrl('', overrideEnabled: true, buildUrl: 'https://api.halalmap.de'), '');
    });
  });

  group('Push', () {
    test('Standort für Push wird auf etwa 1 km gerundet', () {
      expect(AppState.coarse(52.520008), 52.52);
      expect(AppState.coarse(13.404954), 13.4);
      expect(AppState.coarse(null), isNull);
    });

    test('Einwilligungstext nennt den gerundeten Standort in allen Sprachen', () {
      expect(L('de').t('consentText'), contains('1 km'));
      expect(L('en').t('consentText'), contains('1 km'));
      expect(L('fr').t('consentText'), contains('1 km'));
      expect(L('ar').t('consentText'), contains('1 كم'));
    });
  });

  group('Quelle und Zertifikat', () {
    test('Quelle und Zertifikatsprüfer werden gelesen', () {
      final location = AppLocation.fromJson({
        'id': 3,
        'name': 'Quellen Test',
        'category': 'restaurant',
        'categoryName': {'de': 'Restaurant', 'en': 'Restaurant', 'ar': 'مطعم'},
        'address': {'city': 'Bonn', 'country': 'DE'},
        'lat': 50.7,
        'lng': 7.1,
        'openingHours': <String, dynamic>{},
        'hasOpeningHours': false,
        'halal': {
          'status': 'verified',
          'lastCheck': '2026-12-01',
          'certificate': {'name': 'HALAL Zertifikat', 'issuer': 'Teststelle e.V.', 'validUntil': '2027-06-30', 'checkedBy': 'Redaktion', 'checkedAt': '2026-12-01'},
          'servesAlcohol': false,
          'servesPork': false,
        },
        'images': <String>[],
        'isDemo': false,
        'source': {'label': 'OpenStreetMap', 'url': 'https://www.openstreetmap.org/'},
      });
      expect(location.source?.label, 'OpenStreetMap');
      expect(location.source?.url, 'https://www.openstreetmap.org/');
      expect(location.halal.certificate?.checkedBy, 'Redaktion');
    });

    test('ohne Quelle bleibt das Feld leer', () {
      final location = AppLocation.fromJson({
        'id': 4,
        'name': 'Ohne Quelle',
        'category': 'restaurant',
        'categoryName': {'de': 'Restaurant', 'en': 'Restaurant', 'ar': 'مطعم'},
        'address': {'city': 'Bonn', 'country': 'DE'},
        'lat': 50.7,
        'lng': 7.1,
        'openingHours': <String, dynamic>{},
        'hasOpeningHours': false,
        'halal': {'status': 'pending'},
        'images': <String>[],
        'isDemo': true,
      });
      expect(location.source, isNull);
      expect(location.halal.certificate, isNull);
    });
  });

  group('Farbe der App', () {
    double contrast(Color a, Color b) {
      final l1 = a.computeLuminance();
      final l2 = b.computeLuminance();
      final hi = l1 > l2 ? l1 : l2;
      final lo = l1 > l2 ? l2 : l1;
      return (hi + 0.05) / (lo + 0.05);
    }

    test('Textfarbe passt sich der Fläche an', () {
      expect(readableOn(const Color(0xFF0E7C5A)), Colors.white);
      expect(readableOn(const Color(0xFFFFE066)), const Color(0xFF111814));
    });

    test('helle Farbe bleibt lesbar, dunkle wird im Dunkelmodus angehoben', () {
      const brand = Color(0xFF1D4ED8);
      final light = buildTheme(Brightness.light, brandColor: brand);
      expect(light.colorScheme.primary, brand);
      expect(contrast(light.colorScheme.primary, light.colorScheme.onPrimary), greaterThan(4.4));
      final dark = buildTheme(Brightness.dark, brandColor: brand);
      expect(dark.colorScheme.primary.computeLuminance(), greaterThan(brand.computeLuminance()));
      expect(contrast(dark.colorScheme.primary, dark.colorScheme.onPrimary), greaterThan(4.4));
    });

    test('ohne Angabe bleibt das Standard-Grün', () {
      final theme = buildTheme(Brightness.light);
      expect(theme.colorScheme.primary, brandGreen);
    });

    test('AppState liest die Farbe aus der Konfiguration', () {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      expect(state.brandColor, brandGreen);
      state.config = {
        'branding': {'brandColor': '#9D174D'},
      };
      expect(state.brandColor, const Color(0xFF9D174D));
      state.config = {
        'branding': {'brandColor': 'rot'},
      };
      expect(state.brandColor, brandGreen);
    });
  });

  group('Meldung aus der App', () {
    AppLocation testLocation() => AppLocation.fromJson({
          'id': 9,
          'name': 'Meldung Test',
          'category': 'restaurant',
          'categoryName': {'de': 'Restaurant', 'en': 'Restaurant', 'ar': 'مطعم'},
          'address': {'city': 'Bonn', 'country': 'DE'},
          'lat': 50.7,
          'lng': 7.1,
          'openingHours': <String, dynamic>{},
          'hasOpeningHours': false,
          'halal': {'status': 'verified'},
          'images': <String>[],
          'isDemo': false,
        });

    testWidgets('bietet geschlossen, Änderung und neu eröffnet an', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      await state.setLocale('de');
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (ctx) => Center(
              child: ElevatedButton(
                onPressed: () => showReportSheet(ctx, state, location: testLocation()),
                child: const Text('melden'),
              ),
            ),
          ),
        ),
      ));
      await tester.tap(find.text('melden'));
      await tester.pumpAndSettle();
      expect(find.text('Meldung an HalalMap'), findsOneWidget);
      expect(find.text('Geschäft geschlossen'), findsOneWidget);
      expect(find.text('Angaben stimmen nicht'), findsOneWidget);
      expect(find.text('Neu eröffnet'), findsOneWidget);
      // Ohne Text keine Meldung, nur ein Hinweis.
      await tester.tap(find.text('Meldung senden'));
      await tester.pumpAndSettle();
      expect(find.text('Bitte kurz beschreiben (mindestens 5 Zeichen).'), findsOneWidget);
    });

    testWidgets('für ein fehlendes Geschäft fragt das Formular Name und Stadt ab', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      await state.setLocale('de');
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (ctx) => Center(
              child: ElevatedButton(
                onPressed: () => showReportSheet(ctx, state),
                child: const Text('fehlt'),
              ),
            ),
          ),
        ),
      ));
      await tester.tap(find.text('fehlt'));
      await tester.pumpAndSettle();
      expect(find.text('Geschäft fehlt'), findsOneWidget);
      expect(find.text('Name des Geschäfts'), findsOneWidget);
      expect(find.text('Stadt'), findsOneWidget);
      await tester.tap(find.text('Meldung senden'));
      await tester.pumpAndSettle();
      expect(find.text('Bitte kurz beschreiben (mindestens 5 Zeichen).'), findsOneWidget);
    });
  });

  group('Schlachtung und Zertifizierungsstelle', () {
    AppLocation loc(int id, {String? slaughter, String? issuer}) => AppLocation.fromJson({
          'id': id,
          'name': 'Ort $id',
          'category': 'metzgerei',
          'categoryName': {'de': 'Metzgerei', 'en': 'Butcher', 'ar': 'ملحمة'},
          'address': {'city': 'Bonn', 'country': 'DE'},
          'lat': 50.7,
          'lng': 7.1,
          'openingHours': <String, dynamic>{},
          'hasOpeningHours': false,
          'halal': {
            'status': 'verified',
            'slaughterMethod': ?slaughter,
            if (issuer != null) 'certificate': {'name': 'Zertifikat', 'issuer': issuer},
          },
          'images': <String>[],
          'isDemo': false,
        });

    test('Schlachtart wird gelesen, unbekannte Werte gelten als unbekannt', () {
      expect(loc(1, slaughter: 'unstunned').halal.slaughterMethod, 'unstunned');
      expect(loc(2, slaughter: 'no_meat').halal.slaughterMethod, 'no_meat');
      expect(loc(3, slaughter: 'irgendwas').halal.slaughterMethod, isNull);
      expect(loc(4).halal.slaughterMethod, isNull);
    });

    test('Filter "ohne Betäubung" und Filter nach Zertifizierungsstelle', () {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      state.all = [
        loc(1, slaughter: 'unstunned', issuer: 'Stelle A'),
        loc(2, slaughter: 'stunned', issuer: 'Stelle B'),
        loc(3, slaughter: 'mixed', issuer: 'stelle c'),
        loc(4),
      ];
      expect(state.issuers, ['Stelle A', 'Stelle B', 'stelle c']);
      state.toggleFlag('unstunned');
      expect(state.visible.map((l) => l.id), [1]);
      expect(state.hasActiveFilters, isTrue);
      state.toggleFlag('unstunned');
      state.setIssuerFilter('Stelle B');
      expect(state.visible.map((l) => l.id), [2]);
      state.resetFilters();
      expect(state.issuerFilter, isNull);
      expect(state.unstunnedOnly, isFalse);
      expect(state.visible.length, 4);
    });

    testWidgets('Filterblatt zeigt Schalter und Zertifizierungsstellen', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final state = AppState();
      await state.setLocale('de');
      state.all = [loc(1, slaughter: 'unstunned', issuer: 'Stelle A'), loc(2, issuer: 'Stelle B')];
      await tester.binding.setSurfaceSize(const Size(500, 1600));
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (ctx) => Center(
              child: ElevatedButton(onPressed: () => showFilterSheet(ctx, state), child: const Text('filter')),
            ),
          ),
        ),
      ));
      await tester.tap(find.text('filter'));
      await tester.pumpAndSettle();
      expect(find.text('Nur ohne Betäubung geschlachtet'), findsOneWidget);
      expect(find.text('Zertifiziert von'), findsOneWidget);
      await tester.tap(find.text('Stelle B'));
      await tester.pumpAndSettle();
      expect(state.issuerFilter, 'Stelle B');
      await tester.tap(find.text('Nur ohne Betäubung geschlachtet'));
      await tester.pumpAndSettle();
      expect(state.unstunnedOnly, isTrue);
      expect(state.visible, isEmpty);
      await tester.binding.setSurfaceSize(null);
    });

    test('Texte zur Schlachtung gibt es in allen Sprachen', () {
      const keys = ['slaughter', 'slaughter_unstunned', 'slaughter_stunned', 'slaughter_mixed', 'slaughter_no_meat', 'filterUnstunned', 'filterIssuer', 'filterIssuerAll'];
      for (final lang in L.supported) {
        for (final k in keys) {
          expect(L(lang).t(k), isNot(k), reason: '$lang/$k fehlt');
          expect(L(lang).t(k), isNotEmpty);
        }
      }
    });
  });
}
