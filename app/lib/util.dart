import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'models.dart';

double distanceKm(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0088;
  final dLat = _rad(lat2 - lat1);
  final dLng = _rad(lng2 - lng1);
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(_rad(lat1)) * math.cos(_rad(lat2)) * math.sin(dLng / 2) * math.sin(dLng / 2);
  return 2 * r * math.asin(math.min(1, math.sqrt(a)));
}

double _rad(double deg) => deg * math.pi / 180;

String formatDistance(double? km, String unit) {
  if (km == null) return '';
  if (km < 1) return '${(km * 1000).round()} m';
  if (km < 10) return '${km.toStringAsFixed(1)} $unit';
  return '${km.round()} $unit';
}

/// 0 = Sonntag ... 6 = Samstag (wie DateTime.weekday % 7)
int currentWeekday(DateTime now) => now.weekday % 7;
int currentMinutes(DateTime now) => now.hour * 60 + now.minute;

bool isOpenAt(Map<int, List<OpeningRange>> hours, DateTime now) {
  if (hours.isEmpty) return false;
  final day = currentWeekday(now);
  final minutes = currentMinutes(now);
  for (final r in hours[day] ?? const <OpeningRange>[]) {
    if (minutes >= r.open && minutes < r.close) return true;
  }
  final prev = (day + 6) % 7;
  for (final r in hours[prev] ?? const <OpeningRange>[]) {
    if (r.close > 1440 && minutes + 1440 >= r.open && minutes + 1440 < r.close) return true;
  }
  return false;
}

Color colorFromHex(String hex) {
  var value = hex.replaceAll('#', '');
  if (value.length == 6) value = 'FF$value';
  final parsed = int.tryParse(value, radix: 16);
  return parsed == null ? const Color(0xFF0E7C5A) : Color(parsed);
}

String initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.firstLetter();
  return parts.first.firstLetter() + parts.last.firstLetter();
}

extension on String {
  String firstLetter() => isEmpty ? '' : substring(0, 1).toUpperCase();
}

Future<void> openRoute(double lat, double lng, String label) async {
  final encoded = Uri.encodeComponent(label);
  final uri = Uri.parse('https://www.google.com/maps/dir/?api=1&destination=$lat,$lng&destination_place_id=&travelmode=driving&q=$encoded');
  await _launch(uri);
}

Future<void> openWebsite(String url) async {
  var normalized = url.trim();
  if (!normalized.startsWith('http')) normalized = 'https://$normalized';
  await _launch(Uri.parse(normalized));
}

Future<void> openPhone(String phone) async {
  await _launch(Uri(scheme: 'tel', path: phone.replaceAll(' ', '')));
}

Future<void> openEmail(String address) async {
  final clean = address.trim();
  if (clean.isEmpty) return;
  await _launch(Uri(scheme: 'mailto', path: clean));
}

Future<void> openSocial(String url) async {
  var normalized = url.trim();
  if (!normalized.startsWith('http')) normalized = 'https://$normalized';
  await _launch(Uri.parse(normalized));
}

Future<bool> _launch(Uri uri) async {
  try {
    return await launchUrl(uri, mode: LaunchMode.externalApplication);
  } catch (_) {
    return false;
  }
}

/// Datum und Uhrzeit kurz, z. B. 20.12. 18:40 (für "Stand von …").
String formatDateTimeShort(DateTime t) {
  String two(int v) => v.toString().padLeft(2, '0');
  return '${two(t.day)}.${two(t.month)}. ${two(t.hour)}:${two(t.minute)}';
}

String formatDate(String? iso, String lang) {
  if (iso == null || iso.isEmpty) return '';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return iso;
  final d = parsed.day.toString().padLeft(2, '0');
  final m = parsed.month.toString().padLeft(2, '0');
  return '$d.$m.${parsed.year}';
}
