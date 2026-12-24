import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

/// Push-Anbindung über Firebase Cloud Messaging.
///
/// Die vier Client-Werte sind öffentlich und werden beim Build übergeben:
///   --dart-define=FCM_API_KEY=...
///   --dart-define=FCM_APP_ID=...
///   --dart-define=FCM_SENDER_ID=...
///   --dart-define=FCM_PROJECT_ID=...
/// Ohne diese Werte bleibt Push in der App deaktiviert, ohne Absturz und ohne
/// vorgetäuschte Funktion. Der private Dienstkonto-Schlüssel gehört ausschließlich
/// auf den Server und ist hier absichtlich nirgends vorhanden.
class PushService {
  static const String apiKey = String.fromEnvironment('FCM_API_KEY');
  static const String appId = String.fromEnvironment('FCM_APP_ID');
  static const String senderId = String.fromEnvironment('FCM_SENDER_ID');
  static const String projectId = String.fromEnvironment('FCM_PROJECT_ID');

  static bool _initialized = false;
  static String? lastError;

  /// Sind die öffentlichen Firebase-Werte beim Build gesetzt?
  static bool get configured =>
      apiKey.isNotEmpty && appId.isNotEmpty && senderId.isNotEmpty && projectId.isNotEmpty;

  /// Auf Web ist Push über Firebase ein anderer Weg (Service Worker) und hier nicht eingebaut.
  static bool get supported => !kIsWeb;

  static void Function(String? locationId)? onNotificationTap;

  /// Plattformname für die Geräteanmeldung am Server.
  static String get platform => switch (defaultTargetPlatform) {
        TargetPlatform.iOS => 'ios',
        _ => 'android',
      };

  static StreamSubscription<String>? _tokenRefreshSub;

  static Future<bool> init({Future<void> Function(String token)? onTokenRefresh}) async {
    if (_initialized) return true;
    if (!supported || !configured) return false;
    try {
      await Firebase.initializeApp(
        options: FirebaseOptions(
          apiKey: apiKey,
          appId: appId,
          messagingSenderId: senderId,
          projectId: projectId,
        ),
      );
      final messaging = FirebaseMessaging.instance;
      await messaging.setForegroundNotificationPresentationOptions(alert: true, badge: true, sound: true);
      FirebaseMessaging.onMessageOpenedApp.listen(_handleMessage);
      if (onTokenRefresh != null) {
        await _tokenRefreshSub?.cancel();
        _tokenRefreshSub = messaging.onTokenRefresh.listen((token) => onTokenRefresh(token));
      }
      final initial = await messaging.getInitialMessage();
      if (initial != null) _handleMessage(initial);
      _initialized = true;
      return true;
    } catch (e) {
      lastError = e.toString();
      return false;
    }
  }

  static void _handleMessage(RemoteMessage message) {
    final locationId = message.data['locationId'];
    if (onNotificationTap != null) onNotificationTap!(locationId is String && locationId.isNotEmpty ? locationId : null);
  }

  /// Fragt die Berechtigung an (auf iOS nötig, auf Android ab 13 auch).
  static Future<bool> requestPermission() async {
    if (!_initialized) return false;
    try {
      final settings = await FirebaseMessaging.instance.requestPermission(alert: true, badge: true, sound: true);
      return settings.authorizationStatus == AuthorizationStatus.authorized ||
          settings.authorizationStatus == AuthorizationStatus.provisional;
    } catch (e) {
      lastError = e.toString();
      return false;
    }
  }

  /// Holt die Gerätekennung (FCM-Token). Null, wenn Push nicht eingerichtet ist.
  static Future<String?> token() async {
    if (!_initialized) return null;
    try {
      return await FirebaseMessaging.instance.getToken();
    } catch (e) {
      lastError = e.toString();
      return null;
    }
  }

  static Future<void> deleteToken() async {
    if (!_initialized) return;
    try {
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
  }
}
