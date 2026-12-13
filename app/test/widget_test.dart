import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:halalmap_app/ad_popup.dart';
import 'package:halalmap_app/l10n.dart';
import 'dart:math' as math;

import 'package:halalmap_app/state.dart';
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
    test('ohne Entwickler-Flag ist die Adresse gesperrt und gespeicherte Werte werden ignoriert', () {
      expect(AppState.devServerOverrideEnabled, isFalse);
      expect(AppState.resolveServerUrl('https://alt.example.org'), '');
      expect(AppState.resolveServerUrl(null), '');
    });
  });
}
